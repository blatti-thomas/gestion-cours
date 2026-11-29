import React, { useEffect } from 'react';
import useStore from './store/useStore';
import { getSettings, getCourseSubjects, getAuthEtat, onDeconnexion } from './utils/api';
import Toast from './components/Toast';
import Shell from './components/Shell';
import Connexion from './components/Connexion';
import Aujourdhui from './components/Aujourdhui/Aujourdhui';
import Calendar from './components/Calendar/Calendar';
import Tasks from './components/Tasks/Tasks';
import Notes from './components/Notes/Notes';
import Grades from './components/Grades/Grades';
import GapsBot from './components/GapsBot/GapsBot';
import Settings from './components/Settings/Settings';
import Boite from './components/Mails/Boite';
import Discuter from './components/Mails/Discuter';
import Regles from './components/Mails/Regles';
import Suggestions from './components/Mails/Suggestions';
import Journal from './components/Mails/Journal';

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
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-5 flex flex-col gap-ax-2">
          <h2 className="text-ax-heading-sm"><span aria-hidden="true" className="text-ax-alerte">[!] </span>Une erreur est survenue</h2>
          <p className="text-ax-body text-ax-fog">{this.state.error?.message || 'Erreur inconnue'}</p>
          <button type="button" onClick={() => this.setState({ hasError: false, error: null })}
            className="self-start text-ax-body text-ax-paper underline underline-offset-4">
            Réessayer <span aria-hidden="true">→</span>
          </button>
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
  const { auth, setAuth, activeView, syncFromUrl, toasts, removeToast, setSubjects, setSettings, setCourseSubjects } = useStore();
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

  // Cours de l'horaire (rechargés à chaque changement de vue, ex: après un import .ics)
  useEffect(() => {
    if (auth !== 'connecte') return;
    getCourseSubjects().then(res => setCourseSubjects(res.data)).catch(() => {});
  }, [activeView, auth]);

  // Auto-dismiss toasts
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => removeToast(toasts[0].id), 3500);
    return () => clearTimeout(timer);
  }, [toasts, removeToast]);

  if (auth === 'inconnu') return <div className="ax-root" />;
  if (auth === 'deconnecte') return <Connexion nonConfigure={!configure} onConnecte={() => setAuth('connecte')} />;

  return (
    <>
      <Shell>
        <ErrorBoundary key={activeView}>
          <ActiveComponent />
        </ErrorBoundary>
      </Shell>
      {/* Toasts - au-dessus de la nav mobile */}
      <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onClose={() => removeToast(t.id)} />
        ))}
      </div>
    </>
  );
}
