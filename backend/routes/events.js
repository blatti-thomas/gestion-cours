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
  const { title, description, start_date, end_date, color, all_day, subject } = req.body;
  if (!title || !start_date || !end_date) {
    return res.status(400).json({ error: 'title, start_date et end_date sont requis.' });
  }
  const id = uuidv4();
  db.prepare(
    `INSERT INTO events (id, title, description, start_date, end_date, color, all_day, subject)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, description || '', start_date, end_date, color || '#6366f1', all_day ? 1 : 0, subject || '');
  res.status(201).json({ id });
});

router.put('/:id', (req, res) => {
  const db = getDB();
  const { title, description, start_date, end_date, color, all_day, subject, location, update_series } = req.body;

  const event = db.prepare(`SELECT * FROM events WHERE id=?`).get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Événement non trouvé.' });

  if (update_series && event.recurrence_group) {
    // Mise à jour de la série : propager titre, description, couleur, matière, lieu, all_day
    const updateSeries = db.transaction(() => {
      db.prepare(`
        UPDATE events SET title=?, description=?, color=?, all_day=?, subject=?, location=?
        WHERE recurrence_group=?
      `).run(title, description, color, all_day ? 1 : 0, subject || '', location || '', event.recurrence_group);

      // Dates uniquement pour CET événement
      db.prepare(`UPDATE events SET start_date=?, end_date=? WHERE id=?`)
        .run(start_date, end_date, req.params.id);
    });
    updateSeries();
    res.json({ ok: true, series: true });
  } else {
    // Mise à jour simple
    const result = db.prepare(
      `UPDATE events SET title=?, description=?, start_date=?, end_date=?, color=?, all_day=?, subject=?, location=?
       WHERE id=?`
    ).run(title, description, start_date, end_date, color, all_day ? 1 : 0, subject || '', location || '', req.params.id);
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
