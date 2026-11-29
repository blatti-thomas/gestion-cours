import React from 'react';
import { LogOut } from 'lucide-react';
import useStore from '../store/useStore';
import { MODULES, ONGLETS_COURS, ONGLETS_MAILS, VUE_PAR_MODULE, moduleDe } from '../routes';
import { NavLaterale, NavBas, Onglets } from '../ui';
import { seDeconnecter } from '../utils/api';

// Shell de l'application : menu latéral (ordinateur), barre d'onglets du bas (téléphone),
// sous-navigation des modules Cours et Mails. Le contenu de chaque vue est rendu en enfant.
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
  // prend la place laissée par les navigations et les onglets
  const pleineHauteur = activeView === 'calendar';

  return (
    <div className={`ax-root ax-pad-bottom-nav flex ${pleineHauteur ? 'ax-ecran' : ''}`}>
      <NavLaterale accueil="aujourdhui" items={items} actif={module} onChoisir={choisirModule}
        pied={(
          <button type="button" onClick={deconnexion}
            className="flex items-center gap-ax-1 px-ax-1 min-h-10 rounded-ax-sm text-ax-small text-ax-fog hover:bg-ax-graphite hover:text-ax-paper transition-colors duration-ax-fast">
            <LogOut aria-hidden="true" size={16} strokeWidth={1.8} />
            Se déconnecter
          </button>
        )} />

      <div className={`flex-1 min-w-0 flex flex-col ${pleineHauteur ? 'min-h-0' : ''}`}>
        <div className="ax-safe-top" />
        {(module === 'cours' || module === 'mails') && (
          <div className="max-w-ax-layout w-full mx-auto">
            <Onglets libelle={`Sections du module ${module === 'cours' ? 'Cours' : 'Mails'}`}
              items={module === 'cours' ? ONGLETS_COURS : ONGLETS_MAILS} actif={activeView} onChoisir={setActiveView} />
          </div>
        )}

        <main className={pleineHauteur ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1'}>
          {children}
        </main>
      </div>

      <NavBas items={items} actif={module} onChoisir={choisirModule} />
    </div>
  );
}
