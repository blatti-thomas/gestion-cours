import React, { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { getEtiquettesGmail } from '../../utils/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Éléments partagés par les écrans du module Mails.

export const heure = (iso) => {
  if (!iso) return '';
  try { return format(parseISO(iso), 'dd.MM HH:mm', { locale: fr }); } catch { return iso; }
};

export const erreurDe = (err, defaut = "L'outil de tri n'a pas répondu.") =>
  err?.response?.data?.erreur || err?.response?.data?.error || err?.message || defaut;

// Retours de l'outil de tri (succès ou erreur), à fermer à la main
export function Messages({ messages, onFermer }) {
  if (!messages.length) return null;
  return (
    <ul role="status" className="flex flex-col gap-2 mb-5">
      {messages.map((m, i) => (
        <li key={i} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm',
          m.type === 'erreur' ? 'border-destructive/30 bg-destructive/10 text-destructive' : 'bg-card')}>
          {m.type === 'erreur'
            ? <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" />
            : <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 mt-0.5 text-success" />}
          <span className="flex-1 break-words">{m.texte}</span>
          {onFermer && (
            <Button variant="ghost" size="icon" className="size-6 -mr-1 shrink-0" onClick={() => onFermer(i)} aria-label="Fermer le message">
              <X />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function useMessages() {
  const [messages, setMessages] = useState([]);
  return {
    messages,
    ok: (texte) => texte && setMessages((m) => [...m, { type: 'ok', texte }]),
    erreur: (texte) => texte && setMessages((m) => [...m, { type: 'erreur', texte }]),
    fermer: (i) => setMessages((m) => m.filter((_, j) => j !== i)),
    vider: () => setMessages([]),
  };
}

// Étiquettes Gmail connues, pour l'autocomplétion (<datalist>)
export function ListeEtiquettes({ id = 'liste-etiquettes' }) {
  const [noms, setNoms] = useState([]);
  useEffect(() => { getEtiquettesGmail().then((r) => setNoms(r.data || [])).catch(() => {}); }, []);
  return <datalist id={id}>{noms.map((n) => <option key={n} value={n} />)}</datalist>;
}

// Tableau : table classique sur ordinateur, cartes empilées sur téléphone.
// colonnes : [{ cle, titre, type: 'texte' | 'heure' | 'nombre', rendu?: (ligne) => node, principal?: bool }]
export function Tableau({ colonnes, lignes, cleLigne = 'id', legende, vide = 'Aucune ligne.' }) {
  if (!lignes.length) return <p className="text-sm text-muted-foreground">{vide}</p>;
  const valeur = (c, l) => (c.rendu ? c.rendu(l) : l[c.cle]);
  const principal = colonnes.find((c) => c.principal) || colonnes[0];
  return (
    <>
      <div className="hidden md:block overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full text-sm tabular-nums">
          {legende && <caption className="sr-only">{legende}</caption>}
          <thead>
            <tr className="border-b bg-muted/50">
              {colonnes.map((c) => (
                <th key={c.cle} scope="col"
                  className={cn('px-3 py-2 font-medium text-xs text-muted-foreground whitespace-nowrap', c.type === 'nombre' ? 'text-right' : 'text-left')}>
                  {c.titre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {lignes.map((l, i) => (
              <tr key={l[cleLigne] ?? i}>
                {colonnes.map((c) => (
                  <td key={c.cle} className={cn('px-3 py-2.5 align-top',
                    c.type === 'heure' && 'text-muted-foreground whitespace-nowrap', c.type === 'nombre' && 'text-right')}>
                    {valeur(c, l)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden flex flex-col gap-2" aria-label={legende}>
        {lignes.map((l, i) => (
          <li key={l[cleLigne] ?? i} className="rounded-xl border bg-card p-3 shadow-xs">
            <div className="font-medium break-words mb-1.5">{valeur(principal, l)}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {colonnes.filter((c) => c !== principal && c.titre).map((c) => (
                <React.Fragment key={c.cle}>
                  <dt className="text-muted-foreground">{c.titre}</dt>
                  <dd className="min-w-0 break-words tabular-nums">{valeur(c, l)}</dd>
                </React.Fragment>
              ))}
            </dl>
            {colonnes.filter((c) => c !== principal && !c.titre).map((c) => (
              <div key={c.cle} className="mt-2">{valeur(c, l)}</div>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

// Pastille de résultat : ok ou erreur
export function Resultat({ ok, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', ok ? 'text-foreground' : 'text-destructive')}>
      {ok ? <CheckCircle2 aria-hidden="true" className="size-4 text-success shrink-0" /> : <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />}
      {children}
    </span>
  );
}
