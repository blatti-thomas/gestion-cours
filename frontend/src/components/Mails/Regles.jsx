import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ListFilter, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import useStore from '../../store/useStore';
import { apercuRegle, creerRegle, getRegles, modifierRegle, operationRegle, supprimerRegle } from '../../utils/api';
import Modal from '../Modal';
import Page, { MenuSecondaire, Vide } from '../app/Page';
import { Champ, SelectNatif } from '../app/Champs';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { ListeEtiquettes, Messages, erreurDe, heure, useMessages } from './commun';

// Règles : parité avec la page « /regles » (création, modification, aperçu en direct,
// activer/désactiver, appliquer aux 30 derniers jours, supprimer).

const VIDE = { nom: '', champ: 'domaine', operateur: 'est', valeur: '', compte_email: '', categorie: '', etiquette: '', marquer_lu: false, archiver: false };

function Formulaire({ d, initial, edition, onEnregistrer, onAnnuler }) {
  const [form, setForm] = useState(initial);
  const [apercu, setApercu] = useState(null);
  const [occupe, setOccupe] = useState(false);

  // Aperçu en direct : mails des 30 derniers jours qui correspondraient
  useEffect(() => {
    if (!form.valeur.trim()) { setApercu(null); return undefined; }
    const t = setTimeout(() => {
      apercuRegle({ champ: form.champ, operateur: form.operateur, valeur: form.valeur, compte_email: form.compte_email })
        .then((r) => setApercu(r.data)).catch(() => setApercu(null));
    }, 300);
    return () => clearTimeout(t);
  }, [form.champ, form.operateur, form.valeur, form.compte_email]);

  const champ = (cle) => ({ value: form[cle], onChange: (e) => setForm((f) => ({ ...f, [cle]: e.target.value })) });
  const caseA = (cle) => ({ checked: !!form[cle], onCheckedChange: (v) => setForm((f) => ({ ...f, [cle]: v === true })) });

  const soumettre = async (e) => {
    e.preventDefault();
    if (!form.valeur.trim()) return;
    setOccupe(true);
    try { await onEnregistrer(form); } finally { setOccupe(false); }
  };

  return (
    <form onSubmit={soumettre} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-4">
        <legend className="text-sm font-semibold mb-3">Condition</legend>
        <div className="grid grid-cols-2 gap-4">
          <Champ libelle="Champ">
            <SelectNatif {...champ('champ')}>
              {d && Object.entries(d.champs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectNatif>
          </Champ>
          <Champ libelle="Opérateur">
            <SelectNatif {...champ('operateur')}>
              {d && Object.entries(d.operateurs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectNatif>
          </Champ>
          <Champ libelle="Valeur" className="col-span-2 sm:col-span-1">
            <Input placeholder="linkedin.com" required autoFocus={!edition} {...champ('valeur')} />
          </Champ>
          <Champ libelle="Compte" className="col-span-2 sm:col-span-1">
            <SelectNatif {...champ('compte_email')}>
              <option value="">Tous les comptes</option>
              {d?.comptes.map((c) => <option key={c} value={c}>{c}</option>)}
            </SelectNatif>
          </Champ>
        </div>
        {apercu && (
          <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground" aria-live="polite">
            <p><span className="font-medium text-foreground tabular-nums">{apercu.n}</span> mail(s) des 30 derniers jours correspondent{apercu.n ? ' :' : '.'}</p>
            {apercu.exemples?.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5">{apercu.exemples.map((x, i) => <li key={i} className="truncate">- {x}</li>)}</ul>
            )}
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="text-sm font-semibold mb-3">Actions</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Champ libelle="Classer en">
            <SelectNatif {...champ('categorie')}>
              <option value="">Laisser Qwen décider</option>
              {d?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </SelectNatif>
          </Champ>
          <Champ libelle="Étiquette Gmail">
            <Input list="liste-etiquettes" placeholder="Aucune" {...champ('etiquette')} />
          </Champ>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 min-h-10">
            <Checkbox id="regle-lu" {...caseA('marquer_lu')} />
            <Label htmlFor="regle-lu" className="font-normal">Marquer lu</Label>
          </div>
          <div className="flex items-center gap-3 min-h-10">
            <Checkbox id="regle-archiver" {...caseA('archiver')} />
            <Label htmlFor="regle-archiver" className="font-normal">Archiver</Label>
          </div>
        </div>
      </fieldset>

      <Champ libelle="Nom de la règle" aide="Facultatif : généré à partir de la condition sinon.">
        <Input {...champ('nom')} />
      </Champ>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <Button type="button" variant="outline" onClick={onAnnuler}>Annuler</Button>
        <Button type="submit" disabled={occupe || !form.valeur.trim()}>{edition ? 'Enregistrer' : 'Créer la règle'}</Button>
      </div>
      <ListeEtiquettes />
    </form>
  );
}

export default function Regles() {
  const { regleProposee, setRegleProposee, addToast } = useStore();
  const [donnees, setDonnees] = useState(null);
  // Règle proposée depuis la boîte : le formulaire s'ouvre directement, prérempli
  const [ouvert, setOuvert] = useState(() => (regleProposee ? { ...VIDE, ...regleProposee } : null));
  const [edition, setEdition] = useState(null);
  const msg = useMessages();

  useEffect(() => { if (regleProposee) setRegleProposee(null); }, []);

  const charger = useCallback(() => {
    getRegles().then((r) => setDonnees(r.data)).catch((err) => msg.erreur(erreurDe(err)));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const fermer = () => { setOuvert(null); setEdition(null); };

  const enregistrer = async (form) => {
    try {
      const r = edition ? await modifierRegle(edition, form) : await creerRegle(form);
      msg.ok(r.data.message);
      fermer();
      charger();
    } catch (err) {
      addToast(erreurDe(err), 'error');   // la fenêtre reste ouverte : message visible par-dessus
    }
  };

  const modifier = (r) => {
    setEdition(r.id);
    setOuvert({ nom: r.nom, champ: r.champ, operateur: r.operateur, valeur: r.valeur, compte_email: r.compte_email,
      categorie: r.categorie, etiquette: r.etiquette, marquer_lu: !!r.marquer_lu, archiver: !!r.archiver });
  };

  const operer = async (r, op) => {
    if (op === 'appliquer' && !window.confirm('Appliquer cette règle aux mails des 30 derniers jours encore dans la boîte ?')) return;
    if (op === 'supprimer' && !window.confirm(`Supprimer la règle « ${r.nom} » ?`)) return;
    try {
      const rep = op === 'supprimer' ? await supprimerRegle(r.id) : await operationRegle(r.id, op);
      msg.ok(rep.data.message);
      charger();
    } catch (err) {
      msg.erreur(erreurDe(err));
    }
  };

  const d = donnees;
  return (
    <Page titre="Règles" sousTitre="Appliquées chaque nuit aux nouveaux mails, avant Qwen."
      action={{ libelle: 'Nouvelle règle', icone: Plus, onClick: () => { setEdition(null); setOuvert({ ...VIDE }); } }}>
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      {!d && <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>}
      {d && d.regles.length === 0 && <Vide icone={ListFilter} titre="Aucune règle">Crée une règle pour classer, étiqueter ou archiver automatiquement.</Vide>}

      <ul className="flex flex-col gap-3">
        {d?.regles.map((r) => (
          <li key={r.id} className={cn('rounded-xl border bg-card p-4 shadow-xs flex gap-3', !r.actif && 'opacity-70')}>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <p className="font-medium break-words">{r.nom}</p>
              <p className="text-sm break-words">
                {r.condition} <ArrowRight aria-label="alors" className="inline size-3.5 align-[-2px] text-muted-foreground" /> {r.actions}
              </p>
              <p className="text-xs text-muted-foreground">
                {r.compte_email ? `${r.compte_email} · ` : ''}Appliquée {r.nb_appliquee} fois{r.derniere_fois ? `, dernière fois ${heure(r.derniere_fois)}` : ''}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <Switch checked={!!r.actif} onCheckedChange={() => operer(r, 'basculer')}
                aria-label={`${r.actif ? 'Désactiver' : 'Activer'} la règle « ${r.nom} »`} />
              <MenuSecondaire discret libelle={`Actions pour « ${r.nom} »`} items={[
                { libelle: 'Modifier', icone: Pencil, onClick: () => modifier(r) },
                { libelle: 'Appliquer aux 30 derniers jours', icone: Play, onClick: () => operer(r, 'appliquer') },
                { separateur: true },
                { libelle: 'Supprimer', icone: Trash2, destructif: true, onClick: () => operer(r, 'supprimer') },
              ]} />
            </div>
          </li>
        ))}
      </ul>

      <Modal open={!!ouvert} onClose={fermer} size="lg" title={edition ? 'Modifier la règle' : 'Nouvelle règle'}>
        {ouvert && <Formulaire key={edition || 'nouvelle'} d={d} initial={ouvert} edition={edition} onEnregistrer={enregistrer} onAnnuler={fermer} />}
      </Modal>
    </Page>
  );
}
