const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDB();
  const { start, end } = req.query;
  let events;
  if (start && end) {
    events = db.prepare(
      `SELECT * FROM events WHERE start_date >= ? AND start_date <= ? ORDER BY start_date`
    ).all(start, end);
  } else {
    events = db.prepare(`SELECT * FROM events ORDER BY start_date`).all();
  }
  res.json(events);
});

// GET /api/events/subjects — matières des cours importés (.ics) de l'horaire actuel
// Fenêtre : 30 jours en arrière → 120 jours en avant (hors événements "journée entière")
router.get('/subjects', (req, res) => {
  const db = getDB();
  const from = new Date(Date.now() - 30  * 24 * 3600 * 1000).toISOString();
  const to   = new Date(Date.now() + 120 * 24 * 3600 * 1000).toISOString();
  const rows = db.prepare(
    `SELECT DISTINCT TRIM(subject) AS subject FROM events
     WHERE source = 'ics' AND all_day = 0 AND subject IS NOT NULL AND TRIM(subject) != ''
       AND start_date >= ? AND start_date <= ?
     ORDER BY subject COLLATE NOCASE`
  ).all(from, to);
  res.json(rows.map(r => r.subject));
});

router.post('/', (req, res) => {
  const db = getDB();
  const { title, description, start_date, end_date, color, all_day, subject, location, calendar_id } = req.body;
  if (!title || !start_date || !end_date) {
    return res.status(400).json({ error: 'title, start_date et end_date sont requis.' });
  }
  const id = uuidv4();
  db.prepare(
    `INSERT INTO events (id, title, description, start_date, end_date, color, all_day, subject, location, calendar_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, description || '', start_date, end_date, color || '#6366f1', all_day ? 1 : 0,
        subject || '', location || '', calendar_id || null);
  res.status(201).json({ id });
});

// ─── Heures locales (séries) ────────────────────────────────────────────────
// Les dates sont stockées en ISO UTC ; une série se règle en heure locale
// (fuseau du navigateur), pour rester juste au changement d'heure.
const FUSEAU_DEFAUT = 'Europe/Zurich';
const fuseauValide = (tz) => {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
};
// Composantes locales {y, m, d, h, mi} d'un instant (ms) dans un fuseau
function locales(ms, tz) {
  const p = {};
  for (const { type, value } of new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(ms)) p[type] = Number(value);
  return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute };
}
const decalageFuseau = (ms, tz) => {
  const l = locales(ms, tz);
  return Date.UTC(l.y, l.m - 1, l.d, l.h, l.mi) - Math.floor(ms / 60000) * 60000;
};
// Instant UTC (ms) d'une date + heure locales ; le jour peut déborder (Date.UTC normalise)
function versUtc(y, m, d, h, mi, tz) {
  const naif = Date.UTC(y, m - 1, d, h, mi);
  let ms = naif - decalageFuseau(naif, tz);
  const corrige = naif - decalageFuseau(ms, tz);
  if (corrige !== ms) ms = corrige;
  return ms;
}
const jourUtc = (l) => Date.UTC(l.y, l.m - 1, l.d) / 86400000;

router.put('/:id', (req, res) => {
  const db = getDB();
  const { title, description, start_date, end_date, color, all_day, subject, location, calendar_id, update_series } = req.body;

  const event = db.prepare(`SELECT * FROM events WHERE id=?`).get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Événement non trouvé.' });
  const calendrier = calendar_id === undefined ? event.calendar_id : (calendar_id || null);

  if (update_series && event.recurrence_group) {
    // Série : mêmes champs pour toutes les occurrences. Horaire : l'heure locale
    // saisie s'applique à chaque occurrence, qui garde sa date ; un changement de
    // jour de l'occurrence modifiée décale toute la série d'autant de jours.
    const tz = req.body.tz && fuseauValide(req.body.tz) ? req.body.tz : FUSEAU_DEFAUT;
    const debut = new Date(start_date).getTime(), fin = new Date(end_date).getTime();
    const ancien = new Date(event.start_date).getTime();
    if (!Number.isFinite(debut) || !Number.isFinite(fin) || !Number.isFinite(ancien)) {
      return res.status(400).json({ error: 'Dates invalides.' });
    }
    const nD = locales(debut, tz), nF = locales(fin, tz);
    const joursDecales = jourUtc(nD) - jourUtc(locales(ancien, tz));
    const joursFin = jourUtc(nF) - jourUtc(nD);

    const occurrences = db.prepare(`SELECT id, start_date FROM events WHERE recurrence_group=?`)
      .all(event.recurrence_group);
    const majChamps = db.prepare(`
      UPDATE events SET title=?, description=?, color=?, all_day=?, subject=?, location=?, calendar_id=?
      WHERE recurrence_group=?
    `);
    const majDates = db.prepare(`UPDATE events SET start_date=?, end_date=? WHERE id=?`);
    db.transaction(() => {
      majChamps.run(title, description, color, all_day ? 1 : 0, subject || '', location || '', calendrier,
                    event.recurrence_group);
      for (const o of occurrences) {
        const l = locales(new Date(o.start_date).getTime(), tz);
        const d = l.d + joursDecales;
        majDates.run(
          new Date(versUtc(l.y, l.m, d, nD.h, nD.mi, tz)).toISOString(),
          new Date(versUtc(l.y, l.m, d + joursFin, nF.h, nF.mi, tz)).toISOString(),
          o.id,
        );
      }
    })();
    res.json({ ok: true, series: true, updated: occurrences.length });
  } else {
    const result = db.prepare(
      `UPDATE events SET title=?, description=?, start_date=?, end_date=?, color=?, all_day=?, subject=?, location=?, calendar_id=?
       WHERE id=?`
    ).run(title, description, start_date, end_date, color, all_day ? 1 : 0, subject || '', location || '', calendrier,
          req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Événement non trouvé.' });
    res.json({ ok: true });
  }
});

router.delete('/:id', (req, res) => {
  const db = getDB();
  const result = db.prepare(`DELETE FROM events WHERE id=?`).run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Événement non trouvé.' });
  res.json({ ok: true });
});

module.exports = router;
