import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { AlertTriangle, ChevronDown, GraduationCap, RefreshCw } from 'lucide-react';
import { getGrades, checkGapsBotNow, getAdminCode } from '../../utils/api';
import useStore from '../../store/useStore';
import Page, { Vide } from '../app/Page';
import { Puce, Puces } from '../app/Champs';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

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
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days} j`;
  return formatDate(iso);
}

// Une note : insuffisante (< 4) en couleur destructive avec une icône d'alerte
function Note({ val, className = '' }) {
  const n = parseNumeric(val);
  const insuffisante = n !== null && n < 4;
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums',
      insuffisante ? 'font-semibold text-destructive' : n === null ? 'text-muted-foreground' : 'text-foreground', className)}
      title={insuffisante ? 'Insuffisante' : undefined}>
      {insuffisante && <AlertTriangle aria-hidden="true" className="size-[0.8em]" />}
      {insuffisante && <span className="sr-only">Insuffisante : </span>}
      {val || '-'}
    </span>
  );
}

// ─── Note individuelle ────────────────────────────────────────────────────────

function GradeRow({ grade }) {
  const isNew = grade.firstSeen && (Date.now() - new Date(grade.firstSeen).getTime() < 48 * 3600000);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <Note val={grade.grade} className="text-lg font-semibold w-12 justify-center shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm truncate">{grade.description}</span>
          {isNew && <Badge className="shrink-0">Nouveau</Badge>}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{formatDate(grade.date)}</span>
          {grade.weight > 0 && <span>· poids {grade.weight} %</span>}
        </div>
      </div>
      <div className="text-right shrink-0">
        <Note val={grade.classMean} className="text-sm" />
        <div className="text-[11px] text-muted-foreground">Classe</div>
      </div>
    </li>
  );
}

// ─── Groupe ───────────────────────────────────────────────────────────────────

function GradeGroup({ group }) {
  return (
    <div>
      <div className="flex items-center gap-2 px-4 py-2 bg-muted/50 border-y text-xs">
        <span className="flex-1 truncate font-medium text-muted-foreground">{group.name}</span>
        {group.groupWeight > 0 && <span className="text-muted-foreground">poids {group.groupWeight} %</span>}
        <Note val={group.groupMean} className="font-semibold" />
      </div>
      <ul className="divide-y">
        {group.grades.map((grade, i) => (
          <GradeRow key={`${grade.description}-${grade.date}-${i}`} grade={grade} />
        ))}
        {group.grades.length === 0 && (
          <li className="px-4 py-2.5 text-sm text-muted-foreground">Aucune note dans ce groupe.</li>
        )}
      </ul>
    </div>
  );
}

// ─── Cours ────────────────────────────────────────────────────────────────────

function CourseCard({ course }) {
  const [expanded, setExpanded] = useState(true);
  const totalGrades = course.groups.reduce((sum, g) => sum + g.grades.length, 0);

  return (
    <article className="rounded-xl border bg-card shadow-xs overflow-hidden">
      <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-accent/50 transition-colors">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold truncate">{course.name}</h3>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{totalGrades} note{totalGrades !== 1 ? 's' : ''}</span>
            {course.hasExam && <Badge variant="secondary">Hors examen</Badge>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <Note val={course.courseMean} className="text-2xl font-semibold" />
          <div className="text-[11px] text-muted-foreground">Moyenne</div>
        </div>
        <ChevronDown aria-hidden="true" className={cn('size-4 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
      </button>
      {expanded && course.groups.map((group, i) => <GradeGroup key={`${group.name}-${i}`} group={group} />)}
    </article>
  );
}

// ─── Résumé ───────────────────────────────────────────────────────────────────

function GradesSummary({ courses, lastCheck }) {
  const numericGrades = courses.flatMap(c => c.groups.flatMap(g => g.grades))
    .map(g => parseNumeric(g.grade)).filter(n => n !== null);
  const globalAvg = numericGrades.length > 0
    ? (numericGrades.reduce((a, b) => a + b, 0) / numericGrades.length).toFixed(2)
    : null;
  const passing = numericGrades.filter(n => n >= 4.0).length;
  const failing = numericGrades.filter(n => n < 4.0).length;

  const carte = 'rounded-xl border bg-card p-4 flex flex-col gap-1 shadow-xs';
  const libelle = 'text-xs text-muted-foreground';
  return (
    <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Résumé">
      <li className={carte}>
        <Note val={globalAvg} className="text-3xl font-semibold leading-none" />
        <span className={libelle}>Moyenne des notes</span>
      </li>
      <li className={carte}>
        <span className="text-3xl font-semibold leading-none tabular-nums">{numericGrades.length}</span>
        <span className={libelle}>Notes reçues</span>
      </li>
      <li className={carte}>
        <span className="text-3xl font-semibold leading-none tabular-nums">
          {passing}<span className="text-muted-foreground font-normal"> / </span>
          <span className={failing ? 'text-destructive' : 'text-muted-foreground'}>{failing}</span>
        </span>
        <span className={libelle}>Suffisantes / insuffisantes</span>
      </li>
      <li className={carte}>
        <span className="text-base font-medium leading-tight">{lastCheck ? timeAgo(lastCheck) : '-'}</span>
        <span className={libelle}>Dernière synchro</span>
      </li>
    </ul>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────

export default function Grades() {
  const { addToast } = useStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSemester, setSelectedSemester] = useState(null); // null = pas encore initialisé
  const initializedRef = React.useRef(false);

  const fetchGrades = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getGrades();
      setData(res.data);
      // Semestre en cours par défaut au premier chargement
      if (!initializedRef.current && res.data?.currentSemester) {
        initializedRef.current = true;
        setSelectedSemester(res.data.currentSemester);
      }
    } catch {
      setError('Impossible de charger les notes GAPS.');
      addToast('Erreur de chargement des notes', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchGrades(); }, [fetchGrades]);

  // Synchroniser : demande une vérification GAPS au bot (code administrateur requis),
  // sinon relit simplement les dernières données connues.
  const synchroniser = async () => {
    if (getAdminCode()) {
      try {
        await checkGapsBotNow();
        addToast('Vérification GAPS lancée');
      } catch (e) {
        addToast(e.response?.data?.error || 'Vérification GAPS impossible', 'error');
      }
    }
    fetchGrades();
  };

  const allCourses = data?.courses || [];
  const semesters = data?.semesters || [];
  const lastCheck = data?.lastCheck || null;

  const courses = useMemo(() => {
    if (!selectedSemester || selectedSemester === 'all') return allCourses;
    return allCourses.filter(c => c.semesterKey === selectedSemester);
  }, [allCourses, selectedSemester]);

  const choix = selectedSemester || 'all';

  return (
    <Page titre="Notes GAPS" sousTitre={lastCheck ? `Dernière synchro ${timeAgo(lastCheck)}` : undefined}
      action={{ libelle: loading ? 'Lecture…' : 'Synchroniser', icone: RefreshCw, onClick: synchroniser, disabled: loading }}
      outils={semesters.length > 1 && (
        <Puces libelle="Semestre">
          <Puce actif={choix === 'all'} onClick={() => setSelectedSemester('all')}>Tous</Puce>
          {semesters.map(sem => (
            <Puce key={sem.key} actif={choix === sem.key} onClick={() => setSelectedSemester(sem.key)}>
              {sem.label}{sem.isCurrent && <span className="opacity-60">· en cours</span>}
            </Puce>
          ))}
        </Puces>
      )}>

      <div className="flex flex-col gap-5">
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />{error}
          </p>
        )}

        {loading && !data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
            {[0, 1].map(i => <Skeleton key={i} className="h-40 rounded-xl" />)}
          </>
        )}

        {data?.status === 'no_data' && (
          <Vide icone={GraduationCap} titre="Aucune donnée GAPS">
            Le bot n'a pas encore fait de vérification. Les notes apparaîtront après le premier scan.
          </Vide>
        )}

        {courses.length > 0 && <GradesSummary courses={courses} lastCheck={lastCheck} />}

        {courses.length > 0 && (
          <div className="flex flex-col gap-3">
            {courses.map((course, i) => <CourseCard key={`${course.name}-${i}`} course={course} />)}
          </div>
        )}

        {data?.status === 'ok' && courses.length === 0 && (
          <Vide icone={GraduationCap} titre="Aucune note">
            {choix !== 'all' ? 'Rien de publié pour ce semestre pour l’instant.' : 'Aucune note trouvée dans les données GAPS.'}
          </Vide>
        )}
      </div>
    </Page>
  );
}
