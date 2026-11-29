import React, { useId } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

// Champ de formulaire : libellé, contrôle, aide ou erreur. L'enfant reçoit l'id.
export function Champ({ libelle, aide, erreur, children, className }) {
  const id = useId();
  const enfant = React.Children.only(children);
  return (
    <div className={cn('flex flex-col gap-2 min-w-0', className)}>
      {libelle && <Label htmlFor={id}>{libelle}</Label>}
      {React.cloneElement(enfant, { id, 'aria-invalid': erreur ? true : undefined })}
      {erreur ? <p className="text-sm text-destructive">{erreur}</p>
        : aide ? <p className="text-xs text-muted-foreground">{aide}</p> : null}
    </div>
  );
}

// <select> natif (sélecteur du système sur iPhone), au style des champs shadcn
export const SelectNatif = React.forwardRef(function SelectNatif({ className, children, ...props }, ref) {
  return (
    <select ref={ref}
      className={cn('h-10 md:h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base md:text-sm shadow-xs outline-none',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-50', className)}
      {...props}>
      {children}
    </select>
  );
});

// Contrôle segmenté (un seul choix) : options [{ valeur, libelle }]
export function Segment({ options, valeur, onChange, libelle, className }) {
  return (
    <div role="radiogroup" aria-label={libelle}
      className={cn('inline-flex p-1 gap-1 rounded-lg bg-muted', className)}>
      {options.map((o) => {
        const actif = o.valeur === valeur;
        const I = o.icone;
        return (
          <button key={String(o.valeur)} type="button" role="radio" aria-checked={actif} onClick={() => onChange(o.valeur)}
            className={cn('flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md text-sm font-medium whitespace-nowrap transition-colors',
              actif ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
            {I && <I aria-hidden="true" className="size-4" />}{o.libelle}
          </button>
        );
      })}
    </div>
  );
}

// Pastilles de filtre (bascule) : défilement horizontal sur téléphone
export function Puces({ libelle, children, className }) {
  return (
    <div role="group" aria-label={libelle}
      className={cn('flex gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap [scrollbar-width:none]', className)}>
      {children}
    </div>
  );
}

export function Puce({ actif, onClick, children, title }) {
  return (
    <button type="button" aria-pressed={actif} onClick={onClick} title={title}
      className={cn('shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-sm font-medium whitespace-nowrap transition-colors',
        actif ? 'bg-foreground text-background border-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
      {children}
    </button>
  );
}

// Interrupteur avec libellé et aide : toute la ligne est cliquable
export function Interrupteur({ libelle, aide, checked, onChange, disabled, className }) {
  const id = useId();
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <label htmlFor={id} className="flex flex-col gap-0.5 cursor-pointer min-w-0">
        <span className="text-sm font-medium">{libelle}</span>
        {aide && <span className="text-xs text-muted-foreground">{aide}</span>}
      </label>
      <Switch id={id} checked={!!checked} onCheckedChange={onChange} disabled={disabled} className="mt-0.5 shrink-0" />
    </div>
  );
}
