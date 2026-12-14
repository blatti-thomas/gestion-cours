// ─────────────────────────────────────────────────────────────────────────────
// GET /api/widget : résumé en lecture seule pour un widget de téléphone
// (prochains cours, échéances ouvertes).
//
// SANS AUTHENTIFICATION : un widget ne peut garder aucun secret. La route n'est
// montée que si WIDGET_ENABLED=1, et l'accès doit être limité par le réseau.
// N'expose que les cours et les devoirs : ni descriptions, ni notes, ni
// pense-bêtes, ni calendrier personnel.
// ─────────────────────────────────────────────────────────────────────────────

const { getDB } = require('../db');

const FUSEAU = 'Europe/Zurich';
const COURS_MAX = 5;
const TACHES_MAX = 8;
const TEXTE_MAX = 200;
const SEPT_JOURS_MS = 7 * 24 * 3600 * 1000;
// Tests et examens : rappels à une date, jamais « en retard » (comme dans l'application)
const TYPES_RAPPEL = ['test', 'examen'];

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSEAU, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// Instant (ms) -> ISO 8601 à l'heure de Zurich, avec son décalage
function isoLocal(ms) {
  const p = {};
  for (const { type, value } of format.formatToParts(ms)) p[type] = value;
  const mural = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const minutes = Math.round((mural - Math.floor(ms / 1000) * 1000) / 60000);
  const abs = Math.abs(minutes);
  const deux = (n) => String(n).padStart(2, '0');
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`
    + `${minutes < 0 ? '-' : '+'}${deux(Math.floor(abs / 60))}:${deux(abs % 60)}`;
}

const texte = (valeur) => String(valeur || '').trim().slice(0, TEXTE_MAX) || null;

function prochainsCours(db, maintenant, base) {
  const lignes = db.prepare(`
    SELECT e.id, e.title, e.subject, e.location, e.start_date, e.end_date
    FROM events e
    JOIN calendars c ON c.id = e.calendar_id
    WHERE c.type = 'cours'
      AND COALESCE(e.all_day, 0) = 0
      AND julianday(e.end_date) > julianday(?)
      AND julianday(e.start_date) IS NOT NULL
    ORDER BY julianday(e.start_date), e.id
    LIMIT ?
  `).all(new Date(maintenant).toISOString(), COURS_MAX);

  return lignes.map((e) => {
    const debut = Date.parse(e.start_date);
    const fin = Date.parse(e.end_date);
    return {
      id: e.id,
      course: texte(e.subject) || texte(e.title),
      room: texte(e.location),
      start: isoLocal(debut),
      startTs: debut,
      end: isoLocal(fin),
      endTs: fin,
      url: `${base}/cours/calendrier`,
    };
  });
}

// Toutes les tâches ouvertes et datées, hors calendrier personnel
function tachesOuvertes(db) {
  return db.prepare(`
    SELECT t.id, t.title, t.subject, t.due_date, t.task_type
    FROM tasks t
    LEFT JOIN calendars c ON c.id = t.calendar_id
    WHERE COALESCE(t.completed, 0) = 0
      AND (c.type IS NULL OR c.type != 'perso')
  `).all()
    .map((t) => ({ ...t, type: t.task_type || 'devoir', ts: Date.parse(t.due_date) }))
    .filter((t) => Number.isFinite(t.ts))
    .sort((a, b) => a.ts - b.ts || String(a.id).localeCompare(String(b.id)));
}

function resume(db, maintenant, base) {
  const rappel = (t) => TYPES_RAPPEL.includes(t.type);
  // Un test ou un examen passé n'est plus « à venir »
  const taches = tachesOuvertes(db).filter((t) => t.ts >= maintenant || !rappel(t));

  return {
    generatedAt: maintenant,
    nextClasses: prochainsCours(db, maintenant, base),
    upcomingTasks: taches.slice(0, TACHES_MAX).map((t) => ({
      id: t.id,
      course: texte(t.subject),
      title: texte(t.title),
      type: t.type,
      due: isoLocal(t.ts),
      dueTs: t.ts,
      done: false,
      url: `${base}/cours/devoirs`,
    })),
    counts: {
      tasksDue7d: taches.filter((t) => t.ts >= maintenant && t.ts <= maintenant + SEPT_JOURS_MS).length,
      tasksOverdue: taches.filter((t) => t.ts < maintenant).length,
    },
  };
}

// baseUrl : adresse publique de l'application pour les liens ; à défaut, celle de la requête
module.exports = function (baseUrl) {
  const fixe = (baseUrl || '').replace(/\/+$/, '');

  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.set('Allow', 'GET, HEAD');
      return res.status(405).json({ error: 'Lecture seule' });
    }
    try {
      res.json(resume(getDB(), Date.now(), fixe || `${req.protocol}://${req.get('host')}`));
    } catch (err) {
      console.error('[Widget]', err.message);
      res.status(500).json({ error: 'Résumé indisponible' });
    }
  };
};

module.exports.resume = resume;
module.exports.isoLocal = isoLocal;
