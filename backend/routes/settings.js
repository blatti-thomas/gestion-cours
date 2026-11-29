const express = require('express');
const { getDB } = require('../db');

const router = express.Router();

// GET /api/settings — retourne tous les paramètres
router.get('/', (req, res) => {
  const db = getDB();
  const rows = db.prepare(`SELECT key, value FROM settings`).all();
  const settings = {};
  for (const r of rows) {
    try { settings[r.key] = JSON.parse(r.value); }
    catch { settings[r.key] = r.value; }
  }
  res.json(settings);
});

// PUT /api/settings — sauvegarde un ou plusieurs paramètres
router.put('/', (req, res) => {
  const db = getDB();
  const upsert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?,?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value`
  );
  const save = db.transaction((data) => {
    for (const [key, value] of Object.entries(data)) {
      upsert.run(key, JSON.stringify(value));
    }
  });
  save(req.body);
  res.json({ ok: true });
});

module.exports = router;
