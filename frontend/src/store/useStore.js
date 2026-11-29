import { create } from 'zustand';
import { normaliserVue, vueDepuisUrl, VUES } from '../routes';

const useStore = create((set) => ({
  // Authentification : 'inconnu' (vérification en cours) | 'connecte' | 'deconnecte'
  auth: 'inconnu',
  setAuth: (auth) => set({ auth }),

  // Navigation : la vue active suit l'URL (retour arrière du navigateur, liens des notifications)
  activeView: vueDepuisUrl(),
  setActiveView: (view, { remplacer = false } = {}) => {
    const v = normaliserVue(view);
    const chemin = VUES[v].chemin;
    if (window.location.pathname !== chemin || window.location.search) {
      window.history[remplacer ? 'replaceState' : 'pushState']({ vue: v }, '', chemin);
    }
    set({ activeView: v });
  },
  syncFromUrl: () => set({ activeView: vueDepuisUrl() }),

  // Règle pré-remplie depuis la boîte triée (« Règle pour <domaine> »), lue une fois par l'écran Règles
  regleProposee: null,
  setRegleProposee: (regleProposee) => set({ regleProposee }),

  // Toasts
  toasts: [],
  addToast: (message, type = 'success') =>
    set((s) => ({
      toasts: [...s.toasts, { id: Date.now(), message, type }],
    })),
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  // Matières — chargées depuis l'API, modifiables dans Paramètres
  subjects: ['Maths','Physique','Chimie','Info','Électronique','Anglais','Français','Histoire','Autres'],
  setSubjects: (subjects) => set({ subjects }),

  // Cours de l'horaire actuel (événements .ics importés) — proposés comme matières
  courseSubjects: [],
  setCourseSubjects: (courseSubjects) => set({ courseSubjects }),

  // Paramètres globaux de l'app
  settings: {
    appName: 'Gestion de cours',
    accentColor: '#6366f1',
    defaultCalendarId: 'cal-cours',
    showWeekends: true,
  },
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
}));

export default useStore;
