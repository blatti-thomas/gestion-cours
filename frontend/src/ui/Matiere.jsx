import React from 'react';

// Repère d'une échéance : la matière (texte appuyé) puis le type (texte secondaire).
export default function Matiere({ matiere, type, className = '' }) {
  if (!matiere && !type) return null;
  return (
    <span className={`text-ax-small min-w-0 break-words ${className}`}>
      {matiere && <span className="font-semibold text-ax-chalk">{matiere}</span>}
      {matiere && type && <span className="text-ax-steel"> · </span>}
      {type && <span className="text-ax-steel">{type}</span>}
    </span>
  );
}
