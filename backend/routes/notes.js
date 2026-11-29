const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDB();
  res.json(db.prepare(`SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC`).all());
});

router.post('/', (req, res) => {
  const db = getDB();
  const { title, content, color, pinned } = req.body;
  if (!title) return res.status(400).json({ error: 'title est requis.' });
  const id = uuidv4();
  db.prepare(
    `INSERT INTO notes (id, title, content, color, pinned) VALUES (?, ?, ?, ?, ?)`
  ).run(id, title, content || '', color || '#1e293b', pinned ? 1 : 0);
  res.status(201).json({ id });
});

router.put('/:id', (req, res) => {
  const db = getDB();
  const { title, content, color, pinned } = req.body;
  const result = db.prepare(
    `UPDATE notes SET title=?, content=?, color=?, pinned=?, updated_at=datetime('now') WHERE id=?`
  ).run(title, content, color, pinned ? 1 : 0, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Note non trouvée.' });
  res.json({ ok: true });
});

router.delete('/:id', (req, res) => {
  const db = getDB();
  const result = db.prepare(`DELETE FROM notes WHERE id=?`).run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Note non trouvée.' });
  res.json({ ok: true });
});

module.exports = router;
