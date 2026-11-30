import { toast } from 'sonner';
import { create } from 'zustand';
import { normaliserVue, vueDepuisUrl, VUES } from '../routes';

const useStore = create((set, get) => ({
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

  // Création demandée depuis une autre page (ex. « Nouveau devoir » sur Aujourd'hui) :
  // la vue cible ouvre son formulaire puis remet la valeur à null
  creationDemandee: null,
  demanderCreation: (vue) => { set({ creationDemandee: vue }); get().setActiveView(vue); },
  setCreationDemandee: (creationDemandee) => set({ creationDemandee }),

  // Messages brefs (sonner) : addToast(message, 'success' | 'error')
  addToast: (message, type = 'success') => {
    if (type === 'error') toast.error(message); else toast.success(message);
  },

  // Matières — chargées depuis l'API, modifiables dans Paramètres
  subjects: ['Maths','Physique','Chimie','Info','Électronique','Anglais','Français','Histoire','Autres'],
  setSubjects: (subjects) => set({ subjects }),

  // Cours de l'horaire actuel (événements .ics importés) — proposés comme matières
  courseSubjects: [],
  setCourseSubjects: (courseSubjects) => set({ courseSubjects }),

  // Modules optionnels actifs sur le serveur ; null tant que /api/modules n'a pas répondu
  modules: null,
  setModules: (modules) => set({ modules }),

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
