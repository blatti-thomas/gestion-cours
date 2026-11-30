// Correspondance chemin d'URL <-> vue, sans bibliothèque de routage.
// Les identifiants de vue historiques (calendar, tasks, grades…) sont conservés :
// les composants existants et les notifications push les utilisent déjà.

export const MODULES = [
  { id: 'aujourdhui', libelle: "Aujourd'hui" },
  { id: 'cours',      libelle: 'Cours' },
  { id: 'mails',      libelle: 'Mails' },
  { id: 'reglages',   libelle: 'Réglages' },
];

export const VUES = {
  aujourdhui: { chemin: '/',                   module: 'aujourdhui' },
  calendar:   { chemin: '/cours/calendrier',   module: 'cours', libelle: 'Calendrier' },
  tasks:      { chemin: '/cours/devoirs',      module: 'cours', libelle: 'Devoirs' },
  notes:      { chemin: '/cours/pense-betes',  module: 'cours', libelle: 'Pense-bêtes' },
  grades:     { chemin: '/cours/notes-gaps',   module: 'cours', libelle: 'Notes GAPS' },
  gapsbot:    { chemin: '/cours/bot-gaps',     module: 'cours', libelle: 'Bot GAPS' },
  mails:             { chemin: '/mails',             module: 'mails', libelle: 'Boîte triée' },
  'mails-discuter':  { chemin: '/mails/discuter',    module: 'mails', libelle: 'Discuter' },
  'mails-regles':    { chemin: '/mails/regles',      module: 'mails', libelle: 'Règles' },
  'mails-suggestions': { chemin: '/mails/suggestions', module: 'mails', libelle: 'Suggestions' },
  'mails-journal':   { chemin: '/mails/journal',     module: 'mails', libelle: 'Journal' },
  settings:   { chemin: '/reglages',           module: 'reglages' },
};

// Anciens noms et anciens chemins (liens des notifications, signets)
const ALIAS = {
  dashboard: 'aujourdhui',
  '/dashboard': 'aujourdhui', '/calendar': 'calendar', '/tasks': 'tasks', '/notes': 'notes',
  '/grades': 'grades', '/gapsbot': 'gapsbot', '/settings': 'settings', '/cours': 'calendar',
};

export function normaliserVue(vue) {
  const v = ALIAS[vue] || vue;
  return VUES[v] ? v : 'aujourdhui';
}

export function vueDepuisUrl(loc = window.location) {
  const vueParam = new URLSearchParams(loc.search).get('view');
  if (vueParam) return normaliserVue(vueParam);
  const chemin = loc.pathname.replace(/\/+$/, '') || '/';
  const trouvee = Object.entries(VUES).find(([, d]) => d.chemin === chemin);
  if (trouvee) return trouvee[0];
  if (chemin.startsWith('/mails')) return 'mails';
  return normaliserVue(ALIAS[chemin] || 'aujourdhui');
}

export function moduleDe(vue) {
  return VUES[normaliserVue(vue)].module;
}

// Vue affichée quand on choisit un module dans la navigation
export const VUE_PAR_MODULE = { aujourdhui: 'aujourdhui', cours: 'calendar', mails: 'mails', reglages: 'settings' };

// Module optionnel dont dépend une vue (null : toujours disponible)
const MODULE_OPTIONNEL = { grades: 'gaps', gapsbot: 'gaps' };

// Vue disponible ? Tant que les modules ne sont pas connus, tout reste visible.
export function vueActive(vue, modules) {
  if (!modules) return true;
  if (moduleDe(vue) === 'mails') return modules.mails;
  const opt = MODULE_OPTIONNEL[vue];
  return !opt || Boolean(modules[opt]);
}

export const ONGLETS_COURS = ['calendar', 'tasks', 'notes', 'grades', 'gapsbot']
  .map((id) => ({ id, libelle: VUES[id].libelle }));

export const ONGLETS_MAILS = ['mails', 'mails-discuter', 'mails-regles', 'mails-suggestions', 'mails-journal']
  .map((id) => ({ id, libelle: VUES[id].libelle }));
