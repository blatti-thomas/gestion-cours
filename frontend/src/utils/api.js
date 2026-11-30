import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Code administrateur des actions sur le bot, memorise sur cet appareil uniquement
const ADMIN_CODE_KEY = 'gapsBotAdminCode';
export const getAdminCode = () => {
  try { return localStorage.getItem(ADMIN_CODE_KEY) || ''; } catch { return ''; }
};
export const setAdminCode = (code) => {
  try {
    if (code) localStorage.setItem(ADMIN_CODE_KEY, code);
    else localStorage.removeItem(ADMIN_CODE_KEY);
  } catch { /* stockage indisponible : le code sera redemande */ }
};
api.interceptors.request.use((config) => {
  const code = getAdminCode();
  if (code && config.url?.startsWith('/gaps-bot')) config.headers['X-Admin-Code'] = code;
  return config;
});

// Session expirée ou absente : retour à l'écran de connexion (sans recharger la page)
let surDeconnexion = () => {};
export const onDeconnexion = (fn) => { surDeconnexion = fn; };
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && err.response?.data?.code === 'non_connecte') surDeconnexion();
    return Promise.reject(err);
  },
);

// Modules actifs sur cette instance (GAPS, Mails)
export const getModules = () => api.get('/modules');

// Authentification
export const getAuthEtat = () => api.get('/auth/etat');
export const seConnecter = (motDePasse) => api.post('/auth/connexion', { mot_de_passe: motDePasse });
export const seDeconnecter = () => api.post('/auth/deconnexion');

// Mails (module optionnel : relais vers un outil de tri externe)
export const getMailsResume = () => api.get('/mails/resume');
export const getBoite = (params) => api.get('/mails/boite', { params });
export const actualiserEtatGmail = () => api.post('/mails/etat');
// Les grosses sélections (anciens mails importés) partent par lots de 100 : chaque requête reste courte.
// Réponse au même format qu'un appel unique : { ok, message, erreurs }.
const LOT_ACTIONS = 100;
async function parLots(ids, envoyer) {
  if (ids.length <= LOT_ACTIONS) return envoyer(ids);
  let total = 0;
  let message = '';
  const erreurs = [];
  for (let i = 0; i < ids.length; i += LOT_ACTIONS) {
    const r = await envoyer(ids.slice(i, i + LOT_ACTIONS));
    total += r.data.ok || 0;
    erreurs.push(...(r.data.erreurs || []));
    if (r.data.message) message = r.data.message;
  }
  return { data: { ok: total, message: message.replace(/^\d+/, String(total)), erreurs: [...new Set(erreurs)] } };
}
export const actionsMails = (ids, action, etiquette = '') =>
  parLots(ids, (lot) => api.post('/mails/actions', { ids: lot, action, etiquette }));
export const getEtiquettesGmail = () => api.get('/mails/etiquettes');
// Libellés de chaque compte demandé : { par_compte: { adresse: [noms] }, erreurs }
export const getEtiquettesComptes = (comptes) =>
  api.get('/mails/etiquettes', { params: { compte: comptes }, paramsSerializer: { indexes: null } });
// Ranger : libellé + archiver + marquer lu (une opération Gmail par conversation) + catégorie de l'outil
export const rangerMails = (ids, { etiquette = '', categorie = '', archiver = false, marquer_lu = false }) =>
  parLots(ids, (lot) => api.post('/mails/actions', { ids: lot, action: 'ranger', etiquette, categorie, archiver, marquer_lu }));
// Import des anciens mails de la boîte Gmail (sans Qwen) : état par compte, puis lots de 100
export const getImport = () => api.get('/mails/import');
export const importerLot = (compte) => api.post('/mails/import', { compte });
export const getMail = (id, images = false) => api.get(`/mails/mails/${encodeURIComponent(id)}`, { params: images ? { images: 1 } : {} });
export const getRegles = () => api.get('/mails/regles');
export const creerRegle = (regle) => api.post('/mails/regles', regle);
export const modifierRegle = (id, regle) => api.put(`/mails/regles/${id}`, regle);
export const operationRegle = (id, op) => api.post(`/mails/regles/${id}/${op}`);
export const supprimerRegle = (id) => api.delete(`/mails/regles/${id}`);
export const apercuRegle = (params) => api.get('/mails/regles/apercu', { params });
export const getSuggestions = () => api.get('/mails/suggestions');
export const operationSuggestion = (id, op, etiquette) => api.post(`/mails/suggestions/${id}/${op}`, etiquette !== undefined ? { etiquette } : {});
export const getJournal = () => api.get('/mails/journal');
export const getDiscussion = () => api.get('/mails/discussion');
export const effacerDiscussion = () => api.delete('/mails/discussion');

// Discussion avec Qwen : réponse en flux NDJSON, lue au fil de l'eau (axios ne sait pas lire un flux)
export async function envoyerQuestion(question, surEvenement, signal) {
  const rep = await fetch('/api/mails/discussion', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
    body: JSON.stringify({ question }), credentials: 'same-origin', signal,
  });
  if (rep.status === 401) { surDeconnexion(); throw new Error('Session expirée'); }
  if (!rep.ok || !rep.body) throw new Error(`HTTP ${rep.status}`);
  const lecteur = rep.body.getReader();
  const decodeur = new TextDecoder();
  let tampon = '';
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) break;
    tampon += decodeur.decode(value, { stream: true });
    let i;
    while ((i = tampon.indexOf('\n')) >= 0) {
      const ligne = tampon.slice(0, i);
      tampon = tampon.slice(i + 1);
      if (ligne.trim()) surEvenement(JSON.parse(ligne));
    }
  }
}

// Settings
export const getSettings = () => api.get('/settings');
export const saveSettings = (data) => api.put('/settings', data);

// Calendriers
export const getCalendars = () => api.get('/calendars');
export const createCalendar = (data) => api.post('/calendars', data);
export const updateCalendar = (id, data) => api.put(`/calendars/${id}`, data);
export const deleteCalendar = (id) => api.delete(`/calendars/${id}`);
export const getImportSessions = (calendarId) => api.get(`/calendars/${calendarId}/sessions`);
export const deleteImportSession = (calendarId, sessionId) =>
  api.delete(`/calendars/${calendarId}/sessions/${sessionId}`);

// Events
export const getEvents = (params) => api.get('/events', { params });
export const getCourseSubjects = () => api.get('/events/subjects');
export const createEvent = (data) => api.post('/events', data);
export const updateEvent = (id, data) => api.put(`/events/${id}`, data);
export const deleteEvent = (id) => api.delete(`/events/${id}`);

// Tasks
export const getTasks = (params) => api.get('/tasks', { params });
export const createTask = (data) => api.post('/tasks', data);
export const updateTask = (id, data) => api.put(`/tasks/${id}`, data);
export const toggleTask = (id) => api.patch(`/tasks/${id}/toggle`);
export const deleteTask = (id) => api.delete(`/tasks/${id}`);

// Notes
export const getNotes = () => api.get('/notes');
export const createNote = (data) => api.post('/notes', data);
export const updateNote = (id, data) => api.put(`/notes/${id}`, data);
export const deleteNote = (id) => api.delete(`/notes/${id}`);

// Calendar ICS
export const importICS = (formData) =>
  api.post('/calendar/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const exportICS = (calendarId) =>
  `/api/calendar/export${calendarId ? `?calendar_id=${calendarId}` : ''}`;

// Push Notifications
export const getVapidPublicKey = () => api.get('/push/vapid-public-key');
export const subscribePush = (subscription, deviceName) =>
  api.post('/push/subscribe', { subscription, deviceName });
export const unsubscribePush = (endpoint) =>
  api.post('/push/unsubscribe', { endpoint });
export const getPushSubscriptions = () => api.get('/push/subscriptions');
export const deletePushSubscription = (id) => api.delete(`/push/subscriptions/${id}`);
export const testPushNotification = () => api.post('/push/test');
export const sendPushNotification = (data) => api.post('/push/send', data);

// Grades GAPS
export const getGrades = () => api.get('/grades');

// GAPS Bot Management
export const getGapsBotStatus = () => api.get('/gaps-bot/status');
export const getGapsBotConfig = () => api.get('/gaps-bot/config');
export const saveGapsBotConfig = (config) => api.put('/gaps-bot/config', config);
export const testGapsBotNotification = (params) => api.post('/gaps-bot/test', params);
export const getGapsBotHistory = (limit = 20) => api.get('/gaps-bot/history', { params: { limit } });
export const getGapsBotDiscordHistory = () => api.get('/gaps-bot/bot-history');
export const getDiscordMeta = () => api.get('/gaps-bot/discord/meta');
export const checkGapsBotNow = () => api.post('/gaps-bot/check');
export const pauseGapsBot = () => api.post('/gaps-bot/pause');
export const resumeGapsBot = () => api.post('/gaps-bot/resume');
export const sendGapsBotMessage = (payload) => api.post('/gaps-bot/message', payload);

// Notification Preferences (stored in settings table as 'notificationPrefs')
export const getNotificationPrefs = () => api.get('/settings').then(res => res.data.notificationPrefs || null);
export const saveNotificationPrefs = (prefs) => api.put('/settings', { notificationPrefs: prefs });

export default api;
