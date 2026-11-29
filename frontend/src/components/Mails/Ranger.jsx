import React, { useEffect, useMemo, useState } from 'react';
import { getEtiquettesComptes, rangerMails } from '../../utils/api';
import { Button } from '../../ui';
import { erreurDe } from './commun';

// Panneau « Ranger » : en un clic, mettre un libellé Gmail du compte du mail, archiver,
// marquer lu et/ou reclasser dans l'outil. Une seule opération Gmail par conversation.
// Utilisé dans la barre de sélection de la boîte triée et dans la visionneuse.

const NOUVEAU = '__nouveau__';
const CHAMP = 'bg-ax-carbon border border-ax-slate rounded-ax-sm px-ax-1 min-h-ax-touch text-ax-input text-ax-paper '
  + 'focus:border-ax-chalk focus:outline-none';

export default function Ranger({ ids, comptes, categories, onFait, primaire = true }) {
  const [parCompte, setParCompte] = useState({});
  const [choix, setChoix] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [categorie, setCategorie] = useState('');
  const [archiver, setArchiver] = useState(false);
  const [lu, setLu] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const cleComptes = [...new Set(comptes)].sort().join('|');

  // Libellés des seuls comptes concernés (cache Gmail de 10 min côté outil de tri)
  useEffect(() => {
    const liste = cleComptes.split('|').filter(Boolean);
    if (!liste.length) return;
    getEtiquettesComptes(liste).then((r) => setParCompte(r.data.par_compte || {})).catch(() => setParCompte({}));
  }, [cleComptes]);

  const etiquette = choix === NOUVEAU ? nouveau.trim() : choix;
  const comptesListe = Object.keys(parCompte);
  // Comptes de la sélection où ce libellé n'existe pas encore : Gmail l'y créera
  const creeDans = useMemo(() => {
    if (!etiquette) return [];
    return cleComptes.split('|').filter((c) => c && !(parCompte[c] || []).some((n) => n.toLowerCase() === etiquette.toLowerCase()));
  }, [etiquette, parCompte, cleComptes]);

  const rienAFaire = !etiquette && !categorie && !archiver && !lu;

  const appliquer = async () => {
    if (rienAFaire || occupe) return;
    setOccupe(true);
    try {
      const r = await rangerMails(ids, { etiquette, categorie, archiver, marquer_lu: lu });
      onFait?.(r.data.message, r.data.erreurs || []);
      setChoix(''); setNouveau(''); setCategorie(''); setArchiver(false); setLu(false);
    } catch (err) {
      onFait?.('', [erreurDe(err)]);
    } finally {
      setOccupe(false);
    }
  };

  return (
    <fieldset className="flex flex-col gap-ax-1" aria-label="Ranger">
      {/* Téléphone : les deux listes côte à côte, puis les cases et « Appliquer » */}
      <div className="grid grid-cols-2 md:flex md:flex-wrap md:items-end gap-ax-1">
        <label className="flex flex-col gap-ax-half min-w-0">
          <span className="text-ax-caption uppercase text-ax-fog">Libellé Gmail</span>
          <select value={choix} onChange={(e) => setChoix(e.target.value)} className={`${CHAMP} w-full md:w-auto max-w-full`}>
            <option value="">— Aucun —</option>
            {comptesListe.length === 1
              ? parCompte[comptesListe[0]].map((n) => <option key={n} value={n}>{n}</option>)
              : comptesListe.map((c) => (
                <optgroup key={c} label={c}>
                  {parCompte[c].map((n) => <option key={`${c}-${n}`} value={n}>{n}</option>)}
                </optgroup>
              ))}
            <option value={NOUVEAU}>Nouveau libellé…</option>
          </select>
        </label>
        {choix === NOUVEAU && (
          <label className="flex flex-col gap-ax-half min-w-0 col-span-2 md:col-span-1 order-1 md:order-none">
            <span className="text-ax-caption uppercase text-ax-fog">Nom du libellé</span>
            <input value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder="Ex : École/Cours"
              className={`${CHAMP} w-full md:w-48 placeholder:text-ax-steel`} autoFocus />
          </label>
        )}
        <label className="flex flex-col gap-ax-half min-w-0">
          <span className="text-ax-caption uppercase text-ax-fog">Catégorie</span>
          <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={`${CHAMP} w-full md:w-auto`}>
            <option value="">Inchangée</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <div className="col-span-2 flex flex-wrap items-center gap-x-ax-2 gap-y-ax-1 order-2 md:order-none">
          <label className="flex items-center gap-ax-1 min-h-ax-touch">
            <input type="checkbox" checked={archiver} onChange={(e) => setArchiver(e.target.checked)} className="accent-ax-paper w-ax-2 h-ax-2" />
            <span className="text-ax-body">Archiver</span>
          </label>
          <label className="flex items-center gap-ax-1 min-h-ax-touch">
            <input type="checkbox" checked={lu} onChange={(e) => setLu(e.target.checked)} className="accent-ax-paper w-ax-2 h-ax-2" />
            <span className="text-ax-body">Marquer lu</span>
          </label>
          <Button variante={primaire ? 'primaire' : 'fantome'} taille="compact" className="ml-auto md:ml-0"
            onClick={appliquer} disabled={rienAFaire || occupe}>
            {occupe ? 'Envoi…' : 'Appliquer'}
          </Button>
        </div>
      </div>
      {creeDans.length > 0 && (
        <p className="text-ax-caption text-ax-fog">
          Le libellé « {etiquette} » sera créé dans : {creeDans.join(', ')}.
        </p>
      )}
    </fieldset>
  );
}
