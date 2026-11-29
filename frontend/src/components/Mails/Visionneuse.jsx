import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, FolderInput, ImageOff, Paperclip, X } from 'lucide-react';
import { getMail } from '../../utils/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { erreurDe, heure } from './commun';
import Ranger from './Ranger';

// Visionneuse d'un mail : plein écran sur téléphone, grande fenêtre sur ordinateur.
// Le HTML arrive déjà nettoyé par le serveur (nh3) et embarque sa propre politique CSP.
// Il est affiché dans une iframe « sandbox » SANS allow-scripts ni allow-same-origin :
// aucun script ne s'exécute et le contenu ne peut pas toucher à l'application.
// Les liens s'ouvrent dans un nouvel onglet (allow-popups). Images distantes bloquées
// par défaut, affichables à la demande pour ce mail seulement.
export default function Visionneuse({ mailId, onFermer, categories = [], onRange }) {
  const [images, setImages] = useState(false);
  const [etat, setEtat] = useState({ chargement: true });
  const [ranger, setRanger] = useState(false);
  const [retour, setRetour] = useState(null);   // résultat du dernier « Ranger »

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
    <Dialog open onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent showCloseButton={false}
        className="flex flex-col gap-0 p-0 overflow-hidden inset-0 translate-x-0 translate-y-0 w-full max-w-none sm:max-w-none h-dvh rounded-none border-0
          md:inset-auto md:top-[50%] md:left-[50%] md:translate-x-[-50%] md:translate-y-[-50%] md:max-w-5xl md:h-[calc(100dvh-4rem)] md:rounded-xl md:border">
        <header className="flex items-start gap-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top,0px)+12px)] md:pt-4 border-b">
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <DialogTitle className="text-base md:text-lg font-semibold leading-snug break-words">
              {m?.objet || (etat.erreur ? 'Mail' : 'Chargement…')}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground break-words">
              {m ? (
                <>
                  {etat.de?.nom || m.expediteur} &lt;{etat.de?.email || m.adresse}&gt; · {heure(etat.envoye_le || m.recu_le)}
                  {etat.a?.length ? <> · à {etat.a.join(', ')}</> : null}
                </>
              ) : ' '}
            </DialogDescription>
            {m && <div><Badge variant="outline" className="font-normal">{m.compte_email}</Badge></div>}
          </div>
          <Button variant="ghost" size="icon" onClick={onFermer} aria-label="Fermer la visionneuse" className="shrink-0 -mr-2">
            <X />
          </Button>
        </header>

        {m && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b text-xs text-muted-foreground">
            {etat.format === 'html' && !etat.images_affichees && etat.images_bloquees > 0 && (
              <Button variant="outline" size="sm" onClick={() => setImages(true)}>
                <ImageOff />Afficher {etat.images_bloquees} image{etat.images_bloquees > 1 ? 's' : ''}
              </Button>
            )}
            {etat.images_affichees && <span>Images distantes affichées pour ce mail</span>}
            {etat.format === 'texte' && <span>Texte brut ({etat.nettoyage})</span>}
            {etat.pieces_jointes?.length > 0 && (
              <span className="inline-flex items-center gap-1 min-w-0">
                <Paperclip aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">{etat.pieces_jointes.map((p) => p.nom).join(', ')}</span>
              </span>
            )}
            <span className="flex-1" />
            <Button variant={ranger ? 'secondary' : 'outline'} size="sm" onClick={() => setRanger((v) => !v)} aria-expanded={ranger}>
              <FolderInput />Ranger
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href={m.lien_gmail} target="_blank" rel="noopener noreferrer"><ExternalLink />Gmail</a>
            </Button>
          </div>
        )}

        {m && (ranger || retour) && (
          <div className="px-4 py-3 border-b flex flex-col gap-2 bg-muted/30">
            {ranger && (
              <Ranger compact ids={[m.id]} comptes={[m.compte_email]} categories={categories}
                onFait={(message, erreurs) => { setRetour({ message, erreurs }); if (message) { setRanger(false); onRange?.(); } }} />
            )}
            {retour && (
              <p role="status" className="text-xs flex flex-col gap-1">
                {retour.message && <span className="inline-flex items-center gap-1.5"><CheckCircle2 aria-hidden="true" className="size-3.5 text-success" />{retour.message}</span>}
                {retour.erreurs.map((e) => <span key={e} className="inline-flex items-center gap-1.5 text-destructive"><AlertTriangle aria-hidden="true" className="size-3.5" />{e}</span>)}
              </p>
            )}
          </div>
        )}

        <div className="flex-1 min-h-0 bg-card pb-[env(safe-area-inset-bottom,0px)]">
          {etat.chargement && !etat.document && <div className="p-4 flex flex-col gap-2 bg-background h-full">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-5" />)}</div>}
          {etat.erreur && (
            <p className="p-4 text-sm text-destructive bg-background h-full flex items-start gap-2">
              <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" />{etat.erreur}
            </p>
          )}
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
      </DialogContent>
    </Dialog>
  );
}
