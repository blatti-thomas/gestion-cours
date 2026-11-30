import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { getSuggestions, operationSuggestion } from '../../utils/api';
import Page, { Section, Vide } from '../app/Page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ListeEtiquettes, Messages, erreurDe, heure, useMessages } from './commun';

// Suggestions de règles proposées chaque nuit à partir du tri de Qwen (parité avec « /suggestions »).
export default function Suggestions() {
  const [liste, setListe] = useState(null);
  const [etiquettes, setEtiquettes] = useState({});
  const msg = useMessages();

  const charger = useCallback(() => {
    getSuggestions().then((r) => setListe(r.data.suggestions)).catch((err) => msg.erreur(erreurDe(err)));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const operer = async (s, op) => {
    try {
      const r = await operationSuggestion(s.id, op, op === 'accepter' && s.etiquette ? (etiquettes[s.id] ?? s.etiquette) : undefined);
      msg.ok(r.data.message);
      charger();
    } catch (err) {
      msg.erreur(erreurDe(err));
    }
  };

  const enAttente = (liste || []).filter((s) => s.statut === 'proposee');
  const traitees = (liste || []).filter((s) => s.statut !== 'proposee');
  const regle = (s) => <>{s.condition} <ArrowRight aria-label="alors" className="inline size-3.5 align-[-2px] text-muted-foreground" /> {s.actions}</>;

  return (
    <Page titre="Suggestions" sousTitre="Règles proposées d'après le tri de l'IA des 30 derniers jours.">
      <Messages messages={msg.messages} onFermer={msg.fermer} />
      {!liste && <div className="flex flex-col gap-3">{[0, 1].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>}

      {liste && (
        <div className="flex flex-col gap-8">
          <Section titre={<>À valider <Badge variant="secondary" className="ml-1 tabular-nums">{enAttente.length}</Badge></>}>
            {enAttente.length === 0 && <Vide icone={Lightbulb} titre="Rien à valider">Les nouvelles suggestions arrivent après le tri de nuit.</Vide>}
            <ul className="flex flex-col gap-3">
              {enAttente.map((s) => (
                <li key={s.id} className="rounded-xl border bg-card p-4 shadow-xs flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="font-medium break-words">{regle(s)}</p>
                    <p className="text-xs text-muted-foreground">{s.raison} · {heure(s.cree_le)}</p>
                  </div>
                  {s.etiquette && (
                    <div className="flex flex-col gap-2 sm:max-w-xs">
                      <Label htmlFor={`etiq-${s.id}`}>Étiquette Gmail</Label>
                      <Input id={`etiq-${s.id}`} list="liste-etiquettes" value={etiquettes[s.id] ?? s.etiquette}
                        onChange={(e) => setEtiquettes((x) => ({ ...x, [s.id]: e.target.value }))} />
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
                    <Button variant="outline" onClick={() => operer(s, 'refuser')}>Refuser</Button>
                    <Button onClick={() => operer(s, 'accepter')}>Créer la règle</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          {traitees.length > 0 && (
            <Section titre={<>Déjà traitées <Badge variant="secondary" className="ml-1 tabular-nums">{traitees.length}</Badge></>}>
              <ul className="rounded-xl border bg-card divide-y overflow-hidden">
                {traitees.map((s) => (
                  <li key={s.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                    <span className="flex-1 min-w-0 break-words text-muted-foreground">{regle(s)}</span>
                    <Badge variant={s.statut === 'acceptee' ? 'default' : 'secondary'}>{s.statut === 'acceptee' ? 'Acceptée' : 'Refusée'}</Badge>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
      <ListeEtiquettes />
    </Page>
  );
}
