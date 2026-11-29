/** @type {import('tailwindcss').Config} */
// Thème : toutes les valeurs viennent de src/styles/tokens.css (variables CSS).
// Les variables changent avec le thème clair / sombre ; aucune classe dark: n'est nécessaire.

const v = (name) => `var(--${name})`;
const rgb = (nom) => `rgb(var(--rgb-${nom}) / <alpha-value>)`;

const AX_COLORS = ['void', 'carbon', 'graphite', 'iron', 'slate', 'pewter', 'steel', 'ash', 'fog',
  'chalk', 'paper', 'ok', 'alerte'];
const AX_TEXT = ['caption', 'small', 'body', 'input', 'button', 'heading-sm', 'heading', 'heading-lg', 'display'];
const AX_SPACE = ['0', 'half', '1', '2', '3', '4', '5', '6', '8', '10', '12'];

// Anciennes échelles (slate, emerald, red…) écrites en dur dans certaines vues : chaque
// échelle pointe vers les niveaux de gris par rôle (chiffre bas = texte, chiffre haut = surface),
// ce qui reste juste en thème clair comme en sombre.
const GRIS = {
  50: rgb('paper'), 100: rgb('paper'), 200: rgb('chalk'), 300: rgb('chalk'), 400: rgb('fog'),
  500: rgb('ash'), 600: rgb('steel'), 700: rgb('slate'), 800: rgb('iron'), 900: rgb('graphite'), 950: rgb('carbon'),
};
const ANCIENNES_ECHELLES = ['slate', 'gray', 'zinc', 'neutral', 'emerald', 'green', 'amber', 'yellow', 'orange',
  'indigo', 'violet', 'purple', 'blue', 'sky', 'cyan', 'teal', 'red', 'rose', 'pink'];

const theme = {
  colors: {
    ax: {
      ...Object.fromEntries(AX_COLORS.map((c) => [c, rgb(c)])),
      ember: v('color-ember'),
      'ember-press': v('color-ember-press'),
      'ember-soft': v('color-ember-soft'),
      'ember-texte': v('color-ember-texte'),
      'sur-ember': v('color-sur-ember'),
      'alerte-soft': v('color-alerte-soft'),
      'alerte-texte': v('color-alerte-texte'),
    },
    ...Object.fromEntries(ANCIENNES_ECHELLES.map((e) => [e, GRIS])),
    surface: { 900: rgb('void'), 800: rgb('carbon'), 700: rgb('graphite'), 600: rgb('iron') },
    // Accent historique des vues : aplat d'accent, texte blanc
    accent: { DEFAULT: rgb('ember'), hover: v('color-ember-press'), light: v('color-ember-texte') },
    white: v('color-sur-ember'),
    black: rgb('paper'),
  },
  fontFamily: {
    sans: v('font-sans'),
    serif: v('font-sans'),
    mono: v('font-sans'),
    'ax-mono': v('font-sans'),
    'ax-fine': v('font-sans'),
    code: v('font-mono'),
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
    'ax-nav-side': v('nav-side-width'),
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
  borderRadius: {
    none: '0', sm: v('radius-xs'), DEFAULT: v('radius-sm'), md: v('radius-sm'), lg: v('radius-md'),
    xl: v('radius-md'), '2xl': v('radius-lg'), '3xl': v('radius-lg'), full: v('radius-pill'),
    'ax-xs': v('radius-xs'), 'ax-sm': v('radius-sm'), 'ax-md': v('radius-md'), 'ax-lg': v('radius-lg'),
    'ax-pill': v('radius-pill'),
  },
  boxShadow: {
    none: 'none', sm: v('shadow-hairline'), DEFAULT: v('shadow-hairline'), md: v('shadow-hairline'),
    lg: v('shadow-pop'), xl: v('shadow-pop'), '2xl': v('shadow-pop'), inner: 'none',
    'ax-hairline': v('shadow-hairline'), 'ax-pop': v('shadow-pop'),
  },
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontSize: theme.fontSize,
      spacing: theme.spacing,
      maxWidth: theme.maxWidth,
      borderWidth: theme.borderWidth,
      transitionDuration: { 'ax-fast': v('duration-fast') },
    },
    // Remplacés entièrement : aucune autre couleur, police, ombre ou arrondi
    colors: { transparent: 'transparent', current: 'currentColor', inherit: 'inherit', ...theme.colors },
    fontFamily: theme.fontFamily,
    borderRadius: theme.borderRadius,
    boxShadow: theme.boxShadow,
  },
  plugins: [],
};
