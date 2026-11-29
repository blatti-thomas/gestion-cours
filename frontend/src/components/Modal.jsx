import React from 'react';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle,
} from '@/components/ui/drawer';
import { useEstBureau } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';

// Fenêtre de formulaire : centrée sur ordinateur (Dialog), tiroir qui monte du bas
// sur téléphone (Drawer). Même API qu'avant : open, onClose, title, description, size.
const LARGEURS = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

export default function Modal({ open, onClose, title, description, children, size = 'md' }) {
  const bureau = useEstBureau();
  const changer = (o) => { if (!o) onClose(); };

  if (bureau) {
    return (
      <Dialog open={open} onOpenChange={changer}>
        <DialogContent className={cn('max-h-[90dvh] overflow-y-auto', LARGEURS[size])}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={changer} repositionInputs={false}>
      <DrawerContent className="max-h-[92dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>{title}</DrawerTitle>
          {description ? <DrawerDescription>{description}</DrawerDescription> : <DrawerDescription className="sr-only">{title}</DrawerDescription>}
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
