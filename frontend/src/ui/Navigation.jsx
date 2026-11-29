import React from 'react';
import Logo from './Logo';

// items : [{ id, libelle, compteur? }] — aucune icône, libellés texte seulement.

// Nav du haut (desktop, ≥ 768 px) : 56 px, fond Void, filet Iron.
// accueil : id de l'item vers lequel mène le logo.
export function NavHaut({ accueil, items, actif, onChoisir, droite }) {
  const itemAccueil = items.find((it) => it.id === accueil);
  return (
    <header className="hidden md:block sticky top-0 z-40 bg-ax-void border-b border-ax-iron">
      <nav aria-label="Navigation principale" className="max-w-ax-layout mx-auto h-ax-nav-top px-ax-2 flex items-center gap-ax-4">
        {itemAccueil && (
          <a
            href={itemAccueil.href || `#${itemAccueil.id}`}
            aria-label="Retour à l'accueil"
            onClick={(e) => { if (onChoisir) { e.preventDefault(); onChoisir(itemAccueil.id); } }}
            className="min-h-ax-touch flex items-center shrink-0 transition-opacity duration-ax-fast hover:opacity-70"
          >
            <Logo />
          </a>
        )}
        <ul className="flex items-center gap-ax-3 flex-1">
          {items.map((it) => {
            const courant = it.id === actif;
            return (
              <li key={it.id}>
                <a
                  href={it.href || `#${it.id}`}
                  aria-current={courant ? 'page' : undefined}
                  onClick={(e) => { if (onChoisir) { e.preventDefault(); onChoisir(it.id); } }}
                  className={`text-ax-body transition-colors duration-ax-fast underline-offset-4
                    ${courant ? 'text-ax-paper font-bold underline' : 'text-ax-fog hover:text-ax-paper'}`}
                >
                  {it.libelle}{it.compteur ? <span className="text-ax-steel"> {it.compteur}</span> : null}
                </a>
              </li>
            );
          })}
        </ul>
        {droite}
      </nav>
    </header>
  );
}

// Nav du bas (mobile) : fixe, 56 px + zone sûre de l'iPhone. Usage principal (PWA).
// Marges latérales : les libellés des bords restent loin des coins arrondis de l'écran.
export function NavBas({ items, actif, onChoisir }) {
  return (
    <nav aria-label="Navigation principale" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-ax-void border-t border-ax-iron ax-safe-bottom">
      <ul className="flex h-ax-nav-bottom px-ax-nav-inset gap-ax-1">
        {items.map((it) => {
          const courant = it.id === actif;
          return (
            <li key={it.id} className="flex-1">
              <a
                href={it.href || `#${it.id}`}
                aria-current={courant ? 'page' : undefined}
                onClick={(e) => { if (onChoisir) { e.preventDefault(); onChoisir(it.id); } }}
                className={`h-full min-h-ax-touch flex items-center justify-center gap-ax-half border-t-ax-bar text-ax-caption transition-colors duration-ax-fast
                  ${courant ? 'border-t-ax-paper text-ax-paper font-bold' : 'border-t-transparent text-ax-fog'}`}
              >
                <span>{it.libelle}</span>
                {it.compteur ? <span className="text-ax-steel font-normal">{it.compteur}</span> : null}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Barre d'onglets de panneau : mono 12 px Fog, onglet actif souligné Paper.
// Téléphone : grille de 3 colonnes, tous les onglets visibles sans défilement de côté.
// Desktop (≥ 768 px) : une seule ligne.
export function Onglets({ items, actif, onChoisir, libelle = 'Sections' }) {
  return (
    <nav aria-label={libelle} className="border-b border-ax-iron px-ax-gutter md:px-ax-2 py-ax-1 md:py-0">
      <ul className="grid grid-cols-3 gap-ax-half md:flex md:gap-ax-3">
        {items.map((it) => {
          const courant = it.id === actif;
          return (
            <li key={it.id} className="min-w-0">
              <button
                type="button"
                aria-current={courant ? 'true' : undefined}
                onClick={() => onChoisir?.(it.id)}
                className={`w-full md:w-auto min-h-ax-touch px-ax-half md:px-0 truncate text-ax-caption uppercase transition-colors duration-ax-fast
                  rounded-ax-sm md:rounded-none border md:border-0 md:border-b
                  ${courant
                    ? 'border-ax-paper text-ax-paper font-bold bg-ax-graphite md:bg-transparent md:font-normal'
                    : 'border-ax-iron text-ax-fog hover:text-ax-paper md:border-transparent'}`}
              >
                {it.libelle}{it.compteur != null ? <span className="text-ax-steel"> {it.compteur}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Lien fléché : mono 14 px Paper souligné + →
export function LienFleche({ href = '#', children, ...props }) {
  return (
    <a href={href} className="text-ax-body text-ax-paper underline underline-offset-4 hover:text-ax-fog transition-colors duration-ax-fast" {...props}>
      {children} <span aria-hidden="true">→</span>
    </a>
  );
}
