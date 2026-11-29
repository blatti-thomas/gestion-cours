import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { getGrades } from '../../utils/api';
import useStore from '../../store/useStore';
import { Tag } from '../../ui';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseNumeric(val) {
  if (!val || val === '-' || val === 'N/A') return null;
  const n = parseFloat(String(val).replace(',', '.'));
  return isNaN(n) ? null : n;
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days}j`;
  return formatDate(iso);
}

// Une note : plus de vert / orange / rouge. Une note insuffisante (< 4) porte « [!] » et passe en gras.
function Note({ val, className = '' }) {
  const n = parseNumeric(val);
  const insuffisante = n !== null && n < 4;
  return (
    <span className={`font-mono tabular-nums ${insuffisante ? 'font-bold text-ax-paper' : n === null ? 'text-ax-steel' : 'text-ax-paper'} ${className}`}
      title={insuffisante ? 'Insuffisante' : undefined}>
      {insuffisante && <span aria-hidden="true" className="text-ax-alerte">[!] </span>}
      {insuffisante && <span className="ax-sr-only">Insuffisante : </span>}
      {val || '-'}
    </span>
  );
}

// ─── Composant Note individuelle ──────────────────────────────────────────────

function GradeRow({ grade }) {
  const isNew = grade.firstSeen && (Date.now() - new Date(grade.firstSeen).getTime() < 48 * 3600000);
  const n = parseNumeric(grade.grade);

  return (
    <li className={`flex items-center gap-ax-2 px-ax-2 py-ax-1 bg-ax-carbon rounded-ax-sm border-l-ax-bar ${n !== null && n < 4 ? 'border-l-ax-slate' : 'border-l-ax-iron'}`}>
      <Note val={grade.grade} className="text-ax-heading-sm min-w-ax-6 text-center" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-ax-2">
          <span className="text-ax-body text-ax-paper truncate">{grade.description}</span>
          {isNew && <Tag>Nouveau</Tag>}
        </div>
        <div className="flex items-center gap-ax-2 text-ax-caption text-ax-steel">
          <span>{formatDate(grade.date)}</span>
          {grade.weight > 0 && <span>Poids : {grade.weight} %</span>}
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        <Note val={grade.classMean} className="text-ax-body" />
        <div className="text-ax-caption text-ax-steel">Classe</div>
      </div>
    </li>
  );
}

// ─── Composant Groupe ─────────────────────────────────────────────────────────

function GradeGroupCard({ group }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="flex flex-col gap-ax-half">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full min-h-ax-touch flex items-center gap-ax-2 text-left"
      >
        <span className="text-ax-caption uppercase text-ax-fog flex-1 truncate">{group.name}</span>
        {group.groupWeight > 0 && <span className="text-ax-caption text-ax-steel">Poids : {group.groupWeight} %</span>}
        <Note val={group.groupMean} className="text-ax-body font-bold" />
        <span className="text-ax-caption text-ax-steel w-ax-8 text-right">{expanded ? 'Replier' : 'Déplier'}</span>
      </button>

      {expanded && (
        <ul className="flex flex-col gap-ax-half">
          {group.grades.map((grade, i) => (
            <GradeRow key={`${grade.description}-${grade.date}-${i}`} grade={grade} />
          ))}
          {group.grades.length === 0 && (
            <li className="text-ax-caption text-ax-steel px-ax-2 py-ax-1">Aucune note dans ce groupe.</li>
          )}
        </ul>
      )}
    </div>
  );
}

// ─── Composant Cours ──────────────────────────────────────────────────────────

function CourseCard({ course }) {
  const [expanded, setExpanded] = useState(true);
  const totalGrades = course.groups.reduce((sum, g) => sum + g.grades.length, 0);

  return (
    <article className="bg-ax-graphite border border-ax-iron rounded-ax-sm p-ax-2 flex flex-col gap-ax-2">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full flex items-center gap-ax-2 text-left"
      >
        <div className="flex-1 min-w-0">
          <h3 className="text-ax-heading-sm truncate">{course.name}</h3>
          <div className="flex items-center gap-ax-2">
            <span className="text-ax-caption text-ax-steel">{totalGrades} note{totalGrades !== 1 ? 's' : ''}</span>
            {course.hasExam && <Tag>Hors examen</Tag>}
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <Note val={course.courseMean} className="text-ax-heading font-bold" />
          <div className="text-ax-caption text-ax-steel">Moyenne</div>
        </div>
        <span className="text-ax-caption text-ax-steel w-ax-8 text-right">{expanded ? 'Replier' : 'Déplier'}</span>
      </button>

      {expanded && (
        <div className="flex flex-col gap-ax-2 pt-ax-1 border-t border-ax-iron">
          {course.groups.map((group, i) => (
            <GradeGroupCard key={`${group.name}-${i}`} group={group} />
          ))}
        </div>
      )}
    </article>
  );
}

// ─── Résumé statistiques ──────────────────────────────────────────────────────

function GradesSummary({ courses, lastCheck }) {
  const allGrades = courses.flatMap(c => c.groups.flatMap(g => g.grades));
  const numericGrades = allGrades.map(g => parseNumeric(g.grade)).filter(n => n !== null);

  const globalAvg = numericGrades.length > 0
    ? (numericGrades.reduce((a, b) => a + b, 0) / numericGrades.length).toFixed(2)
    : null;

  const passing = numericGrades.filter(n => n >= 4.0).length;
  const failing = numericGrades.filter(n => n < 4.0).length;

  const carte = 'bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-2 flex flex-col gap-ax-half';
  return (
    <ul className="grid grid-cols-2 lg:grid-cols-4 gap-ax-2" aria-label="Résumé">
      <li className={carte}>
        <Note val={globalAvg} className="text-ax-display font-bold leading-none" />
        <span className="text-ax-caption uppercase text-ax-steel">Moyenne globale</span>
      </li>
      <li className={carte}>
        <span className="text-ax-heading-lg font-bold tabular-nums">{numericGrades.length}</span>
        <span className="text-ax-caption uppercase text-ax-steel">Notes reçues</span>
      </li>
      <li className={carte}>
        <span className="text-ax-heading-lg tabular-nums">
          <span className="font-bold">{passing}</span>
          <span className="text-ax-steel"> / </span>
          <span className={failing ? 'font-bold' : 'text-ax-steel'}>{failing ? <><span aria-hidden="true" className="text-ax-alerte">[!]</span> {failing}</> : failing}</span>
        </span>
        <span className="text-ax-caption uppercase text-ax-steel">Suff. / Insuff.</span>
      </li>
      <li className={carte}>
        <span className="text-ax-body text-ax-paper">{lastCheck ? timeAgo(lastCheck) : '-'}</span>
        <span className="text-ax-caption uppercase text-ax-steel">Dernière synchro</span>
      </li>
    </ul>
  );
}

// ─── Filtre semestre ──────────────────────────────────────────────────────────

function SemesterFilter({ semesters, selected, onChange }) {
  if (!semesters || semesters.length <= 1) return null;
  const bouton = (actif) => `min-h-ax-touch px-ax-2 text-ax-caption uppercase whitespace-nowrap border-b transition-colors duration-ax-fast
    ${actif ? 'border-ax-paper text-ax-paper' : 'border-transparent text-ax-fog hover:text-ax-paper'}`;

  return (
    <nav aria-label="Semestre" className="flex items-center overflow-x-auto border-b border-ax-iron">
      <button type="button" aria-pressed={selected === 'all'} onClick={() => onChange('all')} className={bouton(selected === 'all')}>
        Tous
      </button>
      {semesters.map(sem => (
        <button type="button" key={sem.key} aria-pressed={selected === sem.key} onClick={() => onChange(sem.key)} className={bouton(selected === sem.key)}>
          {sem.label}{sem.isCurrent && <span className="text-ax-steel"> · en cours</span>}
        </button>
      ))}
    </nav>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────

export default function Grades() {
  const { addToast } = useStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSemester, setSelectedSemester] = useState(null); // null = not yet initialized
  const initializedRef = React.useRef(false);

  const fetchGrades = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getGrades();
      setData(res.data);
      // Default to current semester on first load
      if (!initializedRef.current && res.data?.currentSemester) {
        initializedRef.current = true;
        setSelectedSemester(res.data.currentSemester);
      }
    } catch (err) {
      setError('Impossible de charger les notes GAPS.');
      addToast('Erreur chargement notes', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchGrades(); }, [fetchGrades]);

  // All derived state must be computed BEFORE any early returns (Rules of Hooks)
  const allCourses = data?.courses || [];
  const semesters = data?.semesters || [];
  const lastCheck = data?.lastCheck || null;

  // Filter courses by selected semester
  const courses = useMemo(() => {
    if (!selectedSemester || selectedSemester === 'all') return allCourses;
    return allCourses.filter(c => c.semesterKey === selectedSemester);
  }, [allCourses, selectedSemester]);

  const entete = (
    <div className="flex items-end justify-between gap-ax-2">
      <div className="flex flex-col gap-ax-half">
        <Tag>Cours</Tag>
        <h1 className="text-ax-heading-lg">Notes GAPS</h1>
      </div>
      {data && (
        <button type="button" onClick={fetchGrades} disabled={loading} className="btn-secondaire">
          {loading ? 'Lecture…' : 'Rafraîchir'}
        </button>
      )}
    </div>
  );

  // Loading
  if (loading && !data) {
    return (
      <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
        {entete}
        <p className="text-ax-body text-ax-steel">Chargement des notes…</p>
      </div>
    );
  }

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      {entete}

      {semesters.length > 1 && (
        <SemesterFilter semesters={semesters} selected={selectedSemester || 'all'} onChange={setSelectedSemester} />
      )}

      {error && (
        <p className="text-ax-body text-ax-paper bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-2">
          <span aria-hidden="true" className="text-ax-alerte">[!] </span>{error}
        </p>
      )}

      {data?.status === 'no_data' && (
        <div className="flex flex-col gap-ax-1 py-ax-4">
          <p className="text-ax-body text-ax-steel">Aucune donnée GAPS disponible.</p>
          <p className="text-ax-caption text-ax-steel">
            Le bot n'a pas encore effectué de vérification. Les notes apparaîtront automatiquement après le premier scan.
          </p>
        </div>
      )}

      {courses.length > 0 && <GradesSummary courses={courses} lastCheck={lastCheck} />}

      {courses.length > 0 && (
        <div className="flex flex-col gap-ax-2">
          {courses.map((course, i) => (
            <CourseCard key={`${course.name}-${i}`} course={course} />
          ))}
        </div>
      )}

      {data?.status === 'ok' && courses.length === 0 && (
        <p className="text-ax-body text-ax-steel py-ax-4">
          {selectedSemester && selectedSemester !== 'all'
            ? 'Aucune note publiée pour ce semestre pour l’instant.'
            : 'Aucune note trouvée dans les données GAPS.'}
        </p>
      )}
    </div>
  );
}
