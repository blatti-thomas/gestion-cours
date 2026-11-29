import React from 'react';
import { BookOpen, GraduationCap, LogOut, Mail, Settings, Sun, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

// items : [{ id, libelle, compteur?, href? }]. L'icône vient de l'id du module.
const ICONES = { aujourdhui: Sun, cours: BookOpen, mails: Mail, reglages: Settings };

function lienProps(it, onChoisir) {
  return {
    href: it.href || `#${it.id}`,
    onClick: (e) => { if (onChoisir) { e.preventDefault(); onChoisir(it.id); } },
  };
}

export function Logo({ className }) {
  return (
    <span className={cn('inline-flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground', className)}>
      <GraduationCap aria-hidden="true" className="size-[18px]" />
    </span>
  );
}

// Menu latéral (ordinateur, ≥ 768 px)
export function NavLaterale({ items, actif, onChoisir, onDeconnexion }) {
  const accueil = items[0];
  return (
    <aside className="hidden md:flex flex-col shrink-0 w-nav-side sticky top-0 h-dvh border-r bg-card px-3 py-5">
      <a {...lienProps(accueil, onChoisir)} className="flex items-center gap-2.5 px-2 mb-6">
        <Logo />
        <span className="font-semibold tracking-tight">Gestion de cours</span>
      </a>
      <nav aria-label="Navigation principale" className="flex-1">
        <ul className="flex flex-col gap-1">
          {items.map((it) => {
            const courant = it.id === actif;
            const Icone = ICONES[it.id] || Circle;
            return (
              <li key={it.id}>
                <a {...lienProps(it, onChoisir)} aria-current={courant ? 'page' : undefined}
                  className={cn('flex items-center gap-3 h-9 px-2.5 rounded-md text-sm font-medium transition-colors',
                    courant ? 'bg-primary-soft text-primary-soft-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}>
                  <Icone aria-hidden="true" className="size-4" />
                  <span className="flex-1">{it.libelle}</span>
                  {it.compteur ? (
                    <span className="min-w-5 px-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold text-center tabular-nums">{it.compteur}</span>
                  ) : null}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      <button type="button" onClick={onDeconnexion}
        className="flex items-center gap-3 h-9 px-2.5 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors">
        <LogOut aria-hidden="true" className="size-4" />
        Se déconnecter
      </button>
    </aside>
  );
}

// Barre d'onglets du bas (téléphone, usage principal en PWA), zone sûre de l'iPhone incluse
export function NavBas({ items, actif, onChoisir }) {
  return (
    <nav aria-label="Navigation principale"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-card/95 backdrop-blur pb-safe">
      <ul className="grid h-nav-bottom px-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const courant = it.id === actif;
          const Icone = ICONES[it.id] || Circle;
          return (
            <li key={it.id}>
              <a {...lienProps(it, onChoisir)} aria-current={courant ? 'page' : undefined}
                className={cn('relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                  courant ? 'text-primary' : 'text-muted-foreground')}>
                <Icone aria-hidden="true" className="size-[22px]" strokeWidth={courant ? 2.2 : 1.8} />
                <span>{it.libelle}</span>
                {it.compteur ? (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold leading-4 text-center">
                    {it.compteur}
                  </span>
                ) : null}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Sous-navigation d'un module (Cours, Mails) : onglets soulignés, défilement horizontal sur téléphone
export function SousNav({ items, actif, onChoisir, libelle = 'Sections' }) {
  return (
    <nav aria-label={libelle} className="border-b bg-background/95 backdrop-blur sticky top-0 z-20">
      <ul className="mx-auto max-w-6xl flex gap-1 overflow-x-auto px-2 md:px-6 [scrollbar-width:none]">
        {items.map((it) => {
          const courant = it.id === actif;
          return (
            <li key={it.id} className="shrink-0">
              <button type="button" aria-current={courant ? 'page' : undefined} onClick={() => onChoisir?.(it.id)}
                className={cn('relative h-11 px-3 text-sm font-medium whitespace-nowrap transition-colors',
                  courant ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {it.libelle}
                {courant && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
