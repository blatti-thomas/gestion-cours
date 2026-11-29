import React, { useEffect, useState } from 'react';
import { getJournal } from '../../utils/api';
import { Etat, MonoTable } from '../../ui';
import { EnTete, Messages, erreurDe, heure, useMessages } from './commun';

// Journal : tris de nuit et actions faites dans Gmail (parité avec « /journal »).
export default function Journal() {
  const [d, setD] = useState(null);
  const msg = useMessages();
  useEffect(() => { getJournal().then((r) => setD(r.data)).catch((err) => msg.erreur(erreurDe(err))); }, []);

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <EnTete titre="Journal" sousTitre="Les tris de nuit et toutes les actions faites dans Gmail." />
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      <section className="flex flex-col gap-ax-1" aria-labelledby="j-nuit">
        <h2 id="j-nuit" className="text-ax-heading-sm">Tris de nuit</h2>
        {d && (
          <MonoTable legende="Tris de nuit" lignes={d.executions} vide="Aucun tri pour l'instant." colonnes={[
            { cle: 'debut', titre: 'Début', type: 'heure', rendu: (e) => heure(e.debut) },
            { cle: 'fin', titre: 'Fin', type: 'heure', rendu: (e) => heure(e.fin) },
            { cle: 'nb_mails', titre: 'Nouveaux mails', type: 'nombre' },
            { cle: 'nb_regles', titre: 'Actions de règles', type: 'nombre' },
            { cle: 'res', titre: 'Résultat', rendu: (e) => (e.erreur
              ? <span><Etat etat="urgent" libelle="Échec" /> Échec : {e.erreur}</span>
              : e.fin ? <span><Etat etat="fait" /> Terminé</span> : <span className="text-ax-fog">En cours</span>) },
          ]} />
        )}
      </section>

      <section className="flex flex-col gap-ax-1" aria-labelledby="j-gmail">
        <h2 id="j-gmail" className="text-ax-heading-sm">Actions dans Gmail <span className="text-ax-caption text-ax-steel">{d?.lignes.length ?? ''}</span></h2>
        {d && (
          <MonoTable legende="Actions dans Gmail" lignes={d.lignes} vide="Rien pour l'instant." colonnes={[
            { cle: 'quand', titre: 'Quand', type: 'heure', rendu: (l) => heure(l.quand) },
            { cle: 'origine', titre: 'Origine', rendu: (l) => <span className="text-ax-fog">{l.origine === 'regle' && l.regle ? `Règle « ${l.regle} »` : l.origine === 'manuel' ? 'Manuel' : l.origine}</span> },
            { cle: 'compte', titre: 'Compte', rendu: (l) => l.compte_email || l.compte },
            { cle: 'objet', titre: 'Mail' },
            { cle: 'action', titre: 'Action' },
            { cle: 'ok', titre: 'Résultat', rendu: (l) => (l.ok ? <Etat etat="fait" libelle="OK" /> : <span title={l.detail}><Etat etat="urgent" libelle="Erreur" /> {l.detail}</span>) },
          ]} />
        )}
      </section>
    </div>
  );
}
