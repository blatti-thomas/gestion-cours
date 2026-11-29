import React, { useEffect, useState } from 'react';
import { getJournal } from '../../utils/api';
import Page, { Section } from '../app/Page';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Messages, Resultat, Tableau, erreurDe, heure, useMessages } from './commun';

// Journal : tris de nuit et actions faites dans Gmail (parité avec « /journal »). Lecture seule.
export default function Journal() {
  const [d, setD] = useState(null);
  const msg = useMessages();
  useEffect(() => { getJournal().then((r) => setD(r.data)).catch((err) => msg.erreur(erreurDe(err))); }, []);

  return (
    <Page titre="Journal" sousTitre="Les tris de nuit et toutes les actions faites dans Gmail." large>
      <Messages messages={msg.messages} onFermer={msg.fermer} />
      {!d && !msg.messages.length && <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>}
      {d && (
        <div className="flex flex-col gap-8">
          <Section titre="Tris de nuit">
            <Tableau legende="Tris de nuit" lignes={d.executions} vide="Aucun tri pour l'instant." colonnes={[
              { cle: 'debut', titre: 'Début', type: 'heure', rendu: (e) => heure(e.debut), principal: true },
              { cle: 'fin', titre: 'Fin', type: 'heure', rendu: (e) => heure(e.fin) },
              { cle: 'nb_mails', titre: 'Nouveaux mails', type: 'nombre' },
              { cle: 'nb_regles', titre: 'Actions de règles', type: 'nombre' },
              { cle: 'res', titre: 'Résultat', rendu: (e) => (e.erreur
                ? <Resultat ok={false}>Échec : {e.erreur}</Resultat>
                : e.fin ? <Resultat ok>Terminé</Resultat> : <span className="text-muted-foreground">En cours</span>) },
            ]} />
          </Section>

          <Section titre={<>Actions dans Gmail <Badge variant="secondary" className="ml-1 tabular-nums">{d.lignes.length}</Badge></>}>
            <Tableau legende="Actions dans Gmail" lignes={d.lignes} vide="Rien pour l'instant." colonnes={[
              { cle: 'quand', titre: 'Quand', type: 'heure', rendu: (l) => heure(l.quand) },
              { cle: 'origine', titre: 'Origine', rendu: (l) => <span className="text-muted-foreground">{l.origine === 'regle' && l.regle ? `Règle « ${l.regle} »` : l.origine === 'manuel' ? 'Manuel' : l.origine}</span> },
              { cle: 'compte', titre: 'Compte', rendu: (l) => l.compte_email || l.compte },
              { cle: 'objet', titre: 'Mail', principal: true },
              { cle: 'action', titre: 'Action' },
              { cle: 'ok', titre: 'Résultat', rendu: (l) => (l.ok ? <Resultat ok>OK</Resultat> : <span title={l.detail}><Resultat ok={false}>{l.detail || 'Erreur'}</Resultat></span>) },
            ]} />
          </Section>
        </div>
      )}
    </Page>
  );
}
