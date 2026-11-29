import React from 'react';
import useStore from '../store/useStore';

// Options <select> des matières : cours de l'horaire actuel + matières des Paramètres.
// `current` garde visible une valeur existante absente des deux listes (ex: ancien cours).
export default function SubjectOptions({ current = '' }) {
  const { subjects, courseSubjects } = useStore();
  const lower = new Set(courseSubjects.map(s => s.toLowerCase()));
  const others = subjects.filter(s => !lower.has(s.toLowerCase()));
  const missing = current && !courseSubjects.includes(current) && !others.includes(current);

  if (courseSubjects.length === 0) {
    return (
      <>
        {missing && <option value={current}>{current}</option>}
        {others.map(s => <option key={s} value={s}>{s}</option>)}
      </>
    );
  }

  return (
    <>
      {missing && <option value={current}>{current}</option>}
      <optgroup label="Mon horaire">
        {courseSubjects.map(s => <option key={`c-${s}`} value={s}>{s}</option>)}
      </optgroup>
      {others.length > 0 && (
        <optgroup label="Autres matières">
          {others.map(s => <option key={s} value={s}>{s}</option>)}
        </optgroup>
      )}
    </>
  );
}
