import React from 'react';

// Repère d'une échéance : la matière d'abord (mono gras, Paper, capitales), puis le type
// (Fog). Plus visible qu'un Tag Steel, pour trouver d'un coup d'œil la branche d'un test
// ou d'un devoir. Sans matière, on affiche seulement le type.
export default function Matiere({ matiere, type, className = '' }) {
  if (!matiere && !type) return null;
  return (
    <span className={`font-ax-mono text-ax-caption uppercase min-w-0 break-words ${className}`}>
      {matiere && <span className="font-bold text-ax-paper">{matiere}</span>}
      {matiere && type && <span className="text-ax-steel"> · </span>}
      {type && <span className="text-ax-fog">{type}</span>}
    </span>
  );
}
