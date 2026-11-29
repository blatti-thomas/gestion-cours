import React, { useId } from 'react';

// Champs de formulaire : surface, bordure fine, 8 px d'arrondi, 16 px de texte
// (évite le zoom automatique d'iOS). Erreur : bordure et message d'alerte.
const CHAMP = 'w-full bg-ax-carbon border border-ax-slate rounded-ax-sm px-ax-2 py-ax-1 min-h-ax-touch '
  + 'text-ax-input text-ax-paper placeholder:text-ax-steel '
  + 'focus:border-ax-ember focus:ring-2 focus:ring-accent/20 focus:outline-none transition-colors duration-ax-fast '
  + 'disabled:opacity-60 aria-[invalid=true]:border-ax-alerte';

export function Champ({ libelle, aide, erreur, enfant }) {
  const id = useId();
  const idAide = `${id}-aide`;
  const idErreur = `${id}-erreur`;
  const decrit = [aide && idAide, erreur && idErreur].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-ax-half">
      <label htmlFor={id} className="text-ax-small font-medium text-ax-chalk">{libelle}</label>
      {enfant({ id, 'aria-describedby': decrit, 'aria-invalid': erreur ? true : undefined, className: CHAMP })}
      {aide && <p id={idAide} className="text-ax-caption text-ax-steel">{aide}</p>}
      {erreur && (
        <p id={idErreur} className="text-ax-caption text-ax-alerte-texte">
          {erreur}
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

// Case à cocher (style dans axiom.css)
export function Case({ libelle, ...props }) {
  const id = useId();
  return (
    <div className="flex items-center gap-ax-1 min-h-ax-touch">
      <input id={id} type="checkbox" {...props} />
      <label htmlFor={id} className="text-ax-body text-ax-paper">{libelle}</label>
    </div>
  );
}
