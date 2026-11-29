import React from 'react';

// Tag Axiom : ni fond ni bordure, mono 12 px Steel, en capitales.
// Pour une adresse mail, passer majuscules={false} (une adresse se lit telle quelle).
export default function Tag({ majuscules = true, className = '', children, ...props }) {
  return (
    <span
      className={`font-ax-mono text-ax-caption text-ax-steel ${majuscules ? 'uppercase' : ''} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
