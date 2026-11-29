import React from 'react';
import { GraduationCap } from 'lucide-react';

// Logo de l'application : pastille d'accent avec une toque.
export default function Logo({ className = '' }) {
  return (
    <span aria-hidden="true"
      className={`inline-flex items-center justify-center w-8 h-8 rounded-ax-sm bg-ax-ember text-ax-sur-ember shrink-0 ${className}`}>
      <GraduationCap size={18} strokeWidth={2} />
    </span>
  );
}
