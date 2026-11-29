import React, { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../../store/useStore';
import { apercuRegle, creerRegle, getRegles, modifierRegle, operationRegle, supprimerRegle } from '../../utils/api';
import { AccentCard, Button, Case, Liste, Saisie, Tag } from '../../ui';
import { BoutonTexte, EnTete, ListeEtiquettes, Messages, erreurDe, heure, useMessages } from './commun';

// Règles : parité avec la page « /regles » (création, modification, aperçu en direct,
// activer/désactiver, appliquer aux 30 derniers jours, supprimer).

const VIDE = { nom: '', champ: 'domaine', operateur: 'est', valeur: '', compte_email: '', categorie: '', etiquette: '', marquer_lu: false, archiver: false };

export default function Regles() {
  const { regleProposee, setRegleProposee } = useStore();
  const [donnees, setDonnees] = useState(null);
  const [form, setForm] = useState(() => ({ ...VIDE, ...(regleProposee || {}) }));
  const [edition, setEdition] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const formulaire = useRef(null);
  const msg = useMessages();

  useEffect(() => { if (regleProposee) setRegleProposee(null); }, []);

  const charger = useCallback(() => {
    getRegles().then((r) => setDonnees(r.data)).catch((err) => msg.erreur(erreurDe(err)));
  }, []);
  useEffect(() => { charger(); }, [charger]);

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
  const caseA = (cle) => ({ checked: !!form[cle], onChange: (e) => setForm((f) => ({ ...f, [cle]: e.target.checked })) });

  const enregistrer = async (e) => {
    e.preventDefault();
    if (!form.valeur.trim()) return msg.erreur('La valeur de la condition est vide.');
    setOccupe(true);
    try {
      const r = edition ? await modifierRegle(edition, form) : await creerRegle(form);
      msg.ok(r.data.message);
      setForm(VIDE); setEdition(null);
      charger();
    } catch (err) {
      msg.erreur(erreurDe(err));
    } finally {
      setOccupe(false);
    }
  };

  const modifier = (r) => {
    setEdition(r.id);
    setForm({ nom: r.nom, champ: r.champ, operateur: r.operateur, valeur: r.valeur, compte_email: r.compte_email,
      categorie: r.categorie, etiquette: r.etiquette, marquer_lu: !!r.marquer_lu, archiver: !!r.archiver });
    formulaire.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <EnTete titre="Règles" sousTitre="Appliquées chaque nuit aux nouveaux mails, avant Qwen." />
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      <form ref={formulaire} onSubmit={enregistrer} className="bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-card-compact md:p-ax-card flex flex-col gap-ax-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-ax-heading-sm">{edition ? 'Modifier la règle' : 'Nouvelle règle'}</h2>
          {edition && <BoutonTexte onClick={() => { setEdition(null); setForm(VIDE); }}>Annuler</BoutonTexte>}
        </div>

        <fieldset className="flex flex-col gap-ax-2">
          <legend className="text-ax-caption uppercase text-ax-steel mb-ax-1">Condition</legend>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-ax-2">
            <Liste libelle="Champ" {...champ('champ')}>
              {d && Object.entries(d.champs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Liste>
            <Liste libelle="Opérateur" {...champ('operateur')}>
              {d && Object.entries(d.operateurs).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Liste>
            <Saisie libelle="Valeur" placeholder="linkedin.com" required {...champ('valeur')} />
            <Liste libelle="Compte" {...champ('compte_email')}>
              <option value="">Tous les comptes</option>
              {d?.comptes.map((c) => <option key={c} value={c}>{c}</option>)}
            </Liste>
          </div>
          {apercu && (
            <div className="text-ax-caption text-ax-fog" aria-live="polite">
              <p>{apercu.n} mail(s) des 30 derniers jours correspondent{apercu.n ? ' :' : '.'}</p>
              {apercu.exemples?.length > 0 && (
                <ul className="pl-ax-2">{apercu.exemples.map((x, i) => <li key={i} className="truncate">– {x}</li>)}</ul>
              )}
            </div>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-ax-2">
          <legend className="text-ax-caption uppercase text-ax-steel mb-ax-1">Actions</legend>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-ax-2 md:items-end">
            <Liste libelle="Classer en" {...champ('categorie')}>
              <option value="">Laisser Qwen décider</option>
              {d?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Liste>
            <Saisie libelle="Étiquette Gmail" list="liste-etiquettes" placeholder="Aucune" {...champ('etiquette')} />
            <Case libelle="Marquer lu" {...caseA('marquer_lu')} />
            <Case libelle="Archiver" {...caseA('archiver')} />
          </div>
        </fieldset>

        <div className="flex flex-col md:flex-row md:items-end gap-ax-2">
          <div className="md:w-80"><Saisie libelle="Nom de la règle (facultatif)" {...champ('nom')} /></div>
          <Button variante="primaire" type="submit" disabled={occupe}>{edition ? 'Enregistrer' : 'Créer la règle'}</Button>
        </div>
        <ListeEtiquettes />
      </form>

      <section className="flex flex-col gap-ax-1" aria-labelledby="regles-titre">
        <h2 id="regles-titre" className="text-ax-heading-sm">Règles enregistrées <span className="text-ax-caption text-ax-steel">{d?.regles.length ?? ''}</span></h2>
        {d && d.regles.length === 0 && <p className="text-ax-body text-ax-steel">Aucune règle.</p>}
        <ul className="flex flex-col gap-ax-1">
          {d?.regles.map((r) => (
            <li key={r.id}>
              <AccentCard as="div" className="md:p-ax-card-compact"
                tag={<Tag>{r.actif ? 'Active' : 'Désactivée'}{r.compte_email ? ` · ${r.compte_email}` : ''}</Tag>}>
                <div className="flex flex-col gap-ax-half">
                  <p className="text-ax-body text-ax-paper">{r.nom}</p>
                  <p className="text-ax-caption">{r.condition} <span className="text-ax-steel">→</span> {r.actions}</p>
                  <p className="text-ax-caption text-ax-steel">
                    Appliquée {r.nb_appliquee} fois{r.derniere_fois ? `, dernière fois ${heure(r.derniere_fois)}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-x-ax-3">
                    <BoutonTexte onClick={() => operer(r, 'basculer')}>{r.actif ? 'Désactiver' : 'Activer'}</BoutonTexte>
                    <BoutonTexte onClick={() => modifier(r)}>Modifier</BoutonTexte>
                    <BoutonTexte onClick={() => operer(r, 'appliquer')}>Appliquer</BoutonTexte>
                    <BoutonTexte danger onClick={() => operer(r, 'supprimer')}>Supprimer</BoutonTexte>
                  </div>
                </div>
              </AccentCard>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
