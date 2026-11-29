const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { getDB } = require('../db');

/**
 * Route /api/gaps-bot — Gestion du gaps-bot depuis l'interface web
 *
 * Le bot expose une API de controle interne (reseau Docker prive, jeton partage).
 * Cette route la relaie : l'application n'appelle plus jamais Discord elle-meme
 * et n'a plus besoin du token Discord ni des identifiants GAPS.
 *
 * Endpoints :
 *   GET  /status        — Etat reel du bot + statistiques des notes
 *   GET  /config        — Reglages du bot
 *   PUT  /config        — Modifier les reglages            (code admin)
 *   POST /test          — Notification de test             (code admin)
 *   POST /message       — Message personnalise par le bot  (code admin)
 *   POST /check         — Verifier maintenant              (code admin)
 *   POST /pause|/resume — Suspendre / reprendre le bot     (code admin)
 *   GET  /discord/meta  — Salons et roles vus par le bot
 *   GET  /bot-history   — Dernieres notifications Discord
 *   GET  /history       — Dernieres notifications push
 */
module.exports = function (dataDir, sendToAll) {
  const router = express.Router();

  const statePath = path.join(dataDir, 'gaps-bot', 'state.json');

  // ─── Helpers ────────────────────────────────────────────────────────────────

  function readState() {
    if (!fs.existsSync(statePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(statePath, 'utf-8'));
    } catch {
      return null;
    }
  }

  // ─── Bot : API de controle interne ──────────────────────────────────────────

  const BOT_URL = process.env.GAPS_BOT_CONTROL_URL || 'http://gaps-bot:8081';

  async function callBot(pathname, method = 'GET', body) {
    const resp = await fetch(BOT_URL + pathname, {
      method,
      headers: {
        'X-Control-Token': process.env.GAPS_BOT_CONTROL_TOKEN || '',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  }

  // Relaie une requete vers le bot et renvoie sa reponse telle quelle
  function relay(pathname, method = 'GET', bodyFrom) {
    return async (req, res) => {
      try {
        const { status, data } = await callBot(pathname, method, bodyFrom ? bodyFrom(req) : undefined);
        res.status(status).json(data);
      } catch (err) {
        res.status(503).json({ error: `Bot injoignable : ${err.message}` });
      }
    };
  }

  // Actions qui modifient le bot ou envoient un message : code administrateur requis.
  // L'application n'a pas d'authentification ; sans code configure, tout est refuse.
  function requireAdmin(req, res, next) {
    const expected = process.env.GESTION_ADMIN_CODE || '';
    if (!expected) {
      return res.status(403).json({ error: 'Code administrateur non configuré sur le serveur (GESTION_ADMIN_CODE)', code: 'admin_not_configured' });
    }
    const given = crypto.createHash('sha256').update(String(req.get('X-Admin-Code') || '')).digest();
    const wanted = crypto.createHash('sha256').update(expected).digest();
    if (!crypto.timingSafeEqual(given, wanted)) {
      return res.status(401).json({ error: 'Code administrateur invalide', code: 'admin_invalid' });
    }
    next();
  }

  // ─── GET /api/gaps-bot/status ───────────────────────────────────────────────

  router.get('/status', async (req, res) => {
    const state = readState();

    // Etat reel du bot (plus de deduction a partir de la date du dernier passage)
    let bot = null;
    try {
      const r = await callBot('/status');
      if (r.status === 200) bot = r.data;
    } catch { /* bot injoignable : signale ci-dessous */ }

    const botStatus = !bot
      ? 'unreachable'
      : bot.paused
        ? 'paused'
        : (bot.gaps_authenticated && bot.discord_connected ? 'active' : 'degraded');

    if (!state) {
      return res.json({
        status: bot ? botStatus : 'no_data',
        bot,
        lastCheck: (bot && bot.last_check) || null,
        gradesCount: 0,
        message: 'Aucune donnée. Le bot n\'a pas encore fonctionné.',
      });
    }

    const grades = state.grades || {};
    const gradesCount = Object.keys(grades).length;
    const lastCheck = (bot && bot.last_check) || state.last_check || null;

    // Calculer le temps écoulé depuis le dernier check
    let timeSinceCheck = null;
    if (lastCheck) {
      timeSinceCheck = Math.floor((Date.now() - new Date(lastCheck).getTime()) / 1000);
    }

    // Extraire des stats des notes
    const courseNames = new Set();
    let numericGrades = 0;
    let gradeSum = 0;
    for (const data of Object.values(grades)) {
      if (data.course) courseNames.add(data.course);
      const n = parseFloat(String(data.grade || '').replace(',', '.'));
      if (!isNaN(n) && data.grade !== '-' && data.grade !== '') {
        numericGrades++;
        gradeSum += n;
      }
    }

    res.json({
      status: botStatus,
      bot,
      lastCheck,
      timeSinceCheck,
      gradesCount,
      coursesCount: courseNames.size,
      averageGrade: numericGrades > 0 ? (gradeSum / numericGrades).toFixed(2) : null,
      numericGradesCount: numericGrades,
    });
  });

  // ─── GET /api/gaps-bot/config ───────────────────────────────────────────────

  router.get('/config', relay('/settings'));

  // ─── PUT /api/gaps-bot/config ───────────────────────────────────────────────
  // Le bot valide lui-meme les champs (bornes, identifiants Discord)

  router.put('/config', requireAdmin, relay('/settings', 'PUT', req => req.body));

  // ─── Actions sur le bot ─────────────────────────────────────────────────────

  router.post('/check', requireAdmin, relay('/check', 'POST'));
  router.post('/message', requireAdmin, relay('/message', 'POST', req => req.body));
  router.post('/pause', requireAdmin, relay('/pause', 'POST'));
  router.post('/resume', requireAdmin, relay('/resume', 'POST'));
  router.get('/discord/meta', relay('/discord/meta'));
  router.get('/bot-history', relay('/history'));

  // ─── POST /api/gaps-bot/test ────────────────────────────────────────────────
  // Envoie une notification de test : push (local), salon ou DM (par le bot)

  router.post('/test', requireAdmin, async (req, res) => {
    const { type, title: customTitle, body: customBody } = req.body;

    const titleText = customTitle || 'GAPS Bot — Test';
    const bodyText = customBody || 'Nouvelle note: Mathématiques — TE1: 5.5 (classe: 4.8)';

    const testPayload = {
      title: titleText,
      body: bodyText,
      tag: 'gaps-test',
      type: 'grade',
      url: '/grades',
    };

    const results = { push: null, discord: null };

    // Push notification test
    if (type === 'push' || type === 'both' || !type) {
      try {
        const pushResult = await sendToAll(testPayload);
        results.push = { success: true, ...pushResult };
      } catch (err) {
        results.push = { success: false, error: err.message };
      }
    }

    // Discord : le bot envoie lui-meme, dans le salon et avec le role de ses reglages
    if (type === 'discord' || type === 'both' || type === 'dm') {
      const target = type === 'dm' ? 'dm' : 'channel';
      try {
        const { status, data } = await callBot('/test', 'POST', { target });
        results.discord = status === 200
          ? { success: true, target, message: target === 'dm' ? 'DM de test envoyé' : 'Message de test envoyé dans le salon' }
          : { success: false, target, status, message: data.error || `Le bot a répondu ${status}` };
      } catch (err) {
        results.discord = { success: false, target, message: `Bot injoignable : ${err.message}` };
      }
    }

    res.json(results);
  });

  // ─── GET /api/gaps-bot/history ──────────────────────────────────────────────
  // Dernières notifications envoyées (depuis le log de notifications)

  router.get('/history', (req, res) => {
    const db = getDB();
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);

    try {
      const logs = db.prepare(`
        SELECT id, type, title, body, target_count, success_count, sent_at AS created_at
        FROM notification_log
        WHERE type = 'grade' OR type = 'gaps-test'
        ORDER BY created_at DESC
        LIMIT ?
      `).all(limit);

      res.json(logs);
    } catch {
      // La table n'existe peut-être pas encore
      res.json([]);
    }
  });

  return router;
};
