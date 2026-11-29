import React from 'react';
import useStore from '../store/useStore';
import { MODULES, ONGLETS_COURS, ONGLETS_MAILS, VUE_PAR_MODULE, moduleDe } from '../routes';
import { NavHaut, NavBas, Onglets } from '../ui';
import { seDeconnecter } from '../utils/api';

// Shell Axiom de l'application unifiée : nav du haut (desktop), nav du bas (mobile),
// sous-navigation du module Cours. Le contenu de chaque vue est rendu en enfant.
export default function Shell({ children, compteurMails }) {
  const { activeView, setActiveView, setAuth } = useStore();
  const module = moduleDe(activeView);
  const items = MODULES.map((m) => ({
    ...m,
    href: m.id === 'aujourdhui' ? '/' : `/${m.id === 'reglages' ? 'reglages' : m.id}`,
    compteur: m.id === 'mails' && compteurMails ? compteurMails : undefined,
  }));
  const choisirModule = (id) => setActiveView(VUE_PAR_MODULE[id]);

  const deconnexion = async () => {
    try { await seDeconnecter(); } finally { setAuth('deconnecte'); }
  };

  // Le calendrier gère son propre défilement : l'écran a une hauteur fixe et le calendrier
  // prend la place laissée par les navigations et les onglets (quelle que soit leur hauteur)
  const pleineHauteur = activeView === 'calendar';

  return (
    <div className={`ax-root ax-pad-bottom-nav flex flex-col ${pleineHauteur ? 'ax-ecran' : ''}`}>
      <div className="ax-safe-top bg-ax-void" />
      <NavHaut accueil="aujourdhui" items={items} actif={module} onChoisir={choisirModule}
        droite={(
          <button type="button" onClick={deconnexion}
            className="text-ax-caption text-ax-fog hover:text-ax-paper transition-colors duration-ax-fast min-h-ax-touch">
            Se déconnecter
          </button>
        )} />

      {(module === 'cours' || module === 'mails') && (
        <div className="max-w-ax-layout w-full mx-auto">
          <Onglets libelle={`Sections du module ${module === 'cours' ? 'Cours' : 'Mails'}`}
            items={module === 'cours' ? ONGLETS_COURS : ONGLETS_MAILS} actif={activeView} onChoisir={setActiveView} />
        </div>
      )}

      <main className={pleineHauteur ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1'}>
        {children}
      </main>

      <NavBas items={items} actif={module} onChoisir={choisirModule} />
    </div>
  );
}
