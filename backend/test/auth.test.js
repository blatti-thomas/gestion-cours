const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { hacher } = require('../motdepasse');

const MOT_DE_PASSE = 'mot-de-passe-de-test';
const ICS = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:t1', 'SUMMARY:Test - cours',
  'DTSTART:' + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

const envoi = (champ, contenu) => {
  const f = new FormData();
  f.append(champ, new Blob([contenu]), 'x.ics');
  return f;
};

test('connexion : casse des routes et envoi de fichiers', async (t) => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const processus = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: {
      ...process.env, PORT: String(port), PORT_INTERNE: '0', DATA_DIR: dossier, SCHEDULER_DESACTIVE: '1',
      GESTION_MOT_DE_PASSE_HASH: hacher(MOT_DE_PASSE), GESTION_SESSION_SECRET: 'x'.repeat(40),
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
    try { if ((await fetch(`${url}/health`)).ok) break; } catch { /* pas encore prêt */ }
    await new Promise((ok) => setTimeout(ok, 100));
  }

  for (const chemin of ['/api/tasks', '/API/tasks', '/Api/notes', '/aPI/events', '/API/settings', '/api/AUTH/../tasks']) {
    assert.strictEqual((await fetch(url + chemin)).status, 401, chemin);
  }

  // Envoi anonyme : refusé, et rien n'est écrit
  for (const chemin of ['/api/calendar/import', '/API/CALENDAR/import', '/api/tasks', '/', '/ailleurs']) {
    const rep = await fetch(url + chemin, { method: 'POST', body: envoi('ics', ICS) });
    assert.ok(rep.status === 401 || rep.status === 404, `${chemin} : ${rep.status}`);
  }
  assert.deepStrictEqual(fs.readdirSync(path.join(dossier, 'tmp')), []);

  // Une fois connecté, l'import .ics fonctionne toujours
  const connexion = await fetch(`${url}/api/auth/connexion`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mot_de_passe: MOT_DE_PASSE }),
  });
  assert.strictEqual(connexion.status, 200);
  const cookie = connexion.headers.get('set-cookie').split(';')[0];
  const rep = await fetch(`${url}/api/calendar/import`, { method: 'POST', headers: { cookie }, body: envoi('ics', ICS) });
  assert.strictEqual(rep.status, 200);
  assert.strictEqual((await rep.json()).imported, 1);
});
