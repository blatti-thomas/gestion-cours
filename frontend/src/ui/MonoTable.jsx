import React from 'react';

// Table de résultats : séparateurs fins, colonne d'horodatage en texte tertiaire.
// colonnes : [{ cle, titre, type: 'texte' | 'heure' | 'nombre', rendu?: (ligne) => node }]
// Sur mobile, la table défile horizontalement dans son cadre (jamais la page).
export default function MonoTable({ colonnes, lignes, cleLigne = 'id', legende, vide = 'Aucune ligne.', className = '' }) {
  return (
    <div className={`overflow-x-auto bg-ax-carbon border border-ax-iron rounded-ax-md shadow-ax-hairline ${className}`}>
      <table className="w-full border-collapse text-ax-small tabular-nums">
        {legende && <caption className="ax-sr-only">{legende}</caption>}
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                scope="col"
                className={`px-ax-2 py-ax-1 font-medium text-ax-caption text-ax-steel bg-ax-graphite/60 border-b border-ax-iron whitespace-nowrap ${c.type === 'nombre' ? 'text-right' : 'text-left'}`}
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
            <tr key={l[cleLigne] ?? i} className="border-b border-ax-iron last:border-b-0">
              {colonnes.map((c) => (
                <td
                  key={c.cle}
                  className={`px-ax-2 py-2.5 align-top ${c.type === 'heure' ? 'text-ax-steel whitespace-nowrap' : 'text-ax-paper'} ${c.type === 'nombre' ? 'text-right' : ''}`}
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
