import React from 'react';

// Carte Axiom : fond Graphite, barre gauche de 2 px.
// La barre est Ember UNIQUEMENT si l'élément est prioritaire (mail urgent,
// échéance < 48 h, rendu en retard) ; sinon elle reste en Iron.
export default function AccentCard({
  tag, titre, prioritaire = false, pied, as: Element = 'article', className = '', children, ...props
}) {
  return (
    <Element
      className={`bg-ax-graphite rounded-ax-sm border-l-ax-bar ${prioritaire ? 'border-l-ax-ember' : 'border-l-ax-iron'} `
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

// Sous-carte de citation (Carbon), à placer dans une carte
export function Encart({ className = '', children }) {
  return <div className={`bg-ax-carbon rounded-ax-sm p-ax-2 text-ax-body text-ax-fog ${className}`}>{children}</div>;
}
