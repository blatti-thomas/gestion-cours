import React, { useCallback, useEffect, useState } from 'react';
import { getSuggestions, operationSuggestion } from '../../utils/api';
import { AccentCard, Button, Tag } from '../../ui';
import { EnTete, ListeEtiquettes, Messages, erreurDe, heure, useMessages } from './commun';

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

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <EnTete titre="Suggestions" sousTitre="Règles proposées d'après le tri de Qwen des 30 derniers jours." />
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      <section className="flex flex-col gap-ax-1" aria-labelledby="sugg-attente">
        <h2 id="sugg-attente" className="text-ax-heading-sm">À valider <span className="text-ax-caption text-ax-steel">{enAttente.length}</span></h2>
        {liste && enAttente.length === 0 && <p className="text-ax-body text-ax-steel">Rien à valider pour l'instant.</p>}
        <ul className="flex flex-col gap-ax-1">
          {enAttente.map((s) => (
            <li key={s.id}>
              <AccentCard as="div" className="md:p-ax-card-compact">
                <div className="flex flex-col md:flex-row md:items-end gap-ax-2">
                  <div className="flex-1 flex flex-col gap-ax-half">
                    <p className="text-ax-body text-ax-paper">{s.condition} <span className="text-ax-steel">→</span> {s.actions}</p>
                    <p className="text-ax-caption text-ax-steel">{s.raison} · {heure(s.cree_le)}</p>
                  </div>
                  {s.etiquette && (
                    <div className="flex flex-col gap-ax-half md:w-56">
                      <label htmlFor={`etiq-${s.id}`} className="text-ax-caption uppercase text-ax-fog">Étiquette</label>
                      <input id={`etiq-${s.id}`} list="liste-etiquettes" value={etiquettes[s.id] ?? s.etiquette}
                        onChange={(e) => setEtiquettes((x) => ({ ...x, [s.id]: e.target.value }))}
                        title="Tu peux changer le nom avant d'accepter"
                        className="bg-ax-carbon border border-ax-slate rounded-ax-sm px-ax-1 min-h-ax-touch text-ax-input text-ax-paper focus:border-ax-chalk focus:outline-none" />
                    </div>
                  )}
                  <div className="flex gap-ax-1">
                    <Button taille="compact" onClick={() => operer(s, 'accepter')}>Créer la règle</Button>
                    <Button taille="compact" fleche={false} onClick={() => operer(s, 'refuser')}>Refuser</Button>
                  </div>
                </div>
              </AccentCard>
            </li>
          ))}
        </ul>
      </section>

      {traitees.length > 0 && (
        <section className="flex flex-col gap-ax-1" aria-labelledby="sugg-traitees">
          <h2 id="sugg-traitees" className="text-ax-heading-sm">Déjà traitées <span className="text-ax-caption text-ax-steel">{traitees.length}</span></h2>
          <ul className="flex flex-col divide-y divide-ax-iron border border-ax-iron rounded-ax-sm">
            {traitees.map((s) => (
              <li key={s.id} className="flex flex-wrap items-baseline gap-ax-2 px-ax-2 py-ax-1 text-ax-caption">
                <span className="flex-1 text-ax-fog">{s.condition} <span className="text-ax-steel">→</span> {s.actions}</span>
                <Tag>{s.statut === 'acceptee' ? 'Acceptée' : 'Refusée'}</Tag>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ListeEtiquettes />
    </div>
  );
}
