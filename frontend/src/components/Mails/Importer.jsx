import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { getImport, importerLot } from '../../utils/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { erreurDe } from './commun';

// Import des anciens mails encore dans la boîte de réception Gmail, compte par compte.
// Sans Qwen : objet, expéditeur et date seulement, classés « À trier », règles appliquées.
// L'outil de tri traite 100 conversations par appel ; on rappelle tant qu'il en reste.

export default function Importer({ onFait, onOccupe }) {
  const [etat, setEtat] = useState(null);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(null);   // { compte, faits, total }
  const arret = useRef(false);

  const charger = () => {
    setErreur('');
    getImport().then((r) => setEtat(r.data)).catch((err) => setErreur(erreurDe(err)));
  };
  useEffect(charger, []);
  useEffect(() => { onOccupe?.(!!enCours); }, [enCours]);

  const importer = async ({ email, a_importer: total }) => {
    arret.current = false;
    let faits = 0;
    let regles = 0;
    let restants = total;
    const erreurs = [];
    setEnCours({ compte: email, faits, total });
    try {
      for (;;) {
        const { data } = await importerLot(email);
        faits += data.importes;
        regles += data.regles;
        restants = data.restants;
        erreurs.push(...data.erreurs);
        setEnCours({ compte: email, faits, total: faits + restants });
        // Arrêt : terminé, demandé, ou plus aucun progrès (conversations illisibles)
        if (!restants || !data.importes || arret.current) break;
      }
    } catch (err) {
      erreurs.push(erreurDe(err));
    }
    setEnCours(null);
    const message = faits
      ? `${faits} ancien(s) mail(s) importé(s) pour ${email}${regles ? `, ${regles} action(s) de règles` : ''}`
        + `${restants ? ` · ${restants} restant(s)` : ''}.`
      : '';
    onFait?.(message, [...new Set(erreurs)], faits);
    charger();
  };

  const pourcent = enCours && enCours.total ? Math.round((enCours.faits / enCours.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Conversations encore dans ta boîte Gmail que le tri de nuit n'a jamais vues. Seuls l'objet, l'expéditeur
        et la date sont lus, sans l'IA ; elles arrivent en « {etat?.categorie || 'À trier'} » et tes règles
        s'y appliquent (classement, archivage…).
      </p>

      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      {!etat && !erreur && <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>}
      {etat?.erreurs.map((e) => <p key={e} className="text-sm text-destructive">{e}</p>)}

      {etat && (
        <ul className="rounded-xl border divide-y" aria-label="Anciens mails par compte">
          {etat.comptes.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Aucun compte.</li>}
          {etat.comptes.map((c) => (
            <li key={c.email} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{c.email}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{c.boite} dans Gmail · {c.a_importer} à importer</p>
              </div>
              {c.a_importer > 0
                ? <Button size="sm" variant="outline" disabled={!!enCours} onClick={() => importer(c)}>Importer</Button>
                : <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 aria-hidden="true" className="size-4 text-success" />À jour</span>}
            </li>
          ))}
        </ul>
      )}

      {enCours && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm tabular-nums inline-flex items-center gap-2 min-w-0">
              <Loader2 aria-hidden="true" className="size-4 animate-spin shrink-0" />
              <span className="truncate">{enCours.compte}</span> : {enCours.faits} / {enCours.total}
            </span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { arret.current = true; }}>Arrêter après ce lot</Button>
          </div>
          <div role="progressbar" aria-label={`Import ${enCours.compte}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent}
            className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${pourcent}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
