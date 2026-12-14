const express = require('express');
const compression = require('compression');
const path = require('path');
const fileUpload = require('express-fileupload');
const { initDB } = require('./db');
const auth = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;
// Port interne au réseau compose (jamais publié) : seul gaps-bot l'utilise, pour POST /api/push/send
const PORT_INTERNE = process.env.PORT_INTERNE || 3001;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');

// Derrière Nginx Proxy Manager (réseau privé) : req.ip = adresse réelle du client
app.set('trust proxy', 'loopback, linklocal, uniquelocal');
app.disable('x-powered-by');

// Compression gzip du frontend (JS, CSS, HTML). Pas de l'API : le relais Mails
// transmet les réponses de l'outil de tri au fil de l'eau.
app.use(compression({ filter: (req, res) => !req.path.startsWith('/api/') && compression.filter(req, res) }));

// Widget de téléphone : lecture seule, sans authentification (voir routes/widget.js).
// Monté avant les lecteurs de corps et la connexion : rien n'est lu ni écrit.
if (process.env.WIDGET_ENABLED === '1') {
  app.all('/api/widget', require('./routes/widget')(process.env.WIDGET_BASE_URL));
  console.warn('[Widget] /api/widget ouvert sans authentification : limiter l\'accès par le réseau.');
}

// Middleware (plus de CORS ouvert : le frontend est servi par ce même serveur)
app.use(express.json());
// Init database
initDB(DATA_DIR);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Authentification unique (cours + mails) : tout /api/* sauf /api/auth/*
app.use(auth.verifierOrigine);
app.use('/api/auth', auth.routes());
app.use(auth.exigerSession);
if (!auth.configure()) {
  console.warn('[Auth] GESTION_MOT_DE_PASSE_HASH ou GESTION_SESSION_SECRET absent : API inaccessible tant que mot-de-passe.sh n\'a pas été lancé.');
}

// Modules actifs sur cette instance : le frontend masque ceux qui sont désactivés.
// GAPS suit le profil Compose « gaps », Mails la présence de TRI_API_URL et TRI_API_JETON.
const profils = (process.env.COMPOSE_PROFILES || '').split(',').map((p) => p.trim());
const MODULES = {
  gaps: profils.includes('gaps'),
  mails: Boolean(process.env.TRI_API_URL && process.env.TRI_API_JETON),
};
console.log(`[Modules] GAPS ${MODULES.gaps ? 'actif' : 'désactivé'}, Mails ${MODULES.mails ? 'actif' : 'désactivé'}`);
app.get('/api/modules', (req, res) => res.json(MODULES));

// Routes
app.use('/api/settings',  require('./routes/settings'));
app.use('/api/calendars', require('./routes/calendars'));
app.use('/api/events',    require('./routes/events'));
app.use('/api/tasks',     require('./routes/tasks'));
app.use('/api/notes',     require('./routes/notes'));
// Envoi de fichiers : seulement pour l'import .ics, et seulement après le contrôle de connexion
// (rien n'est écrit sur le disque pour une requête anonyme)
app.use('/api/calendar', fileUpload({
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
  useTempFiles: true,
  tempFileDir: path.join(DATA_DIR, 'tmp'),
}), require('./routes/calendar')(DATA_DIR));

// Grades GAPS (lecture du state.json partagé avec gaps-bot)
app.use('/api/grades', require('./routes/grades')(DATA_DIR));

// Push notifications
const pushRouter = require('./routes/push');
const push = pushRouter(DATA_DIR);
app.use('/api/push', push);

// GAPS Bot management (statut, config, tests)
app.use('/api/gaps-bot', require('./routes/gaps-bot')(DATA_DIR, pushRouter.sendToAll));

// Module Mails (optionnel) : relais vers un outil de tri externe, actif si TRI_API_URL est défini
app.use('/api/mails', require('./routes/mails')());

// Scheduler de notifications automatiques (désactivable pour une copie de test)
if (process.env.SCHEDULER_DESACTIVE === '1') {
  console.warn('[Scheduler] Désactivé (SCHEDULER_DESACTIVE=1) : aucun rappel ne sera envoyé.');
} else {
  const { initScheduler } = require('./scheduler');
  initScheduler(pushRouter.sendToAll);
}

// Serve frontend in production
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');

// Fichiers de build à nom haché (assets/) : gardés un an par le navigateur.
// Le reste (index.html, sw.js, manifest, icônes) est revalidé à chaque chargement.
app.use('/assets', express.static(path.join(frontendDist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
app.use(express.static(frontendDist));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Route inconnue' });
  res.sendFile(path.join(frontendDist, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
});

// ── Écoute interne pour gaps-bot ────────────────────────────────────────────
// gaps-bot envoie ses notifications de notes sans en-tête d'authentification.
// Plutôt que de modifier gaps-bot, ce port non publié n'expose QUE l'envoi push.
if (PORT_INTERNE !== '0') {
  const interne = express();
  interne.disable('x-powered-by');
  interne.use(express.json());
  interne.post('/api/push/send', (req, res, next) => { req.url = '/send'; push(req, res, next); });
  interne.use((req, res) => res.status(404).json({ error: 'Route inconnue' }));
  interne.listen(PORT_INTERNE, '0.0.0.0', () => {
    console.log(`Écoute interne (push de gaps-bot) sur le port ${PORT_INTERNE}`);
  });
}
