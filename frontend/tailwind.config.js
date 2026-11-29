/** @type {import('tailwindcss').Config} */
// Thème Axiom : toutes les valeurs viennent de src/styles/tokens.css (variables CSS).
// Aucune couleur, taille ou police en dur ici.

const v = (name) => `var(--${name})`;
const rgb = (nom) => `rgb(var(--rgb-${nom}) / <alpha-value>)`;

const AX_COLORS = ['void', 'carbon', 'graphite', 'iron', 'slate', 'pewter', 'steel', 'ash', 'fog',
  'chalk', 'paper', 'ok', 'alerte'];
const AX_TEXT = ['caption', 'small', 'body', 'input', 'button', 'heading-sm', 'heading', 'heading-lg', 'display'];
const AX_SPACE = ['0', 'half', '1', '2', '3', '4', '5', '6', '8', '10', '12'];

// ─── Ancienne palette des vues (slate, emerald, red…) reliée aux gris Axiom ───
// Les composants historiques écrivent ces noms en dur : plutôt que de réécrire chaque
// classe, chaque échelle pointe vers les gris Axiom (clair = texte, foncé = surfaces).
// Il n'y a plus aucune couleur : le sens porté autrefois par le rouge ou le vert est
// rendu par des symboles mono ([!], [✓], [~]) dans les composants.
const GRIS = {
  50: rgb('paper'), 100: rgb('paper'), 200: rgb('chalk'), 300: rgb('chalk'), 400: rgb('fog'),
  500: rgb('ash'), 600: rgb('steel'), 700: rgb('slate'), 800: rgb('iron'), 900: rgb('graphite'), 950: rgb('carbon'),
};
const ANCIENNES_ECHELLES = ['slate', 'gray', 'zinc', 'neutral', 'emerald', 'green', 'amber', 'yellow', 'orange',
  'indigo', 'violet', 'purple', 'blue', 'sky', 'cyan', 'teal', 'red', 'rose', 'pink'];

const axiom = {
  colors: {
    ax: {
      ...Object.fromEntries(AX_COLORS.map((c) => [c, rgb(c)])),
      ember: v('color-ember'),
      'ember-press': v('color-ember-press'),
    },
    ...Object.fromEntries(ANCIENNES_ECHELLES.map((e) => [e, GRIS])),
    surface: { 900: rgb('void'), 800: rgb('carbon'), 700: rgb('graphite'), 600: rgb('iron') },
    // Accent historique = inversion (aplat Paper, texte Void) : boutons secondaires des vues
    accent: { DEFAULT: rgb('paper'), hover: rgb('chalk'), light: rgb('fog') },
    white: rgb('paper'),
    black: rgb('void'),
  },
  fontFamily: {
    sans: v('font-mono'),
    serif: v('font-mono'),
    mono: v('font-mono'),
    'ax-mono': v('font-mono'),
    'ax-fine': v('font-fine'),
  },
  fontSize: Object.fromEntries(AX_TEXT.map((t) => [`ax-${t}`, [v(`text-${t}`), { lineHeight: v(`leading-${t}`) }]])),
  spacing: {
    ...Object.fromEntries(AX_SPACE.map((s) => [`ax-${s}`, v(`space-${s}`)])),
    'ax-gutter': v('gutter'),
    'ax-section': v('section-gap'),
    'ax-card': v('card-padding'),
    'ax-card-compact': v('card-padding-compact'),
    'ax-gap': v('element-gap'),
    'ax-nav-top': v('nav-top-height'),
    'ax-nav-bottom': v('nav-bottom-height'),
    'ax-nav-inset': v('nav-bottom-inset'),
    'ax-btn-y': v('button-padding-y'),
    'ax-btn-x': v('button-padding-x'),
    'ax-touch': v('touch-target'),
    'ax-logbar': v('logbar-height'),
    'ax-logbar-gap': v('logbar-gap'),
  },
  maxWidth: { 'ax-layout': v('layout-max') },
  borderWidth: { DEFAULT: v('hairline'), 'ax-hairline': v('hairline'), 'ax-bar': v('accent-bar') },
  // Angles de 2 px partout ; rounded-full reste réservé aux petites pastilles (< 32 px)
  borderRadius: {
    none: '0', sm: v('radius-sm'), DEFAULT: v('radius-sm'), md: v('radius-sm'), lg: v('radius-sm'),
    xl: v('radius-sm'), '2xl': v('radius-sm'), '3xl': v('radius-sm'), full: v('radius-pill'),
    'ax-sm': v('radius-sm'), 'ax-pill': v('radius-pill'),
  },
  // Une seule ombre : le filet de 1 px des boutons
  boxShadow: {
    none: 'none', sm: 'none', DEFAULT: 'none', md: 'none', lg: 'none', xl: 'none', '2xl': 'none', inner: 'none',
    'ax-hairline': v('shadow-hairline'),
  },
  transitionDuration: { 'ax-fast': v('duration-fast') },
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontSize: axiom.fontSize,
      spacing: axiom.spacing,
      maxWidth: axiom.maxWidth,
      borderWidth: axiom.borderWidth,
      transitionDuration: axiom.transitionDuration,
    },
    // Remplacés entièrement (pas d'extension) : aucune autre couleur, police, ombre ou arrondi
    colors: { transparent: 'transparent', current: 'currentColor', inherit: 'inherit', ...axiom.colors },
    fontFamily: axiom.fontFamily,
    borderRadius: axiom.borderRadius,
    boxShadow: axiom.boxShadow,
  },
  plugins: [],
};
