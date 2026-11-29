import React from 'react';
import { X } from 'lucide-react';
import { IconeAlerte, IconeOk } from '../ui';

// Message bref : icône verte (succès) ou orange (erreur).
export default function Toast({ toast, onClose }) {
  const isError = toast.type === 'error';
  return (
    <div role="status" className="flex items-center gap-ax-1 pl-ax-2 bg-ax-carbon border border-ax-iron rounded-ax-md shadow-ax-pop text-ax-body text-ax-paper">
      {isError ? <IconeAlerte className="mr-0" /> : <IconeOk className="mr-0" />}
      <span className="py-ax-1 flex-1">{toast.message}</span>
      <button type="button" onClick={onClose} aria-label="Fermer le message"
        className="min-w-ax-touch min-h-ax-touch flex items-center justify-center text-ax-steel hover:text-ax-paper">
        <X aria-hidden="true" size={18} />
      </button>
    </div>
  );
}
