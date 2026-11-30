// ─────────────────────────────────────────────────────────────────────────────
// Service Worker — application unifiée cours + mails (notifications push)
// ─────────────────────────────────────────────────────────────────────────────

// Version incrémentée à chaque changement d'interface : l'ancien cache est supprimé à l'activation
const CACHE_NAME = 'gestion-cours-v10';
const SHELL = '/';
const TIMEOUT_MS = 5000;
const RETRIES = 2;
const MAX_ASSETS = 80;

function fetchTimeout(request, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return fetch(request.clone(), { signal: c.signal }).finally(() => clearTimeout(t));
}

async function fetchRetry(request) {
  let last;
  for (let i = 0; i <= RETRIES; i++) {
    try { return await fetchTimeout(request, TIMEOUT_MS); }
    catch (e) { last = e; await new Promise((r) => setTimeout(r, 400 * 2 ** i)); }
  }
  throw last;
}

// Install — pre-cache la page d'accueil
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/']))
  );
});

// Activate — nettoyer les anciens caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Push — recevoir et afficher une notification
self.addEventListener('push', (event) => {
  let data = { title: 'Gestion de Cours', body: 'Nouvelle notification', tag: 'default' };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'default',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/',
      type: data.type || 'general',
    },
    actions: data.actions || [],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

// Notification click — ouvrir l'app à la bonne page
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      // Si l'app est déjà ouverte, la focus et naviguer
      for (const client of clients) {
        if (client.url.includes(self.location.origin)) {
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            url: targetUrl,
            notificationType: event.notification.data?.type,
          });
          return client.focus();
        }
      }
      // Sinon ouvrir une nouvelle fenêtre
      return self.clients.openWindow(targetUrl);
    })
  );
});

// Fetch — cache-first pour les fichiers de build (/assets/), network-first pour le reste
// Ne jamais intercepter les requêtes d'icônes (laisse iOS/Safari les fetch directement)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ne pas cacher les requêtes API
  if (url.pathname.startsWith('/api/')) return;

  // Ne pas intercepter les icônes — laisse le navigateur les gérer directement
  // (important pour que iOS charge correctement les apple-touch-icon)
  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname.includes('apple-touch-icon') ||
    url.pathname === '/manifest.json'
  ) return;

  // Seules les requêtes GET passent par le cache ; le reste va directement au réseau
  if (request.method !== 'GET') return;

  // Retry de la page d'erreur : vrai fetch réseau, sans repli cache
  if (request.cache === 'reload') return;

  // Fichiers de build (nom haché, jamais modifiés) : cache d'abord, réseau sinon.
  // Le lancement de l'app ne dépend alors que de la page et de l'API.
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const enCache = await caches.match(request);
      if (enCache) return enCache;
      const response = await fetchRetry(request);
      if (response.ok && response.type === 'basic') {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(async (c) => {
          await c.put(request, clone);
          // Chaque build ajoute de nouveaux fichiers : on garde les plus récents
          const anciens = (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith('/assets/'));
          await Promise.all(anciens.slice(0, -MAX_ASSETS).map((r) => c.delete(r)));
        }).catch(() => {});
      }
      return response;
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetchRetry(request);
      // Jamais de réponse d'erreur ni opaque en cache
      if (response.ok && response.type === 'basic') {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
      }
      return response;
    } catch (err) {
      const enCache = await caches.match(request);
      // Page : copie en cache, puis app shell, puis page d'erreur
      if (request.mode === 'navigate') {
        return enCache || (await caches.match(SHELL)) || pageHorsLigne(url, err);
      }
      return enCache || Response.error();
    }
  })());
});

// Page affichée quand le serveur ne répond pas (aucune ressource externe, styles en ligne)
function pageHorsLigne(url, err) {
  const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const detail = echapper((err && (err.message || err.name)) || 'inconnue');
  const heure = new Date().toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' });
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<title>Serveur injoignable</title>
<style>
  html, body { margin: 0; background: #000; color: #eee; }
  body { font-family: "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace; font-size: 15px; line-height: 1.6;
         padding: max(24px, env(safe-area-inset-top)) 24px 24px; }
  main { max-width: 34rem; }
  h1 { font-size: 17px; margin: 0 0 16px; }
  .alerte { color: #f2555a; }
  p, li { margin: 0 0 10px; }
  ol { padding-left: 20px; margin: 0 0 20px; }
  code { background: #191919; padding: 1px 4px; border-radius: 2px; }
  .detail { color: #7e7e7e; font-size: 13px; border-left: 2px solid #202020; padding-left: 10px; margin: 0 0 24px; }
  button { font: inherit; font-weight: 700; color: #eee; background: #da5c2c; border: 0; border-radius: 2px; padding: 10px 18px; }
</style>
</head>
<body>
<main>
  <h1><span class="alerte">[!]</span> Serveur injoignable</h1>
  <p>Cet appareil n'arrive pas à joindre <code>${echapper(url.host)}</code>.</p>
  <ol>
    <li>Hors de la maison : Tailscale doit être activé, avec « Use Tailscale DNS ».</li>
    <li>À la maison : être sur le Wi-Fi du réseau local.</li>
  </ol>
  <p class="detail">Erreur : ${detail}<br>Page : ${echapper(url.pathname)} · ${heure}</p>
  <button id="r">Réessayer</button>
  <button id="x" style="background:#333;margin-left:8px">Réinitialiser</button>
</main>
<script>
  async function retry() {
    try { const r = await fetch('/', { cache: 'reload' }); if (r.ok) location.replace('/'); } catch (e) {}
  }
  async function reset() {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    location.replace('/');
  }
  document.getElementById('r').onclick = retry;
  document.getElementById('x').onclick = reset;
  addEventListener('online', retry);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });
  setInterval(retry, 5000);
</script>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
