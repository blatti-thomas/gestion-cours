import { Loader2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { getImport, importerLot } from '../../utils/api';
import { Button, MonoTable } from '../../ui';
import { BoutonTexte, erreurDe } from './commun';
import { IconeAlerte, IconeOk } from '../../ui';

// Import des anciens mails encore dans la boîte de réception Gmail, compte par compte.
// Sans Qwen : objet, expéditeur et date seulement, classés « À trier », règles appliquées.
// L'outil de tri traite 100 conversations par appel ; on rappelle tant qu'il en reste.

export default function Importer({ onFermer, onFait }) {
  const [etat, setEtat] = useState(null);
  const [chargement, setChargement] = useState('');
  const [enCours, setEnCours] = useState(null);   // { compte, faits, total }
  const arret = useRef(false);

  const charger = () => {
    setChargement('Lecture des boîtes Gmail…');
    getImport()
      .then((r) => { setEtat(r.data); setChargement(''); })
      .catch((err) => setChargement(erreurDe(err)));
  };
  useEffect(charger, []);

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
  const colonnes = [
    { cle: 'email', titre: 'Compte' },
    { cle: 'boite', titre: 'Dans Gmail', type: 'nombre' },
    { cle: 'a_importer', titre: 'À importer', type: 'nombre' },
    {
      cle: 'action', titre: '', rendu: (c) => (c.a_importer > 0
        ? <Button taille="compact" fleche={false} disabled={!!enCours} onClick={() => importer(c)}>Importer</Button>
        : <span className="text-ax-steel"><IconeOk />à jour</span>),
    },
  ];

  return (
    <section aria-labelledby="titre-import" className="bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-2 flex flex-col gap-ax-2">
      <div className="flex items-start justify-between gap-ax-2">
        <div className="flex flex-col gap-ax-half">
          <h2 id="titre-import" className="text-ax-heading-sm">Importer les anciens mails de la boîte</h2>
          <p className="text-ax-caption text-ax-fog">
            Conversations encore dans ta boîte Gmail que le tri de nuit n'a jamais vues. Seuls l'objet, l'expéditeur
            et la date sont lus, sans Qwen ; elles arrivent en « {etat?.categorie || 'À trier'} » et tes règles
            s'y appliquent (classement, archivage…).
          </p>
        </div>
        <button type="button" onClick={onFermer} disabled={!!enCours} aria-label="Fermer l'import"
          className="min-w-ax-touch min-h-ax-touch text-ax-heading-sm text-ax-alerte hover:text-ax-paper disabled:text-ax-steel">×</button>
      </div>

      {chargement && <p className="text-ax-caption text-ax-steel">{chargement}</p>}
      {etat?.erreurs.map((e) => <p key={e} className="text-ax-caption text-ax-paper"><IconeAlerte />{e}</p>)}
      {etat && <MonoTable colonnes={colonnes} lignes={etat.comptes} cleLigne="email" legende="Anciens mails par compte" vide="Aucun compte." />}

      {enCours && (
        <div className="flex flex-col gap-ax-1">
          <div className="flex flex-wrap items-baseline gap-x-ax-2">
            <span className="text-ax-body"><Loader2 aria-hidden="true" size={16} className="inline-block align-[-3px] mr-1 animate-spin" />{enCours.compte} : {enCours.faits} / {enCours.total}</span>
            <BoutonTexte onClick={() => { arret.current = true; }}>Arrêter après ce lot</BoutonTexte>
          </div>
          <div role="progressbar" aria-label={`Import ${enCours.compte}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent}
            className="h-ax-1 bg-ax-iron rounded-ax-sm overflow-hidden">
            <div className="h-full bg-ax-paper transition-all duration-ax-fast" style={{ width: `${pourcent}%` }} />
          </div>
        </div>
      )}
    </section>
  );
}
