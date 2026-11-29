import React from 'react';

// Table de résultats Axiom : mono 12 px, séparateurs Slate, colonne d'horodatage en Steel.
// colonnes : [{ cle, titre, type: 'texte' | 'heure' | 'nombre', rendu?: (ligne) => node }]
// Sur mobile, la table défile horizontalement dans son cadre (jamais la page).
export default function MonoTable({ colonnes, lignes, cleLigne = 'id', legende, vide = 'Aucune ligne.', className = '' }) {
  return (
    <div className={`overflow-x-auto bg-ax-carbon border border-ax-iron rounded-ax-sm ${className}`}>
      <table className="w-full border-collapse font-ax-mono text-ax-caption">
        {legende && <caption className="ax-sr-only">{legende}</caption>}
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                scope="col"
                className={`px-ax-2 py-ax-1 font-normal uppercase text-ax-steel border-b border-ax-slate whitespace-nowrap ${c.type === 'nombre' ? 'text-right' : 'text-left'}`}
              >
                {c.titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 && (
            <tr><td colSpan={colonnes.length} className="px-ax-2 py-ax-2 text-ax-steel">{vide}</td></tr>
          )}
          {lignes.map((l, i) => (
            <tr key={l[cleLigne] ?? i} className="border-b border-ax-slate last:border-b-0">
              {colonnes.map((c) => (
                <td
                  key={c.cle}
                  className={`px-ax-2 py-ax-1 align-top ${c.type === 'heure' ? 'text-ax-steel whitespace-nowrap' : 'text-ax-paper'} ${c.type === 'nombre' ? 'text-right' : ''}`}
                >
                  {c.rendu ? c.rendu(l) : l[c.cle]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
