import React from 'react';
import { AlertCircle, Check, Clock } from 'lucide-react';

// États : petite icône colorée (ou point pour le non-lu), libellé lu par les lecteurs d'écran.
const Point = (p) => <span {...p} className="inline-block w-2 h-2 rounded-full bg-ax-ember" />;

export const ETATS = {
  urgent: { Icone: AlertCircle, libelle: 'Urgent', classe: 'text-ax-alerte' },
  nonlu:  { Icone: Point,       libelle: 'Non lu', classe: '' },
  fait:   { Icone: Check,       libelle: 'Fait',   classe: 'text-ax-ok' },
  rappel: { Icone: Clock,       libelle: 'Rappel', classe: 'text-ax-steel' },
};

export default function Etat({ etat, libelle, className = '' }) {
  const e = ETATS[etat];
  if (!e) return null;
  const texte = libelle || e.libelle;
  const { Icone } = e;
  return (
    <span className={`relative inline-flex items-center shrink-0 ${e.classe} ${className}`} title={texte}>
      <Icone aria-hidden="true" size={16} strokeWidth={2.2} />
      <span className="ax-sr-only">{texte}</span>
    </span>
  );
}
