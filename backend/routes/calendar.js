const express = require('express');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const IcalExpander = require('ical-expander');
const ICAL = require('ical.js');
const { getDB } = require('../db');

function colorForSummary(summary) {
  const colors = ['#6366f1','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316','#ec4899','#14b8a6','#a78bfa'];
  let hash = 0;
  for (let i = 0; i < summary.length; i++) hash = summary.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

module.exports = function(dataDir) {
  const router = express.Router();

  // POST /api/calendar/import
  router.post('/import', (req, res) => {
    if (!req.files || !req.files.ics) {
      return res.status(400).json({ error: 'Aucun fichier .ics fourni.' });
    }
    const db = getDB();
    const icsFile = req.files.ics;
    const calendarId = req.body.calendar_id || 'cal-cours';

    const cal = db.prepare(`SELECT * FROM calendars WHERE id=?`).get(calendarId);
    if (!cal) return res.status(404).json({ error: 'Calendrier introuvable.' });

    let icsContent;
    try {
      icsContent = icsFile.tempFilePath
        ? fs.readFileSync(icsFile.tempFilePath, 'utf-8')
        : icsFile.data.toString('utf-8');
    } catch (e) {
      return res.status(400).json({ error: 'Impossible de lire le fichier : ' + e.message });
    }

    // Plage d'expansion — par défaut 2 ans autour d'aujourd'hui
    const rangeStart = req.body.range_start
      ? new Date(req.body.range_start)
      : new Date(Date.now() - 60  * 24 * 3600 * 1000);
    const rangeEnd = req.body.range_end
      ? new Date(req.body.range_end)
      : new Date(Date.now() + 730 * 24 * 3600 * 1000);

    console.log(`[ICS] Import plage: ${rangeStart.toISOString()} → ${rangeEnd.toISOString()}`);

    let expander;
    try {
      expander = new IcalExpander({ ics: icsContent, maxIterationCount: 2000 });
    } catch (e) {
      return res.status(400).json({ error: 'Fichier .ics invalide : ' + e.message });
    }

    let results;
    try {
      results = expander.between(rangeStart, rangeEnd);
      console.log(`[ICS] Trouvé: ${results.events.length} événements simples, ${results.occurrences.length} occurrences récurrentes`);
    } catch (e) {
      return res.status(400).json({ error: 'Erreur expansion : ' + e.message });
    }

    const sessionId = uuidv4();
    db.prepare(`INSERT INTO import_sessions (id, calendar_id, filename) VALUES (?,?,?)`)
      .run(sessionId, calendarId, icsFile.name);

    const insertEvent = db.prepare(`
      INSERT OR IGNORE INTO events
        (id, title, description, start_date, end_date, color, all_day, subject, location, source, calendar_id, import_session_id, recurrence_group)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);

    let imported = 0;

    const insertAll = db.transaction(() => {
      // Événements simples
      for (const ev of results.events) {
        const summary  = ev.summary   || 'Sans titre';
        const subject  = summary.split('-')[0].trim();
        const uid      = (ev.uid || uuidv4()) + '_' + ev.startDate.toJSDate().getTime();
        insertEvent.run(
          uid, summary, ev.description || '',
          ev.startDate.toJSDate().toISOString(),
          ev.endDate ? ev.endDate.toJSDate().toISOString() : ev.startDate.toJSDate().toISOString(),
          colorForSummary(subject), ev.startDate.isDate ? 1 : 0,
          subject, ev.location || '', 'ics', calendarId, sessionId,
          null  // pas récurrent
        );
        imported++;
      }

      // Occurrences récurrentes (EXDATE déjà filtrées)
      for (const occ of results.occurrences) {
        const item    = occ.item;
        const summary = item.summary  || 'Sans titre';
        const subject = summary.split('-')[0].trim();
        const uid     = (item.uid || uuidv4()) + '_' + occ.startDate.toJSDate().getTime();
        const recurrenceGroup = item.uid || null;
        insertEvent.run(
          uid, summary, item.description || '',
          occ.startDate.toJSDate().toISOString(),
          occ.endDate ? occ.endDate.toJSDate().toISOString() : occ.startDate.toJSDate().toISOString(),
          colorForSummary(subject), occ.startDate.isDate ? 1 : 0,
          subject, item.location || '', 'ics', calendarId, sessionId,
          recurrenceGroup  // lien série récurrente
        );
        imported++;
      }
    });

    insertAll();
    db.prepare(`UPDATE import_sessions SET imported_count=? WHERE id=?`).run(imported, sessionId);

    res.json({ imported, session_id: sessionId, calendar_id: calendarId });
  });

  // GET /api/calendar/export
  router.get('/export', (req, res) => {
    const db = getDB();
    const { calendar_id } = req.query;
    const events = calendar_id
      ? db.prepare(`SELECT * FROM events WHERE calendar_id=? ORDER BY start_date`).all(calendar_id)
      : db.prepare(`SELECT * FROM events ORDER BY start_date`).all();

    const cal = new ICAL.Component(['vcalendar', [], []]);
    cal.updatePropertyWithValue('prodid', '-//Gestion Cours//FR');
    cal.updatePropertyWithValue('version', '2.0');

    for (const ev of events) {
      const vevent = new ICAL.Component('vevent');
      vevent.updatePropertyWithValue('uid', ev.id);
      vevent.updatePropertyWithValue('summary', ev.title);
      if (ev.description) vevent.updatePropertyWithValue('description', ev.description);
      if (ev.location)    vevent.updatePropertyWithValue('location', ev.location);
      vevent.updatePropertyWithValue('dtstart', ICAL.Time.fromJSDate(new Date(ev.start_date)));
      vevent.updatePropertyWithValue('dtend',   ICAL.Time.fromJSDate(new Date(ev.end_date)));
      cal.addSubcomponent(vevent);
    }

    res.setHeader('Content-Type', 'text/calendar');
    res.setHeader('Content-Disposition', `attachment; filename="${calendar_id || 'cours'}.ics"`);
    res.send(cal.toString());
  });

  return router;
};
