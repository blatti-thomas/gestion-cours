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

// Modules actifs sur cette instance (GAPS)
export const getModules = () => api.get('/modules');

// Authentification
export const getAuthEtat = () => api.get('/auth/etat');
export const seConnecter = (motDePasse) => api.post('/auth/connexion', { mot_de_passe: motDePasse });
export const seDeconnecter = () => api.post('/auth/deconnexion');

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
