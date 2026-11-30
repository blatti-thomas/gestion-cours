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

// Décale une date ISO de `ms` millisecondes
const decaler = (iso, ms) => new Date(new Date(iso).getTime() + ms).toISOString();

router.put('/:id', (req, res) => {
  const db = getDB();
  const { title, description, start_date, end_date, color, all_day, subject, location, calendar_id, update_series } = req.body;

  const event = db.prepare(`SELECT * FROM events WHERE id=?`).get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Événement non trouvé.' });
  const calendrier = calendar_id === undefined ? event.calendar_id : (calendar_id || null);

  if (update_series && event.recurrence_group) {
    // Série : mêmes champs pour toutes les occurrences, et même décalage horaire
    // (début et fin séparément) que celui appliqué à l'occurrence modifiée.
    const dDebut = new Date(start_date) - new Date(event.start_date);
    const dFin   = new Date(end_date)   - new Date(event.end_date);
    if (!Number.isFinite(dDebut) || !Number.isFinite(dFin)) {
      return res.status(400).json({ error: 'Dates invalides.' });
    }
    const occurrences = db.prepare(`SELECT id, start_date, end_date FROM events WHERE recurrence_group=?`)
      .all(event.recurrence_group);
    const majChamps = db.prepare(`
      UPDATE events SET title=?, description=?, color=?, all_day=?, subject=?, location=?, calendar_id=?
      WHERE recurrence_group=?
    `);
    const majDates = db.prepare(`UPDATE events SET start_date=?, end_date=? WHERE id=?`);
    db.transaction(() => {
      majChamps.run(title, description, color, all_day ? 1 : 0, subject || '', location || '', calendrier,
                    event.recurrence_group);
      if (dDebut !== 0 || dFin !== 0) {
        for (const o of occurrences) majDates.run(decaler(o.start_date, dDebut), decaler(o.end_date, dFin), o.id);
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
