import { useEffect, useState } from 'react';

// Vrai tant que la media query correspond (ex. '(min-width: 768px)').
export function useMediaQuery(requete) {
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(requete).matches);
  useEffect(() => {
    const m = window.matchMedia(requete);
    const maj = () => setOk(m.matches);
    maj();
    m.addEventListener('change', maj);
    return () => m.removeEventListener('change', maj);
  }, [requete]);
  return ok;
}

export const useEstBureau = () => useMediaQuery('(min-width: 768px)');
