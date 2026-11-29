import React from 'react';

// Bouton Axiom. « primaire » = fond Ember : UNE seule action primaire par écran.
// Pas d'ombre portée ni de déplacement au survol : seule la couleur change.
const BASE = 'inline-flex items-center justify-center gap-ax-1 rounded-ax-sm font-ax-mono '
  + 'transition-colors duration-ax-fast min-h-ax-touch disabled:cursor-not-allowed';

const VARIANTES = {
  primaire: 'bg-ax-ember text-ax-paper font-bold shadow-ax-hairline hover:bg-ax-ember-press '
    + 'disabled:bg-transparent disabled:text-ax-steel disabled:border disabled:border-ax-iron disabled:shadow-none',
  fantome: 'bg-transparent text-ax-paper border border-ax-slate hover:border-ax-fog '
    + 'disabled:text-ax-steel disabled:border-ax-iron',
};

const TAILLES = {
  normal: 'text-ax-button px-ax-btn-x py-ax-btn-y',
  compact: 'text-ax-body px-ax-2 py-ax-half',
};

export default function Button({
  variante = 'fantome', taille = 'normal', fleche = true, as: Element = 'button',
  className = '', children, ...props
}) {
  const extra = Element === 'button' && !props.type ? { type: 'button' } : {};
  return (
    <Element className={`${BASE} ${VARIANTES[variante]} ${TAILLES[taille]} ${className}`} {...extra} {...props}>
      <span>{children}</span>
      {fleche && <span aria-hidden="true">→</span>}
    </Element>
  );
}
