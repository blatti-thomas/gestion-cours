// ─────────────────────────────────────────────────────────────────────────────
// Authentification unique de l'application (cours + mails)
//
// - Un seul mot de passe, stocké haché (scrypt) dans GESTION_MOT_DE_PASSE_HASH,
//   au format scrypt:N:r:p:sel:hash (base64url, sans « $ » à cause de compose).
// - Session sans état : cookie signé HMAC-SHA256 avec GESTION_SESSION_SECRET.
//   Changer ce secret déconnecte tous les appareils.
// - Cookie HttpOnly + Secure + SameSite=Strict, 30 jours.
// - Tentatives limitées par adresse IP.
// ─────────────────────────────────────────────────────────────────────────────

const crypto = require('crypto');
const express = require('express');
const { hacher, verifier } = require('./motdepasse');

const COOKIE = 'gc_session';
const DUREE_S = 30 * 24 * 3600;
const ESSAIS_MAX = 5;
const FENETRE_ESSAIS_MS = 15 * 60 * 1000;
const COOKIE_SECURE = process.env.GESTION_COOKIE_SECURE !== '0'; // désactivable seulement pour un test local en http

const b64 = (buf) => Buffer.from(buf).toString('base64url');

function secret() {
  return process.env.GESTION_SESSION_SECRET || '';
}

function configure() {
  return !!(process.env.GESTION_MOT_DE_PASSE_HASH && secret().length >= 32);
}

// ── Jeton de session ────────────────────────────────────────────────────────

function signer(donnees) {
  return b64(crypto.createHmac('sha256', secret()).update(donnees).digest());
}

function creerJeton() {
  const charge = b64(JSON.stringify({ v: 1, exp: Math.floor(Date.now() / 1000) + DUREE_S }));
  return `${charge}.${signer(charge)}`;
}

function jetonValide(jeton) {
  if (!jeton || !configure()) return false;
  const [charge, signature] = String(jeton).split('.');
  if (!charge || !signature) return false;
  const attendue = Buffer.from(signer(charge));
  const recue = Buffer.from(signature);
  if (attendue.length !== recue.length || !crypto.timingSafeEqual(attendue, recue)) return false;
  try {
    const { v, exp } = JSON.parse(Buffer.from(charge, 'base64url').toString());
    return v === 1 && typeof exp === 'number' && exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

function lireCookie(req) {
  const brut = req.headers.cookie || '';
  for (const morceau of brut.split(';')) {
    const i = morceau.indexOf('=');
    if (i > 0 && morceau.slice(0, i).trim() === COOKIE) return morceau.slice(i + 1).trim();
  }
  return '';
}

function poserCookie(res, valeur, maxAge) {
  const attributs = [`${COOKIE}=${valeur}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (COOKIE_SECURE) attributs.push('Secure');
  res.setHeader('Set-Cookie', attributs.join('; '));
}

// ── Limitation des tentatives ───────────────────────────────────────────────

const essais = new Map(); // ip -> { n, debut }

function bloque(ip) {
  const e = essais.get(ip);
  if (!e) return 0;
  if (Date.now() - e.debut > FENETRE_ESSAIS_MS) { essais.delete(ip); return 0; }
  return e.n >= ESSAIS_MAX ? Math.ceil((e.debut + FENETRE_ESSAIS_MS - Date.now()) / 1000) : 0;
}

function echec(ip) {
  const e = essais.get(ip);
  if (!e || Date.now() - e.debut > FENETRE_ESSAIS_MS) essais.set(ip, { n: 1, debut: Date.now() });
  else e.n += 1;
}

// ── Middlewares et routes ───────────────────────────────────────────────────

// Protège /api/* sauf /api/auth/*. Le shell statique (sans données) reste public.
function exigerSession(req, res, next) {
  // Express ignore la casse des routes : la comparaison doit l'ignorer aussi (/API/tasks)
  const chemin = req.path.toLowerCase();
  if (!chemin.startsWith('/api/') || chemin.startsWith('/api/auth/')) return next();
  if (jetonValide(lireCookie(req))) return next();
  return res.status(401).json({ error: 'Connexion requise', code: 'non_connecte' });
}

// Requêtes qui modifient : refus si elles viennent d'une autre origine
// (en plus de SameSite=Strict).
function verifierOrigine(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origine = req.get('Origin');
  if (!origine) return next();
  try {
    if (new URL(origine).host === req.get('Host')) return next();
  } catch { /* origine illisible : refusée ci-dessous */ }
  return res.status(403).json({ error: 'Origine refusée' });
}

function routes() {
  const router = express.Router();

  router.get('/etat', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ connecte: jetonValide(lireCookie(req)), configure: configure() });
  });

  router.post('/connexion', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!configure()) {
      return res.status(503).json({ error: 'Mot de passe non configuré sur le serveur', code: 'non_configure' });
    }
    const ip = req.ip || 'inconnue';
    const attente = bloque(ip);
    if (attente) {
      res.set('Retry-After', String(attente));
      return res.status(429).json({ error: `Trop d'essais. Réessaie dans ${Math.ceil(attente / 60)} min.` });
    }
    const motDePasse = typeof req.body?.mot_de_passe === 'string' ? req.body.mot_de_passe : '';
    if (!motDePasse || !verifier(motDePasse, process.env.GESTION_MOT_DE_PASSE_HASH)) {
      echec(ip);
      console.warn(`[Auth] Échec de connexion depuis ${ip}`);
      return res.status(401).json({ error: 'Mot de passe incorrect.' });
    }
    essais.delete(ip);
    poserCookie(res, creerJeton(), DUREE_S);
    res.json({ connecte: true });
  });

  router.post('/deconnexion', (req, res) => {
    poserCookie(res, '', 0);
    res.json({ connecte: false });
  });

  return router;
}

module.exports = { exigerSession, verifierOrigine, routes, hacher, verifier, configure };
