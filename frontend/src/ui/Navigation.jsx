import React from 'react';
import { Sun, BookOpen, Mail, Settings, Circle } from 'lucide-react';
import Logo from './Logo';

// items : [{ id, libelle, compteur?, href? }]. L'icône vient de l'id du module.
const ICONES = { aujourdhui: Sun, cours: BookOpen, mails: Mail, reglages: Settings };

function lienProps(it, onChoisir) {
  return {
    href: it.href || `#${it.id}`,
    onClick: (e) => { if (onChoisir) { e.preventDefault(); onChoisir(it.id); } },
  };
}

function Compteur({ valeur, actif }) {
  if (!valeur) return null;
  return (
    <span className={`ml-auto min-w-5 px-1.5 rounded-ax-pill text-ax-caption font-semibold text-center tabular-nums
      ${actif ? 'bg-ax-ember text-ax-sur-ember' : 'bg-ax-graphite text-ax-chalk'}`}>
      {valeur}
    </span>
  );
}

// Menu latéral (≥ 768 px) : logo, modules, pied (déconnexion).
export function NavLaterale({ accueil, items, actif, onChoisir, pied }) {
  const itemAccueil = items.find((it) => it.id === accueil);
  return (
    <aside className="hidden md:flex flex-col shrink-0 w-ax-nav-side sticky top-0 h-dvh bg-ax-carbon border-r border-ax-iron px-ax-1 py-ax-3">
      {itemAccueil && (
        <a {...lienProps(itemAccueil, onChoisir)} aria-label="Retour à l'accueil"
          className="flex items-center gap-ax-1 px-ax-1 mb-ax-3 min-h-ax-touch rounded-ax-sm">
          <Logo />
          <span className="text-ax-body font-semibold tracking-tight">Gestion de cours</span>
        </a>
      )}
      <nav aria-label="Navigation principale" className="flex-1">
        <ul className="flex flex-col gap-0.5">
          {items.map((it) => {
            const courant = it.id === actif;
            const Icone = ICONES[it.id] || Circle;
            return (
              <li key={it.id}>
                <a {...lienProps(it, onChoisir)} aria-current={courant ? 'page' : undefined}
                  className={`flex items-center gap-ax-1 px-ax-1 min-h-10 rounded-ax-sm text-ax-body transition-colors duration-ax-fast
                    ${courant ? 'bg-ax-ember-soft text-ax-ember-texte font-semibold' : 'text-ax-chalk hover:bg-ax-graphite'}`}>
                  <Icone aria-hidden="true" size={18} strokeWidth={1.8} />
                  <span>{it.libelle}</span>
                  <Compteur valeur={it.compteur} actif={courant} />
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      {pied}
    </aside>
  );
}

// Barre d'onglets du bas (mobile, usage principal en PWA) : icône + libellé, zone sûre de l'iPhone.
export function NavBas({ items, actif, onChoisir }) {
  return (
    <nav aria-label="Navigation principale"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-ax-carbon/95 backdrop-blur border-t border-ax-iron ax-safe-bottom">
      <ul className="grid h-ax-nav-bottom px-ax-nav-inset" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const courant = it.id === actif;
          const Icone = ICONES[it.id] || Circle;
          return (
            <li key={it.id}>
              <a {...lienProps(it, onChoisir)} aria-current={courant ? 'page' : undefined}
                className={`relative h-full min-h-ax-touch flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-ax-fast
                  ${courant ? 'text-ax-ember-texte font-semibold' : 'text-ax-steel font-medium'}`}>
                <Icone aria-hidden="true" size={22} strokeWidth={courant ? 2.1 : 1.8} />
                <span>{it.libelle}</span>
                {it.compteur ? (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 px-1 rounded-ax-pill bg-ax-ember text-ax-sur-ember text-[10px] font-semibold leading-4 text-center">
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

// Sous-navigation d'un module : pastilles, défilement horizontal sur téléphone.
export function Onglets({ items, actif, onChoisir, libelle = 'Sections' }) {
  return (
    <nav aria-label={libelle} className="px-ax-gutter md:px-ax-4 pt-ax-2">
      <ul className="flex gap-ax-1 overflow-x-auto pb-ax-1 -mx-ax-half px-ax-half [scrollbar-width:none]">
        {items.map((it) => {
          const courant = it.id === actif;
          return (
            <li key={it.id} className="shrink-0">
              <button type="button" aria-current={courant ? 'true' : undefined} onClick={() => onChoisir?.(it.id)}
                className={`min-h-10 px-ax-2 rounded-ax-pill text-ax-small whitespace-nowrap border transition-colors duration-ax-fast
                  ${courant
                    ? 'bg-ax-paper text-ax-void border-ax-paper font-semibold'
                    : 'bg-ax-carbon text-ax-chalk border-ax-iron hover:bg-ax-graphite font-medium'}`}>
                {it.libelle}{it.compteur != null ? <span className="opacity-70 tabular-nums"> {it.compteur}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Lien d'action en couleur d'accent
export function LienFleche({ href = '#', children, ...props }) {
  return (
    <a href={href} className="text-ax-small font-medium text-ax-ember-texte hover:underline underline-offset-4" {...props}>
      {children}
    </a>
  );
}
