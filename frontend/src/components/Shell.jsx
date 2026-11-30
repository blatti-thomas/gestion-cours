import React from 'react';
import useStore from '../store/useStore';
import { MODULES, ONGLETS_COURS, ONGLETS_MAILS, VUE_PAR_MODULE, moduleDe, vueActive } from '../routes';
import { NavLaterale, NavBas, SousNav } from './app/Navigation';
import { seDeconnecter } from '../utils/api';

// Shell : menu latéral (ordinateur), barre d'onglets du bas (téléphone),
// sous-navigation des modules Cours et Mails. La vue active est rendue en enfant.
export default function Shell({ children, compteurMails }) {
  const { activeView, setActiveView, setAuth, modules } = useStore();
  const module = moduleDe(activeView);
  const items = MODULES.filter((m) => vueActive(VUE_PAR_MODULE[m.id], modules)).map((m) => ({
    ...m,
    href: m.id === 'aujourdhui' ? '/' : `/${m.id}`,
    compteur: m.id === 'mails' && compteurMails ? compteurMails : undefined,
  }));
  const choisirModule = (id) => setActiveView(VUE_PAR_MODULE[id]);
  const deconnexion = async () => {
    try { await seDeconnecter(); } finally { setAuth('deconnecte'); }
  };

  // Le calendrier gère son propre défilement : écran de hauteur fixe
  const pleineHauteur = activeView === 'calendar';

  return (
    <div className={`flex bg-background ${pleineHauteur ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
      <NavLaterale items={items} actif={module} onChoisir={choisirModule} onDeconnexion={deconnexion} />
      <div className={`flex-1 min-w-0 flex flex-col pt-safe ${pleineHauteur ? 'min-h-0 pb-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px))] md:pb-0' : ''}`}>
        {(module === 'cours' || module === 'mails') && (
          <SousNav libelle={`Sections du module ${module === 'cours' ? 'Cours' : 'Mails'}`}
            items={(module === 'cours' ? ONGLETS_COURS : ONGLETS_MAILS).filter((o) => vueActive(o.id, modules))} actif={activeView} onChoisir={setActiveView} />
        )}
        <main className={pleineHauteur ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1 pb-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px))] md:pb-0'}>
          {children}
        </main>
      </div>
      <NavBas items={items} actif={module} onChoisir={choisirModule} />
    </div>
  );
}
