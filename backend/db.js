const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db;

function initDB(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'tmp'), { recursive: true });

  db = new Database(path.join(dataDir, 'cours.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS calendars (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      color      TEXT DEFAULT '#6366f1',
      type       TEXT DEFAULT 'custom',
      visible    INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS import_sessions (
      id             TEXT PRIMARY KEY,
      calendar_id    TEXT NOT NULL,
      filename       TEXT,
      imported_count INTEGER DEFAULT 0,
      created_at     TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS events (
      id                TEXT PRIMARY KEY,
      title             TEXT NOT NULL,
      description       TEXT,
      start_date        TEXT NOT NULL,
      end_date          TEXT NOT NULL,
      color             TEXT DEFAULT '#6366f1',
      all_day           INTEGER DEFAULT 0,
      subject           TEXT,
      location          TEXT,
      source            TEXT DEFAULT 'manual',
      calendar_id       TEXT,
      import_session_id TEXT,
      recurrence_group  TEXT,
      created_at        TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE SET NULL,
      FOREIGN KEY (import_session_id) REFERENCES import_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      description TEXT,
      due_date    TEXT,
      priority    TEXT DEFAULT 'medium',
      subject     TEXT,
      completed   INTEGER DEFAULT 0,
      event_id    TEXT,
      calendar_id TEXT,
      created_at  TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL,
      FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL,
      content    TEXT DEFAULT '',
      color      TEXT DEFAULT '#1e293b',
      pinned     INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id         TEXT PRIMARY KEY,
      endpoint   TEXT NOT NULL UNIQUE,
      keys_p256dh TEXT NOT NULL,
      keys_auth  TEXT NOT NULL,
      device_name TEXT DEFAULT 'Appareil inconnu',
      created_at TEXT DEFAULT (datetime('now')),
      last_used  TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_log (
      id         TEXT PRIMARY KEY,
      type       TEXT NOT NULL,
      title      TEXT NOT NULL,
      body       TEXT,
      sent_at    TEXT DEFAULT (datetime('now')),
      target_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0
    );
  `);

  // Migrations : ajouter colonnes manquantes si DB existante
  const eventCols = db.prepare(`PRAGMA table_info(events)`).all().map(c => c.name);
  if (!eventCols.includes('location'))          db.exec(`ALTER TABLE events ADD COLUMN location TEXT`);
  if (!eventCols.includes('calendar_id'))       db.exec(`ALTER TABLE events ADD COLUMN calendar_id TEXT`);
  if (!eventCols.includes('import_session_id')) db.exec(`ALTER TABLE events ADD COLUMN import_session_id TEXT`);

  // Migration : recurrence_group pour lier les événements récurrents
  if (!eventCols.includes('recurrence_group')) {
    db.exec(`ALTER TABLE events ADD COLUMN recurrence_group TEXT`);

    // Backfill : extraire le UID de base des events ICS existants
    const icsEvents = db.prepare(`SELECT id FROM events WHERE source = 'ics'`).all();
    if (icsEvents.length > 0) {
      const baseUidMap = {};
      for (const ev of icsEvents) {
        const lastUnderscore = ev.id.lastIndexOf('_');
        if (lastUnderscore > 0) {
          const baseUid = ev.id.substring(0, lastUnderscore);
          const suffix  = ev.id.substring(lastUnderscore + 1);
          if (/^\d+$/.test(suffix)) {
            if (!baseUidMap[baseUid]) baseUidMap[baseUid] = [];
            baseUidMap[baseUid].push(ev.id);
          }
        }
      }
      const updateStmt = db.prepare(`UPDATE events SET recurrence_group = ? WHERE id = ?`);
      const backfill = db.transaction(() => {
        for (const [baseUid, ids] of Object.entries(baseUidMap)) {
          if (ids.length > 1) {
            for (const id of ids) updateStmt.run(baseUid, id);
          }
        }
      });
      backfill();
      const filled = Object.values(baseUidMap).filter(ids => ids.length > 1).reduce((s, ids) => s + ids.length, 0);
      if (filled > 0) console.log(`[Migration] recurrence_group rempli pour ${filled} événements récurrents.`);
    }
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_events_recurrence_group ON events(recurrence_group)`);

  // Migration : ajouter colonne 'tag' à notification_log pour le dédoublonnage
  const notifCols = db.prepare(`PRAGMA table_info(notification_log)`).all().map(c => c.name);
  if (!notifCols.includes('tag')) {
    db.exec(`ALTER TABLE notification_log ADD COLUMN tag TEXT`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_notification_log_tag ON notification_log(tag)`);
    console.log('[Migration] Colonne tag ajoutée à notification_log.');
  }

  const taskCols = db.prepare(`PRAGMA table_info(tasks)`).all().map(c => c.name);
  if (!taskCols.includes('calendar_id')) db.exec(`ALTER TABLE tasks ADD COLUMN calendar_id TEXT`);
  if (!taskCols.includes('task_type'))   db.exec(`ALTER TABLE tasks ADD COLUMN task_type TEXT DEFAULT 'devoir'`);

  // Paramètres par défaut
  const defaultSubjects = JSON.stringify([
    'Maths','Physique','Chimie','Info','Électronique',
    'Anglais','Français','Histoire','Autres'
  ]);
  db.prepare(
    `INSERT OR IGNORE INTO settings (key, value) VALUES ('subjects', ?)`
  ).run(defaultSubjects);

  // Calendriers par défaut (première installation)
  const existing = db.prepare(`SELECT COUNT(*) as n FROM calendars`).get();
  if (existing.n === 0) {
    const ins = db.prepare(`INSERT INTO calendars (id, name, color, type) VALUES (?,?,?,?)`);
    ins.run('cal-cours',   'Cours',      '#6366f1', 'cours');
    ins.run('cal-devoirs', 'Devoirs',    '#f59e0b', 'devoirs');
    ins.run('cal-perso',   'Personnel',  '#10b981', 'perso');
  }

  console.log('Base de données initialisée.');
  return db;
}

function getDB() {
  if (!db) throw new Error('DB non initialisée.');
  return db;
}

module.exports = { initDB, getDB };
