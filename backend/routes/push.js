const express = require('express');
const router  = express.Router();
const webpush = require('web-push');
const { v4: uuid } = require('uuid');
const { getDB } = require('../db');
const path = require('path');
const fs   = require('fs');

// ─── Gestion des clés VAPID ────────────────────────────────────────────────
let vapidKeys = null;

function initVapid(dataDir) {
  const keyFile = path.join(dataDir, 'vapid-keys.json');

  if (fs.existsSync(keyFile)) {
    vapidKeys = JSON.parse(fs.readFileSync(keyFile, 'utf-8'));
  } else {
    vapidKeys = webpush.generateVAPIDKeys();
    fs.writeFileSync(keyFile, JSON.stringify(vapidKeys, null, 2));
    console.log('[Push] Clés VAPID générées et sauvegardées.');
  }

  webpush.setVapidDetails(
    process.env.VAPID_CONTACT || 'mailto:admin@example.com',
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  console.log('[Push] VAPID configuré.');
}

// ─── GET /api/push/vapid-public-key ─────────────────────────────────────────
router.get('/vapid-public-key', (req, res) => {
  if (!vapidKeys) return res.status(500).json({ error: 'VAPID non initialisé' });
  res.json({ publicKey: vapidKeys.publicKey });
});

// ─── POST /api/push/subscribe ───────────────────────────────────────────────
router.post('/subscribe', (req, res) => {
  const { subscription, deviceName } = req.body;

  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: 'Souscription invalide' });
  }

  const db = getDB();
  const id = uuid();

  // Upsert : si l'endpoint existe déjà, mettre à jour
  const existing = db.prepare('SELECT id FROM push_subscriptions WHERE endpoint = ?')
    .get(subscription.endpoint);

  if (existing) {
    db.prepare(`
      UPDATE push_subscriptions 
      SET keys_p256dh = ?, keys_auth = ?, device_name = ?, last_used = datetime('now')
      WHERE endpoint = ?
    `).run(subscription.keys.p256dh, subscription.keys.auth, deviceName || 'Appareil inconnu', subscription.endpoint);

    return res.json({ id: existing.id, message: 'Souscription mise à jour' });
  }

  db.prepare(`
    INSERT INTO push_subscriptions (id, endpoint, keys_p256dh, keys_auth, device_name)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, deviceName || 'Appareil inconnu');

  res.status(201).json({ id, message: 'Souscription enregistrée' });
});

// ─── DELETE /api/push/unsubscribe ───────────────────────────────────────────
router.post('/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  if (!endpoint) return res.status(400).json({ error: 'Endpoint requis' });

  const db = getDB();
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  res.json({ message: 'Souscription supprimée' });
});

// ─── GET /api/push/subscriptions ────────────────────────────────────────────
router.get('/subscriptions', (req, res) => {
  const db = getDB();
  const subs = db.prepare('SELECT id, device_name, created_at, last_used FROM push_subscriptions ORDER BY created_at DESC').all();
  res.json(subs);
});

// ─── DELETE /api/push/subscriptions/:id ─────────────────────────────────────
router.delete('/subscriptions/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(req.params.id);
  res.json({ message: 'Souscription supprimée' });
});

// ─── POST /api/push/test ────────────────────────────────────────────────────
// Envoyer une notification de test à tous les appareils
router.post('/test', async (req, res) => {
  const payload = {
    title: 'Gestion de Cours',
    body: 'Les notifications push fonctionnent !',
    tag: 'test',
    type: 'test',
    url: '/',
  };

  try {
    const result = await sendToAll(payload);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/push/send ────────────────────────────────────────────────────
// Envoyer une notification personnalisée (utilisable par le script Python)
router.post('/send', async (req, res) => {
  const { title, body, tag, type, url, actions } = req.body;

  if (!title || !body) {
    return res.status(400).json({ error: 'title et body sont requis' });
  }

  const payload = { title, body, tag: tag || 'custom', type: type || 'general', url: url || '/', actions };

  try {
    const result = await sendToAll(payload);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Fonction utilitaire : envoyer à tous les abonnés ───────────────────────
async function sendToAll(payload) {
  const db = getDB();
  const subscriptions = db.prepare('SELECT * FROM push_subscriptions').all();

  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, message: 'Aucun appareil inscrit' };
  }

  const payloadStr = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  const toDelete = [];

  for (const sub of subscriptions) {
    const pushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys_p256dh,
        auth: sub.keys_auth,
      },
    };

    try {
      await webpush.sendNotification(pushSub, payloadStr);
      sent++;
      // Mettre à jour last_used
      db.prepare("UPDATE push_subscriptions SET last_used = datetime('now') WHERE id = ?").run(sub.id);
    } catch (err) {
      failed++;
      // Si la souscription est expirée (410 Gone) ou invalide (404), la supprimer
      if (err.statusCode === 410 || err.statusCode === 404) {
        toDelete.push(sub.id);
      }
      console.error(`[Push] Échec envoi à ${sub.device_name}:`, err.statusCode || err.message);
    }
  }

  // Nettoyer les souscriptions expirées
  if (toDelete.length > 0) {
    const del = db.prepare('DELETE FROM push_subscriptions WHERE id = ?');
    for (const id of toDelete) del.run(id);
    console.log(`[Push] ${toDelete.length} souscription(s) expirée(s) supprimée(s).`);
  }

  // Log de notification (avec tag pour dédoublonnage)
  const logId = uuid();
  db.prepare(`
    INSERT INTO notification_log (id, type, title, body, tag, target_count, success_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(logId, payload.type || 'general', payload.title, payload.body, payload.tag || null, subscriptions.length, sent);

  return { sent, failed, expired: toDelete.length, total: subscriptions.length };
}

// ─── Export : fonction de factory pour injecter dataDir ──────────────────────
module.exports = function(dataDir) {
  initVapid(dataDir);
  return router;
};

// Exporter sendToAll pour le scheduler
module.exports.sendToAll = sendToAll;
