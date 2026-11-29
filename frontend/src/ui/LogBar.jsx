import React from 'react';

// Log-bar : rangée de barres fines, remplies d'accent, coins arrondis.
// Une valeur nulle laisse un filet (la colonne existe, mais vide).
// barres : [{ libelle?, valeur, detail? }] — `titre` sert de nom accessible.
export default function LogBar({ titre, barres, max, unite = '', afficherLibelles = true, className = '' }) {
  const plafond = Math.max(max ?? 0, ...barres.map((b) => b.valeur), 1);
  const resume = barres.map((b) => `${b.detail || b.libelle || ''} ${b.valeur}${unite ? ` ${unite}` : ''}`.trim()).join(', ');
  return (
    <figure className={`flex flex-col gap-ax-1 ${className}`}>
      {titre && <figcaption className="text-ax-caption font-medium text-ax-steel">{titre}</figcaption>}
      <div role="img" aria-label={`${titre ? `${titre} : ` : ''}${resume}`} className={`flex items-end ${afficherLibelles && barres.some((b) => b.libelle) ? 'gap-ax-1' : 'gap-ax-logbar-gap'}`}>
        {barres.map((b, i) => (
          <div key={i} className="flex flex-col items-center gap-ax-half" title={`${b.detail || b.libelle || ''} ${b.valeur}`.trim()}>
            <div className="h-ax-logbar flex items-end">
              <div
                className={b.valeur > 0 ? 'bg-ax-ember rounded-t-sm' : 'bg-ax-iron'}
                style={{
                  width: 'var(--logbar-width)',
                  height: b.valeur > 0 ? `calc(var(--logbar-height) * ${b.valeur / plafond})` : 'var(--hairline)',
                }}
              />
            </div>
            {afficherLibelles && b.libelle && (
              <span aria-hidden="true" className="text-ax-caption text-ax-steel leading-none">{b.libelle}</span>
            )}
          </div>
        ))}
      </div>
    </figure>
  );
}
