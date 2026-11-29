import React from 'react';

// Logo de l'application : invite « > » en Paper et curseur « _ » en Ember.
// Même géométrie que public/icons/icon.svg, sans le fond ni les marges de l'icône.
export default function Logo({ className = 'h-ax-3 w-auto' }) {
  return (
    <svg viewBox="112 130 276 252" aria-hidden="true" className={className}>
      <polyline points="148,166 256,256 148,346" fill="none" stroke="var(--color-paper)" strokeWidth="46"
        strokeLinecap="square" strokeLinejoin="miter" />
      <rect x="282" y="314" width="102" height="40" fill="var(--color-ember)" />
    </svg>
  );
}
