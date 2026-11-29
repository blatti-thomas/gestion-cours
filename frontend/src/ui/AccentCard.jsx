import React from 'react';

// Carte : surface blanche (ou sombre), bordure fine, coins de 12 px.
// prioritaire : bordure d'alerte (mail urgent, échéance < 48 h, rendu en retard).
export default function AccentCard({
  tag, titre, prioritaire = false, pied, as: Element = 'article', className = '', children, ...props
}) {
  return (
    <Element
      className={`bg-ax-carbon rounded-ax-md border shadow-ax-hairline ${prioritaire ? 'border-ax-alerte/60' : 'border-ax-iron'} `
        + `p-ax-card-compact md:p-ax-card flex flex-col gap-ax-1 ${className}`}
      {...props}
    >
      {tag && <div>{tag}</div>}
      {titre && <h3 className="text-ax-heading-sm text-ax-paper">{titre}</h3>}
      {children && <div className="text-ax-body text-ax-fog">{children}</div>}
      {pied && <div className="pt-ax-1">{pied}</div>}
    </Element>
  );
}

// Encart encastré, à placer dans une carte
export function Encart({ className = '', children }) {
  return <div className={`bg-ax-graphite rounded-ax-sm p-ax-2 text-ax-body text-ax-fog ${className}`}>{children}</div>;
}
