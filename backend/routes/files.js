const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const { getDB } = require('../db');

module.exports = function(dataDir) {
  const router = express.Router();
  const uploadDir = path.join(dataDir, 'uploads');

  router.get('/', (req, res) => {
    const db = getDB();
    const { subject } = req.query;
    let query = `SELECT * FROM files WHERE 1=1`;
    const params = [];
    if (subject) { query += ` AND subject=?`; params.push(subject); }
    query += ` ORDER BY created_at DESC`;
    res.json(db.prepare(query).all(...params));
  });

  router.post('/upload', (req, res) => {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'Aucun fichier fourni.' });
    }
    const db = getDB();
    const file = req.files.file;
    const id = uuidv4();
    const ext = path.extname(file.name);
    const storedName = `${id}${ext}`;
    const dest = path.join(uploadDir, storedName);

    file.mv(dest, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      db.prepare(
        `INSERT INTO files (id, name, original_name, subject, size, mime_type)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, storedName, file.name, req.body.subject || '', file.size, file.mimetype);
      res.status(201).json({ id, name: storedName, original_name: file.name });
    });
  });

  router.get('/:id/view', (req, res) => {
    const db = getDB();
    const fileRecord = db.prepare(`SELECT * FROM files WHERE id=?`).get(req.params.id);
    if (!fileRecord) return res.status(404).json({ error: 'Fichier non trouvé.' });
    const filePath = path.join(uploadDir, fileRecord.name);
    res.setHeader('Content-Type', fileRecord.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${fileRecord.original_name}"`);
    fs.createReadStream(filePath).pipe(res);
  });

  router.delete('/:id', (req, res) => {
    const db = getDB();
    const fileRecord = db.prepare(`SELECT * FROM files WHERE id=?`).get(req.params.id);
    if (!fileRecord) return res.status(404).json({ error: 'Fichier non trouvé.' });
    const filePath = path.join(uploadDir, fileRecord.name);
    try { fs.unlinkSync(filePath); } catch (e) { /* ignore si déjà supprimé */ }
    db.prepare(`DELETE FROM files WHERE id=?`).run(req.params.id);
    res.json({ ok: true });
  });

  return router;
};
