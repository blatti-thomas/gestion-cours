// ─────────────────────────────────────────────────────────────────────────────
// Scheduler de notifications automatiques — configurable
// Vérifie chaque minute les cours, devoirs, événements et envoie des rappels
// ─────────────────────────────────────────────────────────────────────────────

const { getDB } = require('./db');

let sendToAllFn = null;

// Préférences par défaut
const DEFAULT_PREFS = {
  cours: {
    enabled: true,
    minutesBefore: 5,       // notifier X min avant le cours
    smartBreak: true,        // si pause de 10 à 20 min avant, notifier au début de la pause
  },
  devoirs: {
    enabled: true,
    reminderTime: '19:00',   // heure de notification la veille
  },
  events: {
    enabled: true,
    minutesBefore: 15,       // notifier X min avant l'événement
  },
  overdue: {
    enabled: true,            // notifier les tâches en retard
  },
  grades: {
    enabled: true,            // notifications de notes GAPS
    checkInterval: 5,         // intervalle en minutes (utilisé par gaps-bot)
  },
};

function initScheduler(sendToAll) {
  sendToAllFn = sendToAll;

  // Vérifier chaque minute pour être précis
  setInterval(checkAndNotify, 60 * 1000);

  // Premier check après 30 secondes
  setTimeout(checkAndNotify, 30 * 1000);

  console.log('[Scheduler] Planificateur démarré (intervalle: 1 min).');
}


function parseDbDate(d) {
  if (!d) return null;
  let s = d;
  if (!s.includes('T')) s = s.replace(' ', 'T');
  if (!/[zZ]|[+\-]\d\d:\d\d$/.test(s)) s += 'Z';
  const dt = new Date(s);
  return isNaN(dt) ? null : dt;
}

function getPrefs() {
  try {
    const db = getDB();
    const row = db.prepare("SELECT value FROM settings WHERE key = 'notificationPrefs'").get();
    if (row) {
      const saved = JSON.parse(row.value);
      // Merge avec defaults pour combler les champs manquants
      return {
        cours:   { ...DEFAULT_PREFS.cours,   ...saved.cours },
        devoirs: { ...DEFAULT_PREFS.devoirs, ...saved.devoirs },
        events:  { ...DEFAULT_PREFS.events,  ...saved.events },
        overdue: { ...DEFAULT_PREFS.overdue, ...saved.overdue },
        grades:  { ...DEFAULT_PREFS.grades,  ...saved.grades },
      };
    }
  } catch (err) {
    console.error('[Scheduler] Erreur lecture prefs:', err.message);
  }
  return DEFAULT_PREFS;
}

async function checkAndNotify() {
  if (!sendToAllFn) return;

  const db = getDB();
  const now = new Date();
  const prefs = getPrefs();

  try {
    // ── 1. Cours (événements du calendrier "Cours") ──
    if (prefs.cours.enabled) {
      await checkCours(db, now, prefs.cours);
    }

    // ── 2. Devoirs — rappel la veille à l'heure configurée ──
    if (prefs.devoirs.enabled) {
      await checkDevoirs(db, now, prefs.devoirs);
    }

    // ── 3. Événements personnels ──
    if (prefs.events.enabled) {
      await checkEvents(db, now, prefs.events);
    }

    // ── 4. Tâches en retard ──
    if (prefs.overdue.enabled) {
      await checkOverdue(db, now);
    }

  } catch (err) {
    console.error('[Scheduler] Erreur:', err.message);
  }
}

// ─── Cours : notifier X minutes avant, avec logique pause ─────────────────
async function checkCours(db, now, prefs) {
  const parsedMinutesBefore = Number(prefs.minutesBefore);
  const minutesBefore = Number.isFinite(parsedMinutesBefore) && parsedMinutesBefore > 0
    ? parsedMinutesBefore
    : 5;

  // Chercher les cours qui commencent dans les prochaines 20 minutes
  // (smartBreak : une pause de plus de 20 min retombe sur le rappel normal)
  const upcoming = db.prepare(`
    SELECT e.id, e.title, e.start_date, e.end_date, e.subject, e.location, e.calendar_id
    FROM events e
    JOIN calendars c ON e.calendar_id = c.id
    WHERE c.type = 'cours'
      AND datetime(e.start_date) > datetime('now')
      AND datetime(e.start_date) <= datetime('now', '+20 minutes')
  `).all();

  for (const cours of upcoming) {
    const startDate = parseDbDate(cours.start_date);
    if (!startDate) continue;
    const minutesUntil = Math.round((startDate - now) / (1000 * 60));
    if (!Number.isFinite(minutesUntil)) continue;

    // Déterminer quand notifier
    let shouldNotify = false;
    let notifyReason = '';

    if (prefs.smartBreak) {
      // Vérifier s'il y a un cours juste avant (pause entre les deux)
      const prevCours = db.prepare(`
        SELECT end_date FROM events e
        JOIN calendars c ON e.calendar_id = c.id
        WHERE c.type = 'cours'
          AND datetime(e.end_date) <= datetime(?)
          AND datetime(e.end_date) > datetime(?, '-30 minutes')
        ORDER BY datetime(e.end_date) DESC
        LIMIT 1
      `).get(cours.start_date, cours.start_date);

      if (prevCours) {
        const prevEnd = parseDbDate(prevCours.end_date);
        if (!prevEnd) continue;
        const breakMinutes = Math.round((startDate - prevEnd) / (1000 * 60));

        if (breakMinutes >= 10) {
          // Il y a une pause significative — notifier au début de la pause
          // (c'est-à-dire breakMinutes avant le cours)
          if (minutesUntil <= breakMinutes && minutesUntil >= breakMinutes - 1) {
            shouldNotify = true;
            notifyReason = `Après la pause de ${breakMinutes} min`;
          }
        }
      }

      // Si pas de pause détectée, utiliser le timing normal
      if (!shouldNotify && minutesUntil <= minutesBefore && minutesUntil >= minutesBefore - 1) {
        shouldNotify = true;
        notifyReason = '';
      }
    } else {
      // Mode simple : X minutes avant
      if (minutesUntil <= minutesBefore && minutesUntil >= minutesBefore - 1) {
        shouldNotify = true;
      }
    }

    if (!shouldNotify) continue;

    // Vérifier dédup via le tag unique (cours-<id>)
    const alreadySent = db.prepare(`
      SELECT id FROM notification_log
      WHERE type = 'cours_reminder'
        AND tag = ?
        AND datetime(sent_at) > datetime('now', '-1 hour')
    `).get(`cours-${cours.id}`);

    if (alreadySent) continue;

    const locationStr = cours.location ? ` — ${cours.location}` : '';
    const timeStr = startDate.toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' });

    await sendToAllFn({
      title: `Cours dans ${minutesUntil} min`,
      body: `${cours.title}${locationStr} — ${timeStr}`,
      tag: `cours-${cours.id}`,
      type: 'cours_reminder',
      url: '/?view=calendar',
    });
  }
}

// ─── Devoirs : rappel la veille à l'heure configurée ──────────────────────
async function checkDevoirs(db, now, prefs) {
  const [targetHour, targetMinute] = (prefs.reminderTime || '19:00').split(':').map(Number);

  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();

  // Ne notifier que si on est à l'heure configurée (±1 min)
  if (currentHour !== targetHour || currentMinute > targetMinute + 1) return;
  if (currentMinute < targetMinute) return;

  // Chercher les tâches dues demain (non complétées)
  const tasks = db.prepare(`
    SELECT id, title, due_date, subject, task_type
    FROM tasks
    WHERE completed = 0
      AND due_date IS NOT NULL
      AND date(due_date) = date('now', '+1 day')
  `).all();

  for (const task of tasks) {
    const alreadySent = db.prepare(`
      SELECT id FROM notification_log
      WHERE type = 'devoir_veille'
        AND tag = ?
        AND datetime(sent_at) > datetime('now', '-20 hours')
    `).get(`devoir-veille-${task.id}`);

    if (alreadySent) continue;

    const typeLabel = getTaskTypeLabel(task.task_type);
    const reminder = REMINDER_TYPES.includes(task.task_type);
    const dueDate = new Date(task.due_date);
    const timeStr = dueDate.toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' });

    await sendToAllFn({
      title: reminder ? `${typeLabel} demain` : `${typeLabel} pour demain`,
      body: `"${task.title}"${task.subject ? ` (${task.subject})` : ''} — ${reminder ? 'à' : 'pour'} ${timeStr}`,
      tag: `devoir-veille-${task.id}`,
      type: 'devoir_veille',
      url: '/?view=tasks',
    });
  }
}

// ─── Événements personnels : X minutes avant ──────────────────────────────
async function checkEvents(db, now, prefs) {
  const parsedMinutesBefore = Number(prefs.minutesBefore);
  const minutesBefore = Number.isFinite(parsedMinutesBefore) && parsedMinutesBefore > 0
    ? parsedMinutesBefore
    : 15;

  const upcoming = db.prepare(`
    SELECT e.id, e.title, e.start_date, e.subject, e.location, e.calendar_id
    FROM events e
    LEFT JOIN calendars c ON e.calendar_id = c.id
    WHERE (c.type IS NULL OR c.type != 'cours')
      AND datetime(e.start_date) > datetime('now')
      AND datetime(e.start_date) <= datetime('now', '+' || ? || ' minutes')
  `).all(minutesBefore + 1);

  for (const event of upcoming) {
    const startDate = new Date(event.start_date + 'Z');
    const minutesUntil = Math.round((startDate - now) / (1000 * 60));
    if (!Number.isFinite(minutesUntil)) continue;

    if (minutesUntil > minutesBefore || minutesUntil < minutesBefore - 1) continue;

    const alreadySent = db.prepare(`
      SELECT id FROM notification_log
      WHERE type = 'event_reminder'
        AND tag = ?
        AND datetime(sent_at) > datetime('now', '-2 hours')
    `).get(`event-${event.id}`);

    if (alreadySent) continue;

    const locationStr = event.location ? ` — ${event.location}` : '';

    await sendToAllFn({
      title: `Événement dans ${minutesUntil} min`,
      body: `${event.title}${locationStr}`,
      tag: `event-${event.id}`,
      type: 'event_reminder',
      url: '/?view=calendar',
    });
  }
}

// ─── Tâches en retard ──────────────────────────────────────────────────────
async function checkOverdue(db, now) {
  // Vérifier une fois le matin (8h) et une fois l'après-midi (14h)
  const hour = now.getHours();
  const minute = now.getMinutes();

  if (!((hour === 8 && minute <= 1) || (hour === 14 && minute <= 1))) return;

  const tasks = db.prepare(`
    SELECT id, title, due_date, subject, task_type
    FROM tasks
    WHERE completed = 0
      AND due_date IS NOT NULL
      AND datetime(due_date) < datetime('now')
      AND datetime(due_date) > datetime('now', '-7 days')
      AND COALESCE(task_type, 'devoir') NOT IN ('test', 'examen')
  `).all();

  for (const task of tasks) {
    const alreadySent = db.prepare(`
      SELECT id FROM notification_log
      WHERE type = 'task_overdue'
        AND tag = ?
        AND datetime(sent_at) > datetime('now', '-12 hours')
    `).get(`overdue-${task.id}`);

    if (alreadySent) continue;

    const typeLabel = getTaskTypeLabel(task.task_type);

    await sendToAllFn({
      title: `${typeLabel} en retard !`,
      body: `"${task.title}"${task.subject ? ` (${task.subject})` : ''}`,
      tag: `overdue-${task.id}`,
      type: 'task_overdue',
      url: '/?view=tasks',
    });
  }
}

// Tests / examens : simple rappel, rien à rendre (jamais « en retard »)
const REMINDER_TYPES = ['test', 'examen'];

function getTaskTypeLabel(type) {
  const labels = {
    devoir: 'Devoir',
    test: 'Test',
    labo: 'Labo',
    examen: 'Examen',
    projet: 'Projet',
  };
  return labels[type] || 'Tâche';
}

module.exports = { initScheduler, getPrefs, DEFAULT_PREFS };
