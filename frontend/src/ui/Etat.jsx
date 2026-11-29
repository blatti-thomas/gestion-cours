import React from 'react';

// États par symboles mono, jamais par badge coloré. Seuls les symboles prennent une couleur
// d'état : [!] rouge (Alerte), [✓] vert (Ok). Le point du non-lu est plein (•) et en gras
// pour rester lisible sur un téléphone.
export const ETATS = {
  urgent: { symbole: '[!]', libelle: 'Urgent', classe: 'text-ax-alerte font-bold' },
  nonlu:  { symbole: '[•]', libelle: 'Non lu', classe: 'text-ax-paper font-bold' },
  fait:   { symbole: '[✓]', libelle: 'Fait',   classe: 'text-ax-ok' },
  rappel: { symbole: '[~]', libelle: 'Rappel', classe: 'text-ax-fog' },
};

export default function Etat({ etat, libelle, className = '' }) {
  const e = ETATS[etat];
  if (!e) return null;
  const texte = libelle || e.libelle;
  return (
    // relative : le libellé masqué (ax-sr-only, en absolu) reste dans le symbole et n'élargit
    // jamais la page quand l'état est dans un tableau qui défile
    <span className={`relative font-ax-mono whitespace-nowrap ${e.classe} ${className}`} title={texte}>
      <span aria-hidden="true">{e.symbole}</span>
      <span className="ax-sr-only">{texte}</span>
    </span>
  );
}
