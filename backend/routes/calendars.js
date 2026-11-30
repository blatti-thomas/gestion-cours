const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../db');

const router = express.Router();

// Lister tous les calendriers avec le nombre d'événements
router.get('/', (req, res) => {
  const db = getDB();
  const calendars = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM events e WHERE e.calendar_id = c.id) as event_count,
      (SELECT COUNT(*) FROM import_sessions s WHERE s.calendar_id = c.id) as session_count
    FROM calendars c ORDER BY c.created_at
  `).all();
  res.json(calendars);
});

// Créer un calendrier
router.post('/', (req, res) => {
  const db = getDB();
  const { name, color, type } = req.body;
  if (!name) return res.status(400).json({ error: 'name est requis.' });
  const id = uuidv4();
  db.prepare(`INSERT INTO calendars (id, name, color, type) VALUES (?,?,?,?)`).run(
    id, name, color || '#6366f1', type || 'custom'
  );
  res.status(201).json({ id });
});

// Modifier un calendrier
router.put('/:id', (req, res) => {
  const db = getDB();
  const { name, color, visible } = req.body;
  const result = db.prepare(
    `UPDATE calendars SET name=?, color=?, visible=? WHERE id=?`
  ).run(name, color, visible ? 1 : 0, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Calendrier non trouvé.' });
  res.json({ ok: true });
});

// Supprimer un calendrier : cascade sur import_sessions (et leurs events),
// les events créés à la main gardent calendar_id = NULL. Aucun calendrier n'est protégé.
router.delete('/:id', (req, res) => {
  const db = getDB();
  const cal = db.prepare(`SELECT * FROM calendars WHERE id=?`).get(req.params.id);
  if (!cal) return res.status(404).json({ error: 'Calendrier non trouvé.' });
  const result = db.prepare(`DELETE FROM calendars WHERE id=?`).run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Calendrier non trouvé.' });
  res.json({ ok: true });
});

// Lister les sessions d'import d'un calendrier
router.get('/:id/sessions', (req, res) => {
  const db = getDB();
  const sessions = db.prepare(`
    SELECT s.*, COUNT(e.id) as event_count
    FROM import_sessions s
    LEFT JOIN events e ON e.import_session_id = s.id
    WHERE s.calendar_id = ?
    GROUP BY s.id
    ORDER BY s.created_at DESC
  `).all(req.params.id);
  res.json(sessions);
});

// Supprimer une session d'import (supprime tous ses événements par CASCADE)
router.delete('/:id/sessions/:sessionId', (req, res) => {
  const db = getDB();
  const result = db.prepare(`DELETE FROM import_sessions WHERE id=? AND calendar_id=?`)
    .run(req.params.sessionId, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Session non trouvée.' });
  res.json({ ok: true });
});

module.exports = router;
