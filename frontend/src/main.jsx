import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import useStore from './store/useStore';
import './index.css';

// Enregistrement du Service Worker pour les notifications push (PWA)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      console.log('[SW] Service Worker enregistré:', registration.scope);
    } catch (err) {
      console.error('[SW] Échec enregistrement:', err);
    }
  });

  // Écouter les messages du Service Worker (clic sur notification)
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'NOTIFICATION_CLICK') {
      const url = event.data.url;
      const params = new URLSearchParams(url.split('?')[1] || '');
      const view = params.get('view');
      if (view) {
        useStore.getState().setActiveView(view);
      }
    }
  });
}

// Page interne du design system (chargée à part, hors du bundle principal)
const Styleguide = React.lazy(() => import('./styleguide/Styleguide'));
const estStyleguide = window.location.pathname.replace(/\/+$/, '') === '/styleguide';

const page = estStyleguide
  ? <React.Suspense fallback={null}><Styleguide /></React.Suspense>
  : <App />;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {page}
  </React.StrictMode>
);
