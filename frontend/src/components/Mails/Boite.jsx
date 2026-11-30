import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Archive, ExternalLink, FolderInput, Inbox, ListFilter, MailOpen, RefreshCw, Upload, X } from 'lucide-react';
import useStore from '../../store/useStore';
import { actionsMails, actualiserEtatGmail, getBoite } from '../../utils/api';
import Modal from '../Modal';
import Page, { MenuSecondaire, Section, Vide } from '../app/Page';
import { SelectNatif, Segment } from '../app/Champs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import Visionneuse from './Visionneuse';
import Ranger from './Ranger';
import Importer from './Importer';
import { Messages, erreurDe, heure, useMessages } from './commun';

// Boîte triée : parité avec la page « / » de l'outil de tri (filtres, compteurs par catégorie,
// actions groupées dans Gmail, reclassement, lien vers une règle, état Gmail).

// 0 = toute la période : utile pour les anciens mails importés de la boîte Gmail
const PERIODES = [
  { valeur: 1, libelle: '24 h' }, { valeur: 3, libelle: '3 j' }, { valeur: 7, libelle: '7 j' },
  { valeur: 30, libelle: '30 j' }, { valeur: 0, libelle: 'Tout' },
];

function Ligne({ m, choisi, onChoisir, onOuvrir, onRegle }) {
  const nonLu = !m.lu && !m.archive;
  const urgent = m.categorie === 'Urgent' && !m.archive;
  return (
    <li className={cn('relative flex gap-3 rounded-xl border bg-card p-3 md:p-4 shadow-xs transition-colors hover:border-foreground/20',
      choisi && 'ring-2 ring-primary/40')}>
      <Checkbox checked={choisi} onCheckedChange={() => onChoisir(m.id)} aria-label={`Sélectionner : ${m.objet}`}
        className="relative z-10 mt-0.5 size-5" />
      <div className={cn('flex-1 min-w-0 flex flex-col gap-1', m.archive && 'opacity-60')}>
        <div className="flex items-baseline gap-2 min-w-0">
          {nonLu && <span aria-label="Non lu" className="size-2 rounded-full bg-primary shrink-0 self-center" />}
          <span className="text-xs text-muted-foreground truncate" title={m.adresse}>{m.expediteur}</span>
          {urgent && <Badge variant="outline" className="border-destructive/30 text-destructive shrink-0">Urgent</Badge>}
          <span className="text-xs text-muted-foreground ml-auto whitespace-nowrap tabular-nums">{heure(m.recu_le)}</span>
        </div>
        <button type="button" onClick={() => onOuvrir(m.id)}
          className={cn('text-left break-words after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none',
            nonLu ? 'font-semibold' : 'font-medium')}>
          {m.objet}
        </button>
        {(m.resume || m.echeance) && (
          <p className="text-sm text-muted-foreground line-clamp-2">
            {m.resume}{m.echeance && <> · Échéance <span className="text-foreground font-medium">{m.echeance}</span></>}
          </p>
        )}
        {m.alerte && (
          <p className="text-sm text-destructive flex items-start gap-1.5">
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" />À vérifier : {m.alerte}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5 mt-1">
          <Badge variant="outline" className="font-normal max-w-full truncate">{m.compte_email}</Badge>
          {m.origine === 'regle' && <Badge variant="secondary">Règle</Badge>}
          {m.origine === 'manuel' && <Badge variant="secondary">Reclassé</Badge>}
          {m.origine === 'import' && <Badge variant="secondary">Importé</Badge>}
          {m.archive ? <Badge variant="secondary">Archivé</Badge> : null}
          {m.etiquettes.map((e) => <Badge key={e} variant="outline" className="font-normal">{e}</Badge>)}
        </div>
      </div>
      <div className="relative z-10 -mr-1 -mt-1">
        <MenuSecondaire discret libelle={`Actions pour « ${m.objet} »`} items={[
          { libelle: 'Ouvrir dans Gmail', icone: ExternalLink, href: m.lien_gmail, externe: true },
          { libelle: `Règle pour ${m.domaine}`, icone: ListFilter, onClick: () => onRegle(m.domaine) },
        ]} />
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
  const [importOuvert, setImportOuvert] = useState(false);
  const [importOccupe, setImportOccupe] = useState(false);
  const [rangerOuvert, setRangerOuvert] = useState(false);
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
    if (message) { setChoisis(new Set()); setRangerOuvert(false); }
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
  const selection = choisis.size > 0;
  const sousTitre = d && [
    `${d.total} mail${d.total !== 1 ? 's' : ''}`,
    d.derniere_execution && `dernier tri le ${heure(d.derniere_execution.debut)}${d.derniere_execution.erreur ? ` · échec : ${d.derniere_execution.erreur}` : ''}`,
    d.etat_gmail && `état Gmail à ${heure(d.etat_gmail)}`,
  ].filter(Boolean).join(' · ');
  const setFiltre = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.value }));

  return (
    <Page titre="Boîte triée" sousTitre={sousTitre} large
      className={selection ? 'pb-44 md:pb-10' : undefined}
      // La sélection remplace l'action principale (barre d'actions en bas sur téléphone)
      action={selection ? undefined : { libelle: occupe === 'etat' ? 'Lecture de Gmail…' : 'Actualiser', icone: RefreshCw, onClick: actualiser, disabled: !!occupe }}
      menu={[{ libelle: 'Importer les anciens mails', icone: Upload, onClick: () => setImportOuvert(true) }]}
      outils={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <Segment libelle="Période" valeur={filtres.jours} onChange={(j) => setFiltres((f) => ({ ...f, jours: j }))}
              options={PERIODES} className="w-full md:w-auto" />
            <div className="grid grid-cols-2 gap-3 md:flex-1 md:max-w-md">
              <SelectNatif aria-label="Compte" value={filtres.compte} onChange={setFiltre('compte')}>
                <option value="">Tous les comptes</option>
                {d?.comptes.map((c) => <option key={c} value={c}>{c}</option>)}
              </SelectNatif>
              <SelectNatif aria-label="Afficher" value={filtres.boite} onChange={setFiltre('boite')}>
                <option value="1">Dans la boîte</option>
                <option value="0">Avec archivés</option>
              </SelectNatif>
            </div>
          </div>
          {/* Compteurs par catégorie (filtre au clic) */}
          {d && (
            <ul className="flex md:grid md:grid-cols-5 gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 [scrollbar-width:none]" aria-label="Catégories">
              {d.categories.map((cat) => {
                const actif = filtres.categorie === cat;
                return (
                  <li key={cat} className="shrink-0 min-w-24 md:min-w-0">
                    <button type="button" aria-pressed={actif}
                      onClick={() => setFiltres((f) => ({ ...f, categorie: actif ? '' : cat }))}
                      className={cn('w-full text-left rounded-xl border bg-card px-3 py-2 flex flex-col transition-colors',
                        actif ? 'border-foreground ring-1 ring-foreground' : 'hover:border-foreground/30')}>
                      <span className={cn('text-xl font-semibold tabular-nums', cat === 'Urgent' && d.par_categorie[cat] > 0 && 'text-destructive')}>
                        {d.par_categorie[cat]}
                      </span>
                      <span className="text-xs text-muted-foreground truncate">{cat}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}>

      <Messages messages={msg.messages} onFermer={msg.fermer} />

      {/* Barre d'actions sur la sélection : en bas sur téléphone, collée en haut sur ordinateur */}
      {selection && (
        <div role="toolbar" aria-label="Actions sur la sélection"
          className="fixed z-30 inset-x-3 bottom-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px)+12px)]
            md:sticky md:inset-x-auto md:bottom-auto md:top-14 md:mb-4
            rounded-xl border bg-card/95 backdrop-blur shadow-lg p-2 flex flex-col md:flex-row md:items-center gap-2">
          <div className="flex items-center gap-2 px-1">
            <span className="text-sm font-medium tabular-nums">{choisis.size} sélectionné{choisis.size > 1 ? 's' : ''}</span>
            <Button variant="ghost" size="icon" className="size-8 ml-auto md:hidden" onClick={() => setChoisis(new Set())} aria-label="Annuler la sélection"><X /></Button>
          </div>
          <div className="grid grid-cols-3 md:flex gap-2 md:ml-auto">
            <Button variant="outline" onClick={() => agir('archiver')} disabled={!!occupe}><Archive />Archiver</Button>
            <Button variant="outline" onClick={() => agir('lu')} disabled={!!occupe}><MailOpen />Lu</Button>
            <Button onClick={() => setRangerOuvert(true)} disabled={!!occupe}><FolderInput />Ranger</Button>
            <Button variant="ghost" className="hidden md:inline-flex" onClick={() => setChoisis(new Set())}>Annuler</Button>
          </div>
        </div>
      )}


      {!d && <div className="flex flex-col gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>}
      {d && d.total === 0 && <Vide icone={Inbox} titre="Aucun mail">Rien pour ces filtres.</Vide>}

      <div className="flex flex-col gap-8">
        {groupes.map(({ cat, mails }) => {
          const tous = mails.every((m) => choisis.has(m.id));
          return (
            <Section key={cat} titre={(
              <span className="inline-flex items-center gap-3">
                <Checkbox checked={tous} onCheckedChange={() => basculerGroupe(mails)} aria-label={`Tout sélectionner : ${cat}`} className="size-5" />
                <span className={cn(cat === 'Urgent' && 'text-destructive')}>{cat}</span>
                <Badge variant="secondary" className="tabular-nums">{mails.length}</Badge>
              </span>
            )}>
              <ul className="flex flex-col gap-2">
                {mails.map((m) => (
                  <Ligne key={m.id} m={m} choisi={choisis.has(m.id)} onChoisir={basculer} onOuvrir={setOuvert} onRegle={regle} />
                ))}
              </ul>
            </Section>
          );
        })}
      </div>

      <Modal open={rangerOuvert} onClose={() => setRangerOuvert(false)} size="md"
        title={`Ranger ${choisis.size} mail${choisis.size > 1 ? 's' : ''}`}
        description="Libellé Gmail, catégorie, archivage et lecture en une seule opération.">
        <Ranger ids={[...choisis]} categories={d?.categories || []}
          comptes={(d?.mails || []).filter((m) => choisis.has(m.id)).map((m) => m.compte_email)}
          onFait={apresRanger} />
      </Modal>

      <Modal open={importOuvert} onClose={() => { if (!importOccupe) setImportOuvert(false); }} size="md"
        title="Importer les anciens mails">
        <Importer onFait={apresImport} onOccupe={setImportOccupe} />
      </Modal>

      {ouvert && <Visionneuse mailId={ouvert} onFermer={() => setOuvert(null)} categories={d?.categories || []} onRange={charger} />}
    </Page>
  );
}
