const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { initDB } = require('../db');
const { resume, isoLocal } = require('../routes/widget');

const dossierTemporaire = () => fs.mkdtempSync(path.join(os.tmpdir(), 'widget-'));
const H = 3600 * 1000;
const JOUR = 24 * H;

function remplir(db, maintenant) {
  const dans = (ms) => new Date(maintenant + ms).toISOString();
  const cours = db.prepare(`INSERT INTO events (id, title, subject, location, description, start_date, end_date, all_day, calendar_id)
                            VALUES (?, ?, ?, ?, 'SECRET', ?, ?, ?, ?)`);
  cours.run('passe', 'Ancien', 'Ancien', 'A1', dans(-3 * H), dans(-2 * H), 0, 'cal-cours');
  cours.run('en-cours', 'RegNum - cours', 'RegNum', 'B2', dans(-H), dans(H), 0, 'cal-cours');
  cours.run('journee', 'Férié', 'Férié', '', dans(JOUR), dans(2 * JOUR), 1, 'cal-cours');
  cours.run('perso', 'Dentiste', 'Dentiste', '', dans(H), dans(2 * H), 0, 'cal-perso');
  for (let i = 6; i >= 1; i--) cours.run(`c${i}`, `Cours ${i}`, 'SysRF', '', dans(i * JOUR), dans(i * JOUR + H), 0, 'cal-cours');

  const tache = db.prepare(`INSERT INTO tasks (id, title, description, subject, due_date, completed, task_type, calendar_id)
                            VALUES (?, ?, 'SECRET', ?, ?, ?, ?, ?)`);
  tache.run('retard', 'Rapport', 'SysRF', dans(-JOUR), 0, 'devoir', 'cal-devoirs');
  tache.run('test-passe', 'Vieux test', 'SysRF', dans(-JOUR), 0, 'test', null);
  tache.run('fait', 'Fini', 'SysRF', dans(JOUR), 1, 'devoir', null);
  tache.run('privee', 'Impôts', '', dans(JOUR), 0, 'devoir', 'cal-perso');
  tache.run('sans-date', 'Un jour', '', null, 0, 'devoir', null);
  tache.run('examen', 'Examen final', '', dans(30 * JOUR), 0, 'examen', null);
  for (let i = 1; i <= 8; i++) tache.run(`t${i}`, 'x'.repeat(1000), 'RegNum', dans(i * JOUR - H), 0, 'devoir', null);
}

test('isoLocal : heure de Zurich, été comme hiver', () => {
  assert.strictEqual(isoLocal(Date.parse('2026-12-14T07:15:00Z')), '2026-12-14T08:15:00+01:00');
  assert.strictEqual(isoLocal(Date.parse('2026-07-01T22:30:00.500Z')), '2026-07-02T00:30:00+02:00');
});

test('resume : filtres, ordre, limites et compteurs', (t) => {
  const dossier = dossierTemporaire();
  const db = initDB(dossier);
  t.after(() => { db.close(); fs.rmSync(dossier, { recursive: true, force: true }); });
  const maintenant = Date.parse('2026-12-14T09:00:00Z');
  remplir(db, maintenant);

  const r = resume(db, maintenant, 'https://exemple.test');
  assert.deepStrictEqual(r.nextClasses.map((c) => c.id), ['en-cours', 'c1', 'c2', 'c3', 'c4']);
  assert.strictEqual(r.nextClasses[0].room, 'B2');
  assert.strictEqual(r.nextClasses[1].room, null);
  assert.strictEqual(r.nextClasses[0].url, 'https://exemple.test/cours/calendrier');
  assert.deepStrictEqual(r.upcomingTasks.map((x) => x.id), ['retard', 't1', 't2', 't3', 't4', 't5', 't6', 't7']);
  assert.deepStrictEqual(r.counts, { tasksDue7d: 7, tasksOverdue: 1 });
  assert.ok(!JSON.stringify(r).includes('SECRET'));
  assert.ok(JSON.stringify(r).length < 50 * 1024);
});

// Démarre le vrai serveur sur une base jetable
async function serveur(t, env) {
  const dossier = dossierTemporaire();
  const port = 20000 + Math.floor(Math.random() * 20000);
  const processus = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: {
      ...process.env, PORT: String(port), PORT_INTERNE: '0', DATA_DIR: dossier,
      SCHEDULER_DESACTIVE: '1', WIDGET_ENABLED: '', WIDGET_BASE_URL: '', ...env,
    },
    stdio: 'ignore',
  });
  t.after(async () => {
    const fin = new Promise((ok) => processus.once('exit', ok));
    processus.kill();
    await fin;
    fs.rmSync(dossier, { recursive: true, force: true });
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${url}/health`)).ok) return { url, dossier }; } catch { /* pas encore prêt */ }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error('Serveur non démarré');
}

test('HTTP : sans cookie, GET seulement, sans écriture', async (t) => {
  const { url, dossier } = await serveur(t, { WIDGET_ENABLED: '1' });
  const db = new Database(path.join(dossier, 'cours.db'));
  t.after(() => db.close());
  remplir(db, Date.now());
  const version = db.pragma('data_version', { simple: true });

  const rep = await fetch(`${url}/api/widget`);
  assert.strictEqual(rep.status, 200);
  assert.strictEqual(rep.headers.get('set-cookie'), null);
  assert.strictEqual(rep.headers.get('cache-control'), 'no-store');
  assert.ok((await rep.json()).nextClasses[0].url.startsWith(url));

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.strictEqual((await fetch(`${url}/api/widget`, { method })).status, 405, method);
  }
  const envoi = new FormData();
  envoi.append('fichier', new Blob(['x']), 'x.txt');
  assert.strictEqual((await fetch(`${url}/api/widget`, { method: 'POST', body: envoi })).status, 405);
  assert.deepStrictEqual(fs.readdirSync(path.join(dossier, 'tmp')), []);
  assert.strictEqual(db.pragma('data_version', { simple: true }), version);

  // Le reste de l'API exige toujours la connexion
  assert.strictEqual((await fetch(`${url}/api/tasks`)).status, 401);
});

test('HTTP : fermé si WIDGET_ENABLED est absent', async (t) => {
  const { url } = await serveur(t, {});
  assert.strictEqual((await fetch(`${url}/api/widget`)).status, 401);
});
