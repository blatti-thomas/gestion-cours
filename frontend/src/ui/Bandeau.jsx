import React from 'react';

import { X } from 'lucide-react';

// Bandeau d'annonce : pleine largeur, fond d'accent léger, fermeture à droite.
export default function Bandeau({ children, onFermer }) {
  return (
    <div role="status" className="w-full bg-ax-ember-soft text-ax-small text-ax-paper">
      <div className="max-w-ax-layout mx-auto px-ax-2 flex items-center gap-ax-2 min-h-ax-touch">
        <p className="flex-1">{children}</p>
        {onFermer && (
          <button type="button" onClick={onFermer} aria-label="Fermer le bandeau"
            className="min-w-ax-touch min-h-ax-touch flex items-center justify-center rounded-ax-sm text-ax-fog hover:text-ax-paper transition-colors duration-ax-fast">
            <X aria-hidden="true" size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

// Panneau : carte à séparateurs
export function Panneau({ entete, children, className = '' }) {
  return (
    <section className={`bg-ax-carbon border border-ax-iron rounded-ax-md shadow-ax-hairline overflow-hidden ${className}`}>
      {entete}
      <div className="divide-y divide-ax-iron">{children}</div>
    </section>
  );
}
