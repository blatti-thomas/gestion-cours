import React, { useId } from 'react';

// Champs de formulaire Axiom : fond Carbon, bordure Slate, 2 px d'arrondi,
// 16 px de texte (évite le zoom automatique d'iOS). Erreur signalée par [!], sans couleur.
const CHAMP = 'w-full bg-ax-carbon border border-ax-slate rounded-ax-sm px-ax-2 py-ax-1 min-h-ax-touch '
  + 'font-ax-mono text-ax-input text-ax-paper placeholder:text-ax-steel '
  + 'focus:border-ax-chalk focus:outline-none transition-colors duration-ax-fast '
  + 'disabled:text-ax-steel disabled:border-ax-iron aria-[invalid=true]:border-ax-paper';

export function Champ({ libelle, aide, erreur, enfant }) {
  const id = useId();
  const idAide = `${id}-aide`;
  const idErreur = `${id}-erreur`;
  const decrit = [aide && idAide, erreur && idErreur].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-ax-half">
      <label htmlFor={id} className="text-ax-caption uppercase text-ax-fog">{libelle}</label>
      {enfant({ id, 'aria-describedby': decrit, 'aria-invalid': erreur ? true : undefined, className: CHAMP })}
      {aide && <p id={idAide} className="text-ax-caption text-ax-ash">{aide}</p>}
      {erreur && (
        <p id={idErreur} className="text-ax-caption text-ax-paper">
          <span aria-hidden="true" className="text-ax-alerte">[!] </span>{erreur}
        </p>
      )}
    </div>
  );
}

export function Saisie({ libelle, aide, erreur, ...props }) {
  return <Champ libelle={libelle} aide={aide} erreur={erreur} enfant={(p) => <input {...p} {...props} className={p.className} />} />;
}

export function Zone({ libelle, aide, erreur, rows = 4, ...props }) {
  return <Champ libelle={libelle} aide={aide} erreur={erreur} enfant={(p) => <textarea rows={rows} {...p} {...props} className={p.className} />} />;
}

export function Liste({ libelle, aide, erreur, children, ...props }) {
  return (
    <Champ libelle={libelle} aide={aide} erreur={erreur}
      enfant={(p) => <select {...p} {...props} className={p.className}>{children}</select>} />
  );
}

// Case à cocher : contrôle natif, coche Paper
export function Case({ libelle, ...props }) {
  const id = useId();
  return (
    <div className="flex items-center gap-ax-1 min-h-ax-touch">
      <input id={id} type="checkbox" className="accent-ax-paper w-ax-2 h-ax-2" {...props} />
      <label htmlFor={id} className="text-ax-body text-ax-paper">{libelle}</label>
    </div>
  );
}
