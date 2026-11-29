import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

// Petites icônes d'état en ligne avec le texte (remplacent les anciens symboles [!] et [✓]).
const EN_LIGNE = 'inline-block align-[-3px] mr-1 shrink-0';

export function IconeAlerte({ className = '' }) {
  return <AlertCircle aria-hidden="true" size={16} strokeWidth={2.2} className={`${EN_LIGNE} text-ax-alerte ${className}`} />;
}

export function IconeOk({ className = '' }) {
  return <CheckCircle2 aria-hidden="true" size={16} strokeWidth={2.2} className={`${EN_LIGNE} text-ax-ok ${className}`} />;
}
