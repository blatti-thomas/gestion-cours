import React from 'react';

// Message bref : [✓] succès (vert), [!] erreur (rouge).
export default function Toast({ toast, onClose }) {
  const isError = toast.type === 'error';
  return (
    <div role="status" className="font-ax-mono flex items-center gap-ax-1 pl-ax-2 bg-ax-carbon border border-ax-slate rounded-ax-sm text-ax-body text-ax-paper">
      <span aria-hidden="true" className={isError ? 'font-bold text-ax-alerte' : 'text-ax-ok'}>{isError ? '[!]' : '[✓]'}</span>
      <span className="py-ax-1">{toast.message}</span>
      <button type="button" onClick={onClose} aria-label="Fermer le message"
        className="min-w-ax-touch min-h-ax-touch text-ax-heading-sm text-ax-alerte hover:text-ax-paper">×</button>
    </div>
  );
}
