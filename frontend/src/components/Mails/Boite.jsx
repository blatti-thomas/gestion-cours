import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../store/useStore';
import { actionsMails, actualiserEtatGmail, getBoite } from '../../utils/api';
import { Button, Etat, Liste, Tag } from '../../ui';
import Visionneuse from './Visionneuse';
import Ranger from './Ranger';
import Importer from './Importer';
import { BoutonTexte, EnTete, Messages, erreurDe, heure, useMessages } from './commun';

// Boîte triée : parité avec la page « / » de l'outil de tri (filtres, compteurs par catégorie,
// actions groupées dans Gmail, reclassement, lien vers une règle, état Gmail).

// 0 = toute la période : utile pour les anciens mails importés de la boîte Gmail
// Libellés courts : les cinq tiennent sur un téléphone ; le nom complet est lu par les lecteurs d'écran
const PERIODES = [[1, '24 h', '24 heures'], [3, '3 j', '3 jours'], [7, '7 j', '7 jours'], [30, '30 j', '30 jours'], [0, 'Tout', 'Toute la période']];

function Ligne({ m, choisi, onChoisir, onOuvrir, onRegle }) {
  return (
    <li className={`flex gap-ax-2 bg-ax-graphite rounded-ax-sm border-l-ax-bar p-ax-2
        ${m.categorie === 'Urgent' && !m.archive ? 'border-l-ax-ember' : 'border-l-ax-iron'}`}>
      <input type="checkbox" checked={choisi} onChange={() => onChoisir(m.id)}
        aria-label={`Sélectionner : ${m.objet}`} className="accent-ax-paper w-ax-2 h-ax-2 mt-ax-half shrink-0" />
      <div className={`flex-1 min-w-0 flex flex-col gap-ax-half ${m.archive ? 'text-ax-steel' : ''}`}>
        <div className="flex flex-wrap items-baseline gap-x-ax-2 gap-y-0">
          {!m.lu && !m.archive && <Etat etat="nonlu" />}
          <span className="text-ax-caption text-ax-fog truncate max-w-full" title={m.adresse}>{m.expediteur}</span>
          <span className="text-ax-caption text-ax-steel ml-auto whitespace-nowrap">{heure(m.recu_le)}</span>
        </div>
        <button type="button" onClick={() => onOuvrir(m.id)}
          className={`text-left text-ax-body break-words hover:underline underline-offset-4 ${!m.lu && !m.archive ? 'font-bold text-ax-paper' : ''}`}>
          {m.objet}
        </button>
        {(m.resume || m.echeance) && (
          <p className="text-ax-caption text-ax-fog">
            {m.resume}{m.echeance && <> · Échéance <span className="text-ax-paper">{m.echeance}</span></>}
          </p>
        )}
        {m.alerte && <p className="text-ax-caption text-ax-paper"><span aria-hidden="true" className="text-ax-alerte">[!] </span>À vérifier : {m.alerte}</p>}
        <div className="flex flex-wrap items-center gap-x-ax-2 gap-y-0">
          <Tag majuscules={false}>{m.compte_email}</Tag>
          {m.origine === 'regle' && <Tag>Règle</Tag>}
          {m.origine === 'manuel' && <Tag>Reclassé</Tag>}
          {m.origine === 'import' && <Tag>Importé</Tag>}
          {m.archive ? <Tag>Archivé</Tag> : null}
          {m.etiquettes.map((e) => <Tag key={e} majuscules={false}>{e}</Tag>)}
          <span className="flex-1" />
          <a href={m.lien_gmail} target="_blank" rel="noopener noreferrer"
            className="min-h-ax-touch inline-flex items-center text-ax-caption uppercase text-ax-fog underline underline-offset-4 hover:text-ax-paper">
            Gmail <span aria-hidden="true">&nbsp;→</span>
          </a>
          <BoutonTexte onClick={() => onRegle(m.domaine)}>Règle pour {m.domaine}</BoutonTexte>
        </div>
      </div>
    </li>
  );
}

export default function Boite() {
  const { setActiveView, setRegleProposee } = useStore();
  const [filtres, setFiltres] = useState({ jours: 30, compte: '', categorie: '', boite: '1' });
  const [donnees, setDonnees] = useState(null);
  const [choisis, setChoisis] = useState(new Set());
  const [occupe, setOccupe] = useState('');
  const [ouvert, setOuvert] = useState(null);
  const [import_, setImport] = useState(false);
  const msg = useMessages();

  const charger = useCallback(() => {
    getBoite(filtres)
      .then((r) => { setDonnees(r.data); setChoisis((c) => new Set([...c].filter((id) => r.data.mails.some((m) => m.id === id)))); })
      .catch((err) => msg.erreur(erreurDe(err)));
  }, [filtres]);

  useEffect(() => { charger(); }, [charger]);

  const groupes = useMemo(() => {
    if (!donnees) return [];
    return donnees.categories
      .map((cat) => ({ cat, mails: donnees.mails.filter((m) => m.categorie === cat) }))
      .filter((g) => g.mails.length);
  }, [donnees]);

  const basculer = (id) => setChoisis((c) => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const basculerGroupe = (mails) => setChoisis((c) => {
    const n = new Set(c);
    const tous = mails.every((m) => n.has(m.id));
    mails.forEach((m) => (tous ? n.delete(m.id) : n.add(m.id)));
    return n;
  });

  const agir = async (action) => {
    if (!choisis.size || occupe) return;
    setOccupe(action);
    try {
      const r = await actionsMails([...choisis], action);
      msg.ok(r.data.message);
      r.data.erreurs.forEach(msg.erreur);
      setChoisis(new Set());
      charger();
    } catch (err) {
      msg.erreur(erreurDe(err));
    } finally {
      setOccupe('');
    }
  };

  const apresRanger = (message, erreurs) => {
    msg.ok(message);
    erreurs.forEach(msg.erreur);
    if (message) setChoisis(new Set());
    charger();
  };

  // Après un import : afficher toute la période, sinon les anciens mails resteraient invisibles
  const apresImport = (message, erreurs, nombre) => {
    msg.ok(message);
    erreurs.forEach(msg.erreur);
    if (nombre) setFiltres((f) => ({ ...f, jours: 0 }));
    else charger();
  };

  const actualiser = async () => {
    setOccupe('etat');
    try {
      const r = await actualiserEtatGmail();
      msg.ok(r.data.message);
      r.data.erreurs.forEach(msg.erreur);
      charger();
    } catch (err) {
      msg.erreur(erreurDe(err));
    } finally {
      setOccupe('');
    }
  };

  const regle = (domaine) => {
    setRegleProposee({ champ: 'domaine', operateur: 'est', valeur: domaine });
    setActiveView('mails-regles');
  };

  const d = donnees;
  const sousTitre = d && [
    `${d.total} mail${d.total !== 1 ? 's' : ''}`,
    d.derniere_execution && `dernier tri le ${heure(d.derniere_execution.debut)}${d.derniere_execution.erreur ? ` · échec : ${d.derniere_execution.erreur}` : ''}`,
    d.etat_gmail && `état Gmail à ${heure(d.etat_gmail)}`,
  ].filter(Boolean).join(' · ');

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <EnTete titre="Boîte triée" sousTitre={sousTitre}
        droite={<>
          <Button onClick={actualiser} disabled={!!occupe}>{occupe === 'etat' ? 'Lecture de Gmail…' : 'Actualiser depuis Gmail'}</Button>
          <Button onClick={() => setImport((v) => !v)} aria-expanded={import_}>Importer les anciens mails</Button>
        </>} />
      <Messages messages={msg.messages} onFermer={msg.fermer} />
      {import_ && <Importer onFermer={() => setImport(false)} onFait={apresImport} />}

      {/* Filtres */}
      <div className="flex flex-col md:flex-row md:items-end gap-ax-2">
        <div role="group" aria-label="Période" className="grid grid-cols-5 md:flex border border-ax-slate rounded-ax-sm md:w-max">
          {PERIODES.map(([j, lib, complet]) => (
            <button key={j} type="button" aria-pressed={filtres.jours === j} aria-label={complet} title={complet} onClick={() => setFiltres((f) => ({ ...f, jours: j }))}
              className={`min-h-ax-touch px-ax-2 text-ax-caption uppercase whitespace-nowrap transition-colors duration-ax-fast
                ${filtres.jours === j ? 'bg-ax-paper text-ax-void font-bold' : 'text-ax-fog hover:text-ax-paper'}`}>
              {lib}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-ax-2 flex-1 md:max-w-xl">
          <Liste libelle="Compte" value={filtres.compte} onChange={(e) => setFiltres((f) => ({ ...f, compte: e.target.value }))}>
            <option value="">Tous</option>
            {d?.comptes.map((c) => <option key={c} value={c}>{c}</option>)}
          </Liste>
          <Liste libelle="Afficher" value={filtres.boite} onChange={(e) => setFiltres((f) => ({ ...f, boite: e.target.value }))}>
            <option value="1">Dans la boîte</option>
            <option value="0">Avec archivés</option>
          </Liste>
        </div>
      </div>

      {/* Compteurs par catégorie (filtre au clic) */}
      {d && (
        <ul className="grid grid-cols-3 md:grid-cols-5 gap-ax-1 md:gap-ax-2" aria-label="Catégories">
          {d.categories.map((cat) => {
            const actif = filtres.categorie === cat;
            return (
              <li key={cat}>
                <button type="button" aria-pressed={actif}
                  onClick={() => setFiltres((f) => ({ ...f, categorie: actif ? '' : cat }))}
                  className={`w-full min-w-0 text-left bg-ax-carbon border rounded-ax-sm p-ax-1 md:p-ax-2 flex flex-col gap-ax-half transition-colors duration-ax-fast
                    ${actif ? 'border-ax-paper' : 'border-ax-iron hover:border-ax-slate'}`}>
                  <span className="text-ax-heading md:text-ax-heading-lg font-bold">{d.par_categorie[cat]}</span>
                  <span className="text-ax-caption uppercase text-ax-steel truncate">{cat === 'Urgent' && <span aria-hidden="true" className="text-ax-alerte font-bold">[!] </span>}{cat}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Barre d'actions sur la sélection */}
      {choisis.size > 0 && (
        <div className="sticky top-0 md:top-ax-nav-top z-30 bg-ax-void border-y border-ax-iron py-ax-1 flex flex-wrap items-center gap-ax-1">
          {/* Téléphone : compteur et Annuler sur une ligne, puis les deux actions côte à côte */}
          <span className="text-ax-body font-bold mr-ax-1 order-1">{choisis.size} sélectionné(s)</span>
          <div className="grid grid-cols-2 md:flex gap-ax-1 w-full md:w-auto order-3 md:order-2">
            <Button taille="compact" onClick={() => agir('archiver')} disabled={!!occupe}>Archiver</Button>
            <Button taille="compact" onClick={() => agir('lu')} disabled={!!occupe}>Marquer lu</Button>
          </div>
          <span className="ml-auto md:ml-0 order-2 md:order-3"><BoutonTexte onClick={() => setChoisis(new Set())}>Annuler</BoutonTexte></span>
          <div className="w-full pt-ax-1 border-t border-ax-iron order-4">
            <Ranger ids={[...choisis]} categories={d?.categories || []}
              comptes={(d?.mails || []).filter((m) => choisis.has(m.id)).map((m) => m.compte_email)}
              onFait={apresRanger} />
          </div>
        </div>
      )}

      {d && d.total === 0 && <p className="text-ax-body text-ax-steel">Aucun mail pour ces filtres.</p>}

      {groupes.map(({ cat, mails }) => (
        <section key={cat} aria-labelledby={`cat-${cat}`} className="flex flex-col gap-ax-1">
          <label className="flex items-center gap-ax-2 min-h-ax-touch">
            <input type="checkbox" className="accent-ax-paper w-ax-2 h-ax-2"
              checked={mails.every((m) => choisis.has(m.id))} onChange={() => basculerGroupe(mails)}
              aria-label={`Tout sélectionner : ${cat}`} />
            <h2 id={`cat-${cat}`} className="text-ax-heading-sm">{cat === 'Urgent' && <Etat etat="urgent" />} {cat}</h2>
            <span className="text-ax-caption text-ax-steel">{mails.length}</span>
          </label>
          <ul className="flex flex-col gap-ax-1">
            {mails.map((m) => (
              <Ligne key={m.id} m={m} choisi={choisis.has(m.id)} onChoisir={basculer} onOuvrir={setOuvert} onRegle={regle} />
            ))}
          </ul>
        </section>
      ))}

      {ouvert && <Visionneuse mailId={ouvert} onFermer={() => setOuvert(null)} categories={d?.categories || []} onRange={charger} />}
    </div>
  );
}
