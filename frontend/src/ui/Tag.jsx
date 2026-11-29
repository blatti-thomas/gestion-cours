import React from 'react';

// Tag : pastille grise discrète. majuscules conservé pour compatibilité (ignoré).
// eslint-disable-next-line no-unused-vars
export default function Tag({ majuscules, className = '', children, ...props }) {
  return (
    <span
      className={`inline-flex items-center px-ax-1 py-px rounded-ax-pill bg-ax-graphite text-ax-caption font-medium text-ax-fog ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
