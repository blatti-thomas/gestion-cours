import React from 'react';

// Bouton. « primaire » = aplat d'accent : une seule action primaire par écran.
const BASE = 'inline-flex items-center justify-center gap-ax-1 rounded-ax-sm font-medium '
  + 'transition-colors duration-ax-fast min-h-ax-touch disabled:opacity-50 disabled:cursor-not-allowed';

const VARIANTES = {
  primaire: 'bg-ax-ember text-ax-sur-ember font-semibold shadow-ax-hairline hover:bg-ax-ember-press',
  fantome: 'bg-ax-carbon text-ax-paper border border-ax-slate shadow-ax-hairline hover:bg-ax-graphite',
  discret: 'bg-transparent text-ax-chalk hover:bg-ax-graphite',
};

const TAILLES = {
  normal: 'text-ax-button px-ax-btn-x py-ax-btn-y',
  compact: 'text-ax-small px-ax-2 py-ax-half',
};

// fleche : conservé pour compatibilité, ignoré (plus de « → » décoratif).
// eslint-disable-next-line no-unused-vars
export default function Button({
  variante = 'fantome', taille = 'normal', fleche, icone: Icone, as: Element = 'button',
  className = '', children, ...props
}) {
  const extra = Element === 'button' && !props.type ? { type: 'button' } : {};
  return (
    <Element className={`${BASE} ${VARIANTES[variante] || VARIANTES.fantome} ${TAILLES[taille]} ${className}`} {...extra} {...props}>
      {Icone && <Icone aria-hidden="true" size={18} strokeWidth={1.9} />}
      <span>{children}</span>
    </Element>
  );
}
