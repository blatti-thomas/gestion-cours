import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

// Gabarit d'une page : titre, une seule action principale, actions secondaires dans « ⋯ ».
//   action : { libelle, icone, onClick, disabled }  bouton principal
//            (ordinateur : à droite du titre ; téléphone : bouton flottant au-dessus de la barre d'onglets)
//   menu   : [{ libelle, icone, onClick, destructif, separateur, href, download, externe, disabled }]
//   outils : éléments affichés sous le titre (filtres, onglets)
export default function Page({ titre, sousTitre, action, menu = [], outils, children, className, large = false }) {
  const Icone = action?.icone;
  return (
    <div className={cn('mx-auto w-full px-4 md:px-8 pt-4 md:pt-8', large ? 'max-w-6xl' : 'max-w-4xl',
      action ? 'pb-28 md:pb-10' : 'pb-8 md:pb-10', className)}>
      <header className="flex items-start gap-3 mb-5">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight first-letter:uppercase">{titre}</h1>
          {sousTitre && <p className="text-sm text-muted-foreground mt-1">{sousTitre}</p>}
        </div>
        {menu.length > 0 && <MenuSecondaire items={menu} />}
        {action && (
          <Button onClick={action.onClick} disabled={action.disabled} className="hidden md:inline-flex">
            {Icone && <Icone />}{action.libelle}
          </Button>
        )}
      </header>
      {outils && <div className="mb-5">{outils}</div>}
      {children}
      {action && (
        <Button onClick={action.onClick} disabled={action.disabled} size="lg"
          className="md:hidden fixed z-30 right-4 h-12 rounded-full px-5 shadow-lg
            bottom-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px)+16px)]">
          {Icone && <Icone />}{action.libelle}
        </Button>
      )}
    </div>
  );
}

export function MenuSecondaire({ items, libelle = "Plus d'actions", discret = false }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={discret ? 'ghost' : 'outline'} size="icon" aria-label={libelle}
          className={discret ? 'size-9 shrink-0 text-muted-foreground' : 'size-10 shrink-0'}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {items.filter(Boolean).map((it, i) => {
          if (it.separateur) return <DropdownMenuSeparator key={`s${i}`} />;
          const I = it.icone;
          const contenu = <>{I && <I />}{it.libelle}</>;
          return it.href ? (
            <DropdownMenuItem key={it.libelle} asChild variant={it.destructif ? 'destructive' : 'default'}>
              <a href={it.href} download={it.download}
                {...(it.externe ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{contenu}</a>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={it.libelle} onSelect={it.onClick} disabled={it.disabled}
              variant={it.destructif ? 'destructive' : 'default'}>
              {contenu}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Section d'une page : titre, lien optionnel à droite, contenu.
export function Section({ titre, lien, children, className }) {
  return (
    <section className={cn('flex flex-col gap-3 min-w-0', className)}>
      {(titre || lien) && (
        <div className="flex items-center justify-between gap-2">
          {titre && <h2 className="text-base font-semibold">{titre}</h2>}
          {lien}
        </div>
      )}
      {children}
    </section>
  );
}

// État vide : message centré dans une carte en pointillés
export function Vide({ icone: I, titre, children }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 rounded-xl border border-dashed p-8 text-muted-foreground">
      {I && <I className="size-8 opacity-60" aria-hidden="true" />}
      {titre && <p className="font-medium text-foreground">{titre}</p>}
      {children && <p className="text-sm">{children}</p>}
    </div>
  );
}
