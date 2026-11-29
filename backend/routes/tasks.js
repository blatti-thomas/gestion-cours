const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDB();
  const { completed, subject } = req.query;
  let query = `SELECT * FROM tasks WHERE 1=1`;
  const params = [];
  if (completed !== undefined) { query += ` AND completed=?`; params.push(completed === 'true' ? 1 : 0); }
  if (subject) { query += ` AND subject=?`; params.push(subject); }
  query += ` ORDER BY due_date ASC, priority DESC`;
  res.json(db.prepare(query).all(...params));
});

router.post('/', (req, res) => {
  const db = getDB();
  const { title, description, due_date, priority, subject, event_id, task_type, calendar_id } = req.body;
  if (!title) return res.status(400).json({ error: 'title est requis.' });
  const id = uuidv4();
  db.prepare(
    `INSERT INTO tasks (id, title, description, due_date, priority, subject, event_id, task_type, calendar_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, title, description || '', due_date || null, priority || 'medium', subject || '', event_id || null, task_type || 'devoir', calendar_id || null);
  res.status(201).json({ id });
});

router.put('/:id', (req, res) => {
  const db = getDB();
  const { title, description, due_date, priority, subject, completed, event_id, task_type, calendar_id } = req.body;
  const result = db.prepare(
    `UPDATE tasks SET title=?, description=?, due_date=?, priority=?, subject=?, completed=?, event_id=?, task_type=?, calendar_id=?
     WHERE id=?`
  ).run(title, description, due_date, priority, subject, completed ? 1 : 0, event_id || null, task_type || 'devoir', calendar_id || null, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Tâche non trouvée.' });
  res.json({ ok: true });
});

router.patch('/:id/toggle', (req, res) => {
  const db = getDB();
  const task = db.prepare(`SELECT completed FROM tasks WHERE id=?`).get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Tâche non trouvée.' });
  db.prepare(`UPDATE tasks SET completed=? WHERE id=?`).run(task.completed ? 0 : 1, req.params.id);
  res.json({ completed: !task.completed });
});

router.delete('/:id', (req, res) => {
  const db = getDB();
  const result = db.prepare(`DELETE FROM tasks WHERE id=?`).run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Tâche non trouvée.' });
  res.json({ ok: true });
});

module.exports = router;
