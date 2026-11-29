import React, { useEffect, useRef, useState } from 'react';
import { getMail } from '../../utils/api';
import { Button, Etat, LienFleche, Tag } from '../../ui';
import { erreurDe, heure } from './commun';
import Ranger from './Ranger';

// Visionneuse d'un mail.
// Le HTML arrive déjà nettoyé par le serveur (nh3) et embarque sa propre politique CSP.
// Il est affiché dans une iframe « sandbox » SANS allow-scripts ni allow-same-origin :
// aucun script ne s'exécute et le contenu ne peut pas toucher à l'application.
// Les liens s'ouvrent dans un nouvel onglet (allow-popups). Images distantes bloquées
// par défaut, affichables à la demande pour ce mail seulement.
export default function Visionneuse({ mailId, onFermer, categories = [], onRange }) {
  const dialogue = useRef(null);
  const [images, setImages] = useState(false);
  const [etat, setEtat] = useState({ chargement: true });
  const [retour, setRetour] = useState(null);   // résultat du dernier « Ranger »

  useEffect(() => {
    dialogue.current?.showModal();
  }, []);

  useEffect(() => {
    let annule = false;
    setEtat((e) => ({ ...e, chargement: true }));
    getMail(mailId, images)
      .then((r) => { if (!annule) setEtat({ chargement: false, ...r.data }); })
      .catch((err) => { if (!annule) setEtat({ chargement: false, erreur: erreurDe(err) }); });
    return () => { annule = true; };
  }, [mailId, images]);

  const m = etat.mail;
  return (
    <dialog ref={dialogue} onClose={onFermer} onCancel={onFermer} aria-labelledby="visionneuse-titre"
      className="ax-root m-0 md:m-auto w-full h-full max-w-none max-h-none md:max-w-ax-layout md:h-[calc(100dvh_-_var(--space-8))]
                 bg-ax-carbon text-ax-paper border border-ax-iron rounded-ax-sm p-0 backdrop:bg-ax-void">
      <div className="h-full flex flex-col ax-safe-top ax-safe-bottom">
        <header className="flex items-start gap-ax-2 px-ax-2 py-ax-1 border-b border-ax-iron">
          <div className="flex-1 min-w-0 flex flex-col gap-ax-half py-ax-1">
            {m && <Tag majuscules={false}>{m.compte_email}</Tag>}
            <h2 id="visionneuse-titre" className="text-ax-heading-sm break-words">{m?.objet || (etat.erreur ? 'Mail' : 'Chargement…')}</h2>
            {m && (
              <p className="text-ax-caption text-ax-fog break-words">
                {etat.de?.nom || m.expediteur} &lt;{etat.de?.email || m.adresse}&gt; · {heure(etat.envoye_le || m.recu_le)}
                {etat.a?.length ? <> · à {etat.a.join(', ')}</> : null}
              </p>
            )}
          </div>
          <button type="button" onClick={() => dialogue.current?.close()} aria-label="Fermer la visionneuse"
            className="min-w-ax-touch min-h-ax-touch text-ax-heading text-ax-alerte hover:text-ax-paper">×</button>
        </header>

        {m && (
          <div className="flex flex-wrap items-center gap-ax-2 px-ax-2 py-ax-1 border-b border-ax-iron text-ax-caption">
            {etat.format === 'html' && !etat.images_affichees && etat.images_bloquees > 0 && (
              <>
                <span className="text-ax-fog"><Etat etat="rappel" libelle="Images bloquées" /> {etat.images_bloquees} image(s) distante(s) bloquée(s)</span>
                <Button taille="compact" onClick={() => setImages(true)}>Afficher les images</Button>
              </>
            )}
            {etat.images_affichees && <span className="text-ax-fog">Images distantes affichées pour ce mail</span>}
            {etat.format === 'texte' && <span className="text-ax-steel">Texte brut ({etat.nettoyage})</span>}
            {etat.pieces_jointes?.length > 0 && (
              <span className="text-ax-fog">{etat.pieces_jointes.length} pièce(s) jointe(s) : {etat.pieces_jointes.map((p) => p.nom).join(', ')}</span>
            )}
            <span className="flex-1" />
            <LienFleche href={m.lien_gmail} target="_blank" rel="noopener noreferrer">Ouvrir dans Gmail</LienFleche>
          </div>
        )}

        {m && (
          <div className="px-ax-2 py-ax-1 border-b border-ax-iron flex flex-col gap-ax-1">
            <Ranger ids={[m.id]} comptes={[m.compte_email]} categories={categories}
              onFait={(message, erreurs) => { setRetour({ message, erreurs }); if (message) onRange?.(); }} />
            {retour && (
              <p role="status" className="text-ax-caption">
                {retour.message && <span className="text-ax-fog"><span aria-hidden="true" className="text-ax-ok">[✓] </span>{retour.message} </span>}
                {retour.erreurs.map((e) => <span key={e} className="font-bold"><span aria-hidden="true" className="text-ax-alerte">[!] </span>{e} </span>)}
              </p>
            )}
          </div>
        )}

        <div className="flex-1 min-h-0">
          {etat.erreur && <p className="p-ax-2 text-ax-body"><span aria-hidden="true" className="text-ax-alerte">[!] </span>{etat.erreur}</p>}
          {etat.document && (
            <iframe
              title={`Contenu du mail : ${m?.objet || ''}`}
              srcDoc={etat.document}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              className="w-full h-full block border-0"
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
