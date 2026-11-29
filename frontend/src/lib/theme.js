// Thème clair / sombre : 'systeme' (défaut), 'light' ou 'dark'.
// Le choix est gardé sur l'appareil (localStorage.theme) ; index.html l'applique avant le
// premier rendu pour éviter un flash, ce module le garde à jour ensuite.

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function lireTheme() {
  try { return localStorage.getItem('theme') || 'systeme'; } catch { return 'systeme'; }
}

export function appliquerTheme(choix = lireTheme()) {
  const sombre = choix === 'dark' || (choix === 'systeme' && media?.matches);
  document.documentElement.classList.toggle('dark', Boolean(sombre));
}

export function choisirTheme(choix) {
  try {
    if (choix === 'systeme') localStorage.removeItem('theme'); else localStorage.setItem('theme', choix);
  } catch { /* stockage indisponible : choix limité à la session */ }
  appliquerTheme(choix);
}

// Suivre le réglage du système quand aucun choix manuel n'est fait
media?.addEventListener?.('change', () => { if (lireTheme() === 'systeme') appliquerTheme('systeme'); });
