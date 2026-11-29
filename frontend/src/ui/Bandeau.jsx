import React from 'react';

// Bandeau d'annonce : pleine largeur, Carbon, mono 12 px Paper, fermeture « × » à droite.
export default function Bandeau({ children, onFermer }) {
  return (
    <div role="status" className="w-full bg-ax-carbon text-ax-caption text-ax-paper">
      <div className="max-w-ax-layout mx-auto px-ax-2 flex items-center gap-ax-2 min-h-ax-touch">
        <p className="flex-1">{children}</p>
        {onFermer && (
          <button type="button" onClick={onFermer} aria-label="Fermer le bandeau"
            className="min-w-ax-touch min-h-ax-touch text-ax-alerte hover:text-ax-paper transition-colors duration-ax-fast">
            ×
          </button>
        )}
      </div>
    </div>
  );
}

// Panneau produit : cadre Carbon, séparateurs Iron
export function Panneau({ entete, children, className = '' }) {
  return (
    <section className={`bg-ax-carbon border border-ax-iron rounded-ax-sm ${className}`}>
      {entete}
      <div className="divide-y divide-ax-iron">{children}</div>
    </section>
  );
}
