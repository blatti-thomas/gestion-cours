import React, { useEffect } from 'react';
import useStore from './store/useStore';
import { getSettings, getCourseSubjects, getAuthEtat, onDeconnexion, getModules } from './utils/api';
import { vueActive } from './routes';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import Shell from './components/Shell';
import Connexion from './components/Connexion';
import Aujourdhui from './components/Aujourdhui/Aujourdhui';
// Tasks reste dans le bundle principal : l'accueil l'importe déjà
import Tasks from './components/Tasks/Tasks';
// Vues chargées à la demande : le lancement ne télécharge que l'accueil
const CHARGER = {
  Calendar:    () => import('./components/Calendar/Calendar'),
  Notes:       () => import('./components/Notes/Notes'),
  Grades:      () => import('./components/Grades/Grades'),
  GapsBot:     () => import('./components/GapsBot/GapsBot'),
  Settings:    () => import('./components/Settings/Settings'),
  Boite:       () => import('./components/Mails/Boite'),
  Discuter:    () => import('./components/Mails/Discuter'),
  Regles:      () => import('./components/Mails/Regles'),
  Suggestions: () => import('./components/Mails/Suggestions'),
  Journal:     () => import('./components/Mails/Journal'),
};
const { Calendar, Notes, Grades, GapsBot, Settings, Boite, Discuter, Regles, Suggestions, Journal } =
  Object.fromEntries(Object.entries(CHARGER).map(([nom, f]) => [nom, React.lazy(f)]));

// Fichier d'une vue absent (nouvelle version installée entre-temps) : un rechargement suffit
const ERREUR_CHUNK = /dynamically imported module|Importing a module script failed|Failed to fetch/i;

// ─── Error Boundary ───────────────────────────────────────────────────────

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
    // Un seul rechargement automatique, pour ne pas boucler si le serveur est injoignable
    if (ERREUR_CHUNK.test(error?.message || '') && !sessionStorage.getItem('rechargeChunk')) {
      sessionStorage.setItem('rechargeChunk', '1');
      window.location.reload();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-10 flex flex-col items-start gap-3">
          <h2 className="text-lg font-semibold">Une erreur est survenue</h2>
          <p className="text-sm text-muted-foreground">{this.state.error?.message || 'Erreur inconnue'}</p>
          <Button variant="outline" onClick={() => this.setState({ hasError: false, error: null })}>Réessayer</Button>
        </div>
      );
    }
    return this.props.children;
  }
}

const views = {
  aujourdhui: Aujourdhui,
  calendar:   Calendar,
  tasks:      Tasks,
  notes:      Notes,
  grades:     Grades,
  gapsbot:    GapsBot,
  mails:      Boite,
  'mails-discuter':    Discuter,
  'mails-regles':      Regles,
  'mails-suggestions': Suggestions,
  'mails-journal':     Journal,
  settings:   Settings,
};

export default function App() {
  const { auth, setAuth, activeView, setActiveView, syncFromUrl, setSubjects, setSettings, setCourseSubjects, modules, setModules } = useStore();
  const [configure, setConfigure] = React.useState(true);
  const ActiveComponent = views[activeView] || Aujourdhui;

  // Session : vérifiée au démarrage ; toute réponse 401 ramène à l'écran de connexion
  useEffect(() => {
    onDeconnexion(() => setAuth('deconnecte'));
    getAuthEtat()
      .then((r) => { setConfigure(r.data.configure); setAuth(r.data.connecte ? 'connecte' : 'deconnecte'); })
      .catch(() => setAuth('deconnecte'));
  }, []);

  // Boutons précédent / suivant du navigateur
  useEffect(() => {
    const surRetour = () => syncFromUrl();
    window.addEventListener('popstate', surRetour);
    return () => window.removeEventListener('popstate', surRetour);
  }, [syncFromUrl]);

  // Charger les settings une fois connecté
  useEffect(() => {
    if (auth !== 'connecte') return;
    getSettings().then(res => {
      if (res.data.subjects)     setSubjects(res.data.subjects);
      if (res.data.appSettings)  setSettings(res.data.appSettings);
    }).catch(() => {});
  }, [auth]);

  // Une fois l'accueil affiché, préchargement des autres vues : changer de page reste instantané
  useEffect(() => {
    if (auth !== 'connecte') return;
    const t = setTimeout(() => {
      Object.values(CHARGER).forEach((f) => f().catch(() => {}));
    }, 1500);
    return () => clearTimeout(t);
  }, [auth]);

  // Modules optionnels : chargés une fois connecté (en cas d'échec, tout reste visible)
  useEffect(() => {
    if (auth !== 'connecte') return;
    getModules().then((r) => setModules(r.data)).catch(() => {});
  }, [auth]);

  // Vue d'un module désactivé (signet, ancien lien) : retour à l'accueil
  useEffect(() => {
    if (!vueActive(activeView, modules)) setActiveView('aujourdhui', { remplacer: true });
  }, [activeView, modules]);

  // Cours de l'horaire (rechargés à chaque changement de vue, ex: après un import .ics)
  useEffect(() => {
    if (auth !== 'connecte') return;
    getCourseSubjects().then(res => setCourseSubjects(res.data)).catch(() => {});
  }, [activeView, auth]);

  if (auth === 'inconnu') return <div className="min-h-dvh bg-background" />;
  if (auth === 'deconnecte') return <Connexion nonConfigure={!configure} onConnecte={() => setAuth('connecte')} />;

  return (
    <>
      <Shell>
        <ErrorBoundary key={activeView}>
          <React.Suspense fallback={null}>
            <ActiveComponent />
          </React.Suspense>
        </ErrorBoundary>
      </Shell>
      {/* En haut : ne masque ni la barre d'onglets ni le bouton d'action du téléphone */}
      <Toaster position="top-center" richColors={false} closeButton />
    </>
  );
}
