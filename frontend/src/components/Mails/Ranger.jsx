import React, { useEffect, useMemo, useState } from 'react';
import { getEtiquettesComptes, rangerMails } from '../../utils/api';
import { Champ, SelectNatif } from '../app/Champs';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { erreurDe } from './commun';

// « Ranger » : en un clic, mettre un libellé Gmail du compte du mail, archiver,
// marquer lu et/ou reclasser dans l'outil. Une seule opération Gmail par conversation.
// Utilisé depuis la sélection de la boîte triée et dans la visionneuse.

const NOUVEAU = '__nouveau__';

function Case({ id, libelle, checked, onChange }) {
  return (
    <div className="flex items-center gap-3 min-h-10">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="font-normal">{libelle}</Label>
    </div>
  );
}

export default function Ranger({ ids, comptes, categories, onFait, compact = false }) {
  const [parCompte, setParCompte] = useState({});
  const [choix, setChoix] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [categorie, setCategorie] = useState('');
  const [archiver, setArchiver] = useState(false);
  const [lu, setLu] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const cleComptes = [...new Set(comptes)].sort().join('|');
  const prefixe = React.useId();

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

  const appliquer = async (e) => {
    e.preventDefault();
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
    <form onSubmit={appliquer} aria-label="Ranger" className="flex flex-col gap-4">
      <div className={compact ? 'grid grid-cols-2 md:grid-cols-4 gap-3 md:items-end' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
        <Champ libelle="Libellé Gmail">
          <SelectNatif value={choix} onChange={(e) => setChoix(e.target.value)}>
            <option value="">Aucun</option>
            {comptesListe.length === 1
              ? parCompte[comptesListe[0]].map((n) => <option key={n} value={n}>{n}</option>)
              : comptesListe.map((c) => (
                <optgroup key={c} label={c}>
                  {parCompte[c].map((n) => <option key={`${c}-${n}`} value={n}>{n}</option>)}
                </optgroup>
              ))}
            <option value={NOUVEAU}>Nouveau libellé…</option>
          </SelectNatif>
        </Champ>
        <Champ libelle="Catégorie">
          <SelectNatif value={categorie} onChange={(e) => setCategorie(e.target.value)}>
            <option value="">Inchangée</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </SelectNatif>
        </Champ>
        {choix === NOUVEAU && (
          <Champ libelle="Nom du libellé" className={compact ? 'col-span-2' : 'sm:col-span-2'}>
            <Input value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder="Ex : École/Cours" autoFocus />
          </Champ>
        )}
        <div className={compact ? 'col-span-2 flex items-center gap-x-5 gap-y-1 flex-wrap' : 'sm:col-span-2 flex items-center gap-6'}>
          <Case id={`${prefixe}-archiver`} libelle="Archiver" checked={archiver} onChange={setArchiver} />
          <Case id={`${prefixe}-lu`} libelle="Marquer lu" checked={lu} onChange={setLu} />
          {compact && (
            <Button type="submit" size="sm" className="ml-auto" disabled={rienAFaire || occupe}>{occupe ? 'Envoi…' : 'Appliquer'}</Button>
          )}
        </div>
      </div>
      {creeDans.length > 0 && (
        <p className="text-xs text-muted-foreground">Le libellé « {etiquette} » sera créé dans : {creeDans.join(', ')}.</p>
      )}
      {!compact && (
        <Button type="submit" disabled={rienAFaire || occupe} className="sm:self-end">{occupe ? 'Envoi…' : 'Appliquer'}</Button>
      )}
    </form>
  );
}
