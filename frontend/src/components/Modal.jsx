import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

// Fenêtre modale (Radix Dialog : focus piégé, Échap, défilement de la page bloqué).
// Téléphone : panneau collé en bas de l'écran. Ordinateur : centré.
export default function Modal({ open, onClose, title, children, size = 'md' }) {
  const sizes = { sm: 'md:max-w-sm', md: 'md:max-w-lg', lg: 'md:max-w-2xl', xl: 'md:max-w-4xl' };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(0_0_0/0.45)]" />
        <Dialog.Content aria-describedby={undefined}
          className={`ax-root !min-h-0 fixed z-50 inset-x-0 bottom-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2
            w-full ${sizes[size]} flex flex-col max-h-[92dvh] bg-ax-carbon border border-ax-iron shadow-ax-pop
            rounded-t-ax-lg md:rounded-ax-lg ax-safe-bottom focus:outline-none`}>
          <div className="flex items-center justify-between gap-ax-2 pl-ax-3 pr-ax-1 pt-ax-1 flex-shrink-0">
            <Dialog.Title className="text-ax-heading-sm font-semibold py-ax-1">{title}</Dialog.Title>
            <Dialog.Close aria-label="Fermer"
              className="min-w-ax-touch min-h-ax-touch flex items-center justify-center rounded-ax-sm text-ax-fog hover:bg-ax-graphite hover:text-ax-paper transition-colors duration-ax-fast">
              <X aria-hidden="true" size={20} />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-ax-3 pb-ax-3 pt-ax-1">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
