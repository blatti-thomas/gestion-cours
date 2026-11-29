import React, { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { getEtiquettesGmail } from '../../utils/api';
import { Tag } from '../../ui';

// Éléments partagés par les écrans du module Mails.

export const heure = (iso) => {
  if (!iso) return '';
  try { return format(parseISO(iso), 'dd.MM HH:mm', { locale: fr }); } catch { return iso; }
};

export const erreurDe = (err, defaut = "L'outil de tri n'a pas répondu.") =>
  err?.response?.data?.erreur || err?.response?.data?.error || err?.message || defaut;

export function EnTete({ titre, sousTitre, droite }) {
  return (
    <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-ax-2">
      <div className="flex flex-col gap-ax-half">
        <Tag>Mails</Tag>
        <h1 className="text-ax-heading-lg">{titre}</h1>
        {sousTitre && <p className="text-ax-caption text-ax-steel">{sousTitre}</p>}
      </div>
      {/* Téléphone : boutons l'un sous l'autre, sur toute la largeur et alignés */}
      {droite && <div className="flex flex-col sm:flex-row sm:flex-wrap gap-ax-1 [&>*]:w-full sm:[&>*]:w-auto">{droite}</div>}
    </header>
  );
}

// Remplace les messages « flash » des pages HTML : [✓] succès, [!] erreur
export function Messages({ messages, onFermer }) {
  if (!messages.length) return null;
  return (
    <ul role="status" className="flex flex-col gap-ax-half">
      {messages.map((m, i) => (
        <li key={i} className="flex items-start gap-ax-1 bg-ax-carbon border border-ax-iron rounded-ax-sm px-ax-2 py-ax-1 text-ax-body">
          <span aria-hidden="true" className={m.type === 'erreur' ? 'font-bold text-ax-alerte' : 'text-ax-ok'}>{m.type === 'erreur' ? '[!]' : '[✓]'}</span>
          <span className="flex-1">{m.texte}</span>
          {onFermer && (
            <button type="button" onClick={() => onFermer(i)} aria-label="Fermer le message"
              className="text-ax-alerte hover:text-ax-paper min-w-ax-touch text-ax-heading-sm">×</button>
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

// Petit bouton texte (actions secondaires dans une ligne)
export function BoutonTexte({ children, danger = false, ...props }) {
  return (
    <button type="button" {...props}
      className={`min-h-ax-touch text-ax-caption uppercase underline underline-offset-4 transition-colors duration-ax-fast disabled:text-ax-steel
        ${danger ? 'text-ax-paper font-bold hover:text-ax-fog' : 'text-ax-fog hover:text-ax-paper'}`}>
      {children}
    </button>
  );
}
