import React, { useEffect } from 'react';

// Fenêtre modale Axiom : panneau Carbon, filets Iron, fermeture « × ».
// Mobile : panneau collé en bas de l'écran. Desktop : centré.
export default function Modal({ open, onClose, title, children, size = 'md' }) {
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    if (open) document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sizes = { sm: 'md:max-w-sm', md: 'md:max-w-lg', lg: 'md:max-w-2xl', xl: 'md:max-w-4xl' };

  return (
    <div className="ax-root fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-ax-2 bg-transparent min-h-0">
      <div className="absolute inset-0 bg-ax-void/80" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="modal-titre"
        className={`relative bg-ax-carbon border border-ax-iron w-full ${sizes[size]} flex flex-col max-h-[92dvh] rounded-ax-sm ax-safe-bottom`}>
        <div className="flex items-center justify-between gap-ax-2 pl-ax-2 border-b border-ax-iron flex-shrink-0">
          <h2 id="modal-titre" className="text-ax-heading-sm py-ax-1">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="min-w-ax-touch min-h-ax-touch text-ax-heading text-ax-alerte hover:text-ax-paper transition-colors duration-ax-fast">
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-ax-2">
          {children}
        </div>
      </div>
    </div>
  );
}
