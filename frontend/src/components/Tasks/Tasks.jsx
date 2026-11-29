import { CheckCircle2, Circle } from 'lucide-react';
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { getTasks, createTask, updateTask, toggleTask, deleteTask, getEvents } from '../../utils/api';
import useStore from '../../store/useStore';
import Modal from '../Modal';
import SubjectOptions from '../SubjectOptions';
import {
  format, parseISO, isPast, isSameDay,
  startOfMonth, endOfMonth, eachDayOfInterval, endOfWeek, startOfWeek,
  addMonths, subMonths, isSameMonth, isToday, differenceInMinutes,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { Etat, Matiere, Tag } from '../../ui';

// Axiom : plus de couleur par priorité ni par type. Le type et la priorité sont des tags ;
// l'urgence (en retard, moins de 48 h) est une barre orange de 2 px.
const PRIORITIES = [
  { value: 'high',   label: 'Haute' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'low',    label: 'Basse' },
];

export const TASK_TYPES = [
  { value: 'devoir',  label: 'Devoir' },
  { value: 'test',    label: 'Test',   reminder: true },
  { value: 'labo',    label: 'Labo' },
  { value: 'examen',  label: 'Examen', reminder: true },
  { value: 'projet',  label: 'Projet' },
  { value: 'autre',   label: 'Autre' },
];

export function getTaskType(v) { return TASK_TYPES.find(t => t.value === v) || TASK_TYPES[0]; }
// Tests / examens : simple rappel (rien à rendre, jamais « en retard »)
export function isReminderType(v) { return !!getTaskType(v).reminder; }
function getPriority(p) { return PRIORITIES.find(x => x.value === p) || PRIORITIES[1]; }

const LIBELLE = 'block text-ax-caption text-ax-fog mb-ax-half';

// Colonnes de la page Devoirs (les identifiants de type en base ne changent pas)
const COLONNES = [
  { id: 'tests',   titre: 'Tests',   types: ['test', 'examen'] },
  { id: 'devoirs', titre: 'Devoirs', types: ['devoir', 'projet', 'autre'] },
  { id: 'labos',   titre: 'Labos',   types: ['labo'] },
];

const ACTION_CARTE = 'min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper';

// Une échéance : case ronde (cochée ou non), titre, notes, tags, date ; actions sur une ligne à part,
// à droite, pour laisser toute la largeur au titre (colonnes étroites, téléphone).
function CarteTache({ task, now, typeVisible, onToggle, onModifier, onSupprimer }) {
  const prio    = getPriority(task.priority);
  const tType   = getTaskType(task.task_type);
  const overdue = task.due_date && !task.completed && !tType.reminder && isPast(parseISO(task.due_date));
  const minutes = task.due_date ? differenceInMinutes(parseISO(task.due_date), now) : null;
  const bientot = !task.completed && minutes !== null && minutes >= 0 && minutes < 48 * 60;
  return (
    <li className={`flex items-start gap-ax-1 bg-ax-graphite rounded-ax-sm border-l-ax-bar py-ax-1 pr-ax-2
        ${overdue || bientot ? 'border-l-ax-alerte' : 'border-l-transparent'}`}>
      <button type="button" onClick={() => onToggle(task.id)}
        aria-label={task.completed ? `Marquer « ${task.title} » comme à faire` : `Marquer « ${task.title} » comme fait`}
        className={`min-w-ax-touch min-h-ax-touch flex-shrink-0 flex items-center justify-center transition-colors duration-ax-fast ${task.completed ? 'text-ax-ok' : 'text-ax-pewter hover:text-ax-ember'}`}>
        {task.completed ? <CheckCircle2 aria-hidden="true" size={22} /> : <Circle aria-hidden="true" size={22} />}
      </button>
      <div className="flex-1 min-w-0 flex flex-col gap-ax-half pt-ax-1">
        {(task.subject || typeVisible) && (
          <Matiere matiere={task.subject} type={typeVisible ? tType.label : null}
            className={task.completed ? 'opacity-60' : ''} />
        )}
        <p className={`text-ax-body break-words ${task.completed ? 'line-through text-ax-steel' : 'text-ax-paper'}`}>{task.title}</p>
        {task.description && <p className="text-ax-caption text-ax-fog line-clamp-2 break-words">{task.description}</p>}
        <Tag>Priorité {prio.label.toLowerCase()}</Tag>
        {task.due_date && (
          <span className={`text-ax-caption ${overdue ? 'text-ax-paper font-bold' : 'text-ax-fog'}`}>
            {overdue && <Etat etat="urgent" libelle="En retard" />}
            {!overdue && tType.reminder && <Etat etat="rappel" />}
            {!overdue && !tType.reminder && bientot && <Etat etat="urgent" libelle="Moins de 48 h" />}
            {' '}{format(parseISO(task.due_date), 'EEE d MMM · HH:mm', { locale: fr })}{overdue && ' · en retard'}
          </span>
        )}
        <div className="flex justify-end gap-ax-3 -mt-ax-1">
          <button type="button" onClick={onModifier} className={ACTION_CARTE}>Modifier</button>
          <button type="button" onClick={() => onSupprimer(task.id)} className={ACTION_CARTE}>Supprimer</button>
        </div>
      </div>
    </li>
  );
}

// ─── Mini calendrier avec cours du jour ─────────────────────────────────────
function SmartDatePicker({ value, onChange, subject = '', reminder = false }) {
  const selectedDate = value ? parseISO(value) : null;
  const [month, setMonth]           = useState(selectedDate || new Date());
  const [dayEvents, setDayEvents]   = useState([]);
  const [loadingEvt, setLoadingEvt] = useState(false);
  const [monthEvents, setMonthEvents] = useState([]);

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end:   endOfWeek(endOfMonth(month),     { weekStartsOn: 1 }),
  });

  // Charger tous les événements du mois visible pour la mise en évidence
  const rangeKey = format(month, 'yyyy-MM');
  useEffect(() => {
    const s = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const e = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    s.setHours(0, 0, 0, 0);
    e.setHours(23, 59, 59, 999);
    getEvents({ start: s.toISOString(), end: e.toISOString() })
      .then(r => setMonthEvents(r.data))
      .catch(() => setMonthEvents([]));
  }, [rangeKey]);

  // Jours qui ont un cours pour la branche sélectionnée
  const daysWithSubjectCourse = useMemo(() => {
    if (!subject) return new Set();
    const s = subject.toLowerCase();
    return new Set(
      monthEvents
        .filter(ev =>
          ev.title.toLowerCase().includes(s) ||
          (ev.subject && ev.subject.toLowerCase().includes(s))
        )
        .map(ev => format(parseISO(ev.start_date), 'yyyy-MM-dd'))
    );
  }, [monthEvents, subject]);

  useEffect(() => {
    if (!selectedDate) { setDayEvents([]); return; }
    setLoadingEvt(true);
    const s = new Date(selectedDate); s.setHours(0, 0, 0, 0);
    const e = new Date(selectedDate); e.setHours(23, 59, 59, 999);
    getEvents({ start: s.toISOString(), end: e.toISOString() })
      .then(r => setDayEvents(r.data.sort((a, b) => new Date(a.start_date) - new Date(b.start_date))))
      .catch(() => setDayEvents([]))
      .finally(() => setLoadingEvt(false));
  }, [value ? value.slice(0, 10) : null]);

  const selectDay = (day) => {
    const time = selectedDate ? format(selectedDate, 'HH:mm') : '08:00';
    const d = format(day, 'yyyy-MM-dd') + 'T' + time;
    onChange(d);
    if (!isSameMonth(day, month)) setMonth(day);
  };

  const selectCourse = (ev) => {
    onChange(format(parseISO(ev.start_date), "yyyy-MM-dd'T'HH:mm"));
  };

  const setTime = (hhmm) => {
    const base = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
    onChange(base + 'T' + hhmm);
  };

  return (
    <div className="flex flex-col gap-ax-2">
      {/* Calendrier */}
      <div className="bg-ax-graphite border border-ax-iron rounded-ax-sm">
        <div className="flex items-center justify-between border-b border-ax-iron">
          <button type="button" onClick={() => setMonth(m => subMonths(m, 1))} className="btn-ghost" aria-label="Mois précédent">Préc.</button>
          <span className="text-ax-body font-bold first-letter:uppercase">{format(month, 'MMMM yyyy', { locale: fr })}</span>
          <button type="button" onClick={() => setMonth(m => addMonths(m, 1))} className="btn-ghost" aria-label="Mois suivant">Suiv.</button>
        </div>
        <div className="grid grid-cols-7 border-b border-ax-iron">
          {['L','M','M','J','V','S','D'].map((d, i) => (
            <div key={i} className="py-ax-half text-center text-ax-caption text-ax-steel">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 p-ax-half gap-ax-half">
          {days.map((day, i) => {
            const isSel      = selectedDate && isSameDay(day, selectedDate);
            const inMonth    = isSameMonth(day, month);
            const hasCourse  = daysWithSubjectCourse.has(format(day, 'yyyy-MM-dd'));
            return (
              <button type="button" key={i} onClick={() => selectDay(day)}
                aria-pressed={!!isSel}
                aria-label={`${format(day, 'EEEE d MMMM', { locale: fr })}${hasCourse ? ', cours de la matière' : ''}`}
                className={`min-h-ax-touch flex flex-col items-center justify-center text-ax-caption rounded-ax-sm transition-colors duration-ax-fast
                  ${isSel ? 'bg-ax-paper text-ax-void font-bold' : ''}
                  ${!isSel && isToday(day) ? 'text-ax-paper font-bold underline underline-offset-4' : ''}
                  ${!isSel && inMonth && !isToday(day) ? 'text-ax-chalk hover:bg-ax-iron' : ''}
                  ${!isSel && !inMonth ? 'text-ax-pewter' : ''}`}>
                <span>{format(day, 'd')}</span>
                <span aria-hidden="true" className="leading-none">{hasCourse ? '·' : ' '}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Heure */}
      {selectedDate && (
        <div className="flex items-center gap-ax-2 px-ax-2 bg-ax-graphite border border-ax-iron rounded-ax-sm">
          <label htmlFor="heure-echeance" className="text-ax-caption text-ax-fog flex-shrink-0">{reminder ? 'Heure' : 'Heure limite'}</label>
          <input id="heure-echeance" type="time" value={value ? value.slice(11, 16) : '08:00'}
            onChange={e => setTime(e.target.value)}
            className="bg-transparent border-0 text-ax-body text-ax-paper min-h-ax-touch focus:outline-none flex-1 cursor-pointer" />
        </div>
      )}

      {/* Cours du jour */}
      {selectedDate && (
        <div className="flex flex-col gap-ax-1">
          <p className="text-ax-caption text-ax-steel">
            Cours le {format(selectedDate, 'EEEE d MMM', { locale: fr })}
          </p>
          {loadingEvt ? (
            <p className="text-ax-caption text-ax-steel">Chargement…</p>
          ) : dayEvents.length === 0 ? (
            <p className="text-ax-caption text-ax-steel">Aucun cours importé ce jour.</p>
          ) : (
            <div className="flex flex-col gap-ax-half">
              {dayEvents.map(ev => (
                <button type="button" key={ev.id} onClick={() => selectCourse(ev)}
                  className="w-full flex items-center gap-ax-2 px-ax-2 py-ax-1 rounded-ax-sm border border-ax-iron hover:border-ax-slate bg-ax-carbon transition-colors duration-ax-fast text-left">
                  <div className="flex-1 min-w-0">
                    <p className="text-ax-body text-ax-paper truncate">{ev.title}</p>
                    <p className="text-ax-caption text-ax-steel">
                      {format(parseISO(ev.start_date), 'HH:mm')}–{format(parseISO(ev.end_date), 'HH:mm')}
                      {ev.location && <> · {ev.location}</>}
                    </p>
                  </div>
                  <span className="text-ax-caption text-ax-fog whitespace-nowrap">Caler sur {format(parseISO(ev.start_date), 'HH:mm')}</span>
                </button>
              ))}
              <p className="text-ax-caption text-ax-steel">
                Choisir un cours pour {reminder ? "caler l'heure" : "définir l'heure limite"} sur son début.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Formulaire tâche ────────────────────────────────────────────────────────
function TaskForm({ initial = {}, onSave, onCancel }) {
  const [form, setForm] = useState({
    title:       initial.title       || '',
    description: initial.description || '',
    // Convertir ISO UTC → heure locale (évite le décalage de −1h à l'édition)
    due_date:    initial.due_date    ? format(parseISO(initial.due_date), "yyyy-MM-dd'T'HH:mm") : '',
    priority:    initial.priority    || 'medium',
    subject:     initial.subject     || '',
    task_type:   initial.task_type   || 'devoir',
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const tType = getTaskType(form.task_type);

  return (
    <div className="flex flex-col gap-ax-3">
      {/* Type */}
      <fieldset>
        <legend className={LIBELLE}>Type d'évaluation</legend>
        <div className="grid grid-cols-3 gap-ax-1">
          {TASK_TYPES.map(({ value, label }) => (
            <button type="button" key={value} onClick={() => set('task_type', value)} aria-pressed={form.task_type === value}
              className={`min-h-ax-touch px-ax-2 rounded-ax-sm border text-ax-body transition-colors duration-ax-fast
                ${form.task_type === value ? 'border-ax-paper text-ax-paper font-bold' : 'border-ax-slate text-ax-fog hover:text-ax-paper'}`}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Titre + matière + priorité */}
      <div className="flex flex-col gap-ax-2">
        <div>
          <label htmlFor="tache-titre" className={LIBELLE}>Titre</label>
          <input id="tache-titre" className="input" value={form.title} onChange={e => set('title', e.target.value)}
            placeholder={`Ex : ${tType.label} chapitre 4`} autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-ax-2">
          <div>
            <label htmlFor="tache-matiere" className={LIBELLE}>Matière</label>
            <select id="tache-matiere" className="input" value={form.subject} onChange={e => set('subject', e.target.value)}>
              <option value="">— Aucune —</option>
              <SubjectOptions current={form.subject} />
            </select>
          </div>
          <div>
            <label htmlFor="tache-priorite" className={LIBELLE}>Priorité</label>
            <select id="tache-priorite" className="input" value={form.priority} onChange={e => set('priority', e.target.value)}>
              {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Date & heure */}
      <div>
        <p className={LIBELLE}>{tType.reminder ? 'Date et heure' : 'Date et heure limite'}</p>
        <SmartDatePicker value={form.due_date} onChange={v => set('due_date', v)} subject={form.subject} reminder={!!tType.reminder} />
      </div>

      {/* Notes */}
      <div>
        <label htmlFor="tache-notes" className={LIBELLE}>Notes</label>
        <textarea id="tache-notes" className="input resize-none" rows={2} value={form.description}
          onChange={e => set('description', e.target.value)}
          placeholder="Chapitres, ressources, remarques…" />
      </div>

      {/* Résumé */}
      {form.due_date && (
        <p className="text-ax-caption text-ax-fog border-l-ax-bar border-l-ax-iron pl-ax-2">
          {tType.reminder && <Etat etat="rappel" />} <span className="text-ax-paper font-bold">{tType.label}</span>
          {form.subject && <> · {form.subject}</>}
          {' · '}{tType.reminder ? 'le' : 'à rendre le'} {format(parseISO(form.due_date), "d MMM 'à' HH:mm", { locale: fr })}
        </p>
      )}

      <div className="flex gap-ax-1 justify-end pt-ax-2 border-t border-ax-iron">
        <button type="button" onClick={onCancel} className="btn-ghost">Annuler</button>
        <button type="button" onClick={() => onSave(form)} className="btn-primary">Enregistrer</button>
      </div>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function Tasks() {
  const { addToast } = useStore();
  const [tasks, setTasks]     = useState([]);
  const [filter, setFilter]   = useState({ subject: '', priority: '', completed: 'false', task_type: '' });
  const [modal, setModal]     = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchTasks = useCallback(() => {
    // Matière et type filtrés ici (pas par l'API) : les compteurs gardent toutes les matières
    getTasks({ completed: filter.completed }).then(r => setTasks(r.data)).finally(() => setLoading(false));
  }, [filter.completed]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  const handleSave = async (form) => {
    try {
      const payload = { ...form, due_date: form.due_date ? new Date(form.due_date).toISOString() : null };
      if (editing) {
        await updateTask(editing.id, { ...payload, completed: editing.completed });
        addToast('Devoir mis à jour');
      } else {
        await createTask(payload);
        addToast('Devoir ajouté');
      }
      setModal(false); setEditing(null); fetchTasks();
    } catch { addToast('Erreur', 'error'); }
  };

  const handleToggle = async (id) => { await toggleTask(id); fetchTasks(); };
  const handleDelete = async (id) => {
    if (!confirm('Supprimer ?')) return;
    await deleteTask(id); addToast('Supprimé'); fetchTasks();
  };

  const filtered = tasks.filter(t =>
    (!filter.subject   || t.subject   === filter.subject) &&
    (!filter.priority  || t.priority  === filter.priority) &&
    (!filter.task_type || t.task_type === filter.task_type)
  );

  // Trois colonnes : Tests (tests, examens), Devoirs (devoirs, projets, autres), Labos.
  // Dans chaque colonne, l'échéance la plus proche d'abord (sans date à la fin).
  const parEcheance = (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999');
  const colonnes = COLONNES.map((c) => ({
    ...c,
    taches: filtered.filter((t) => c.types.includes(t.task_type || 'devoir')).sort(parEcheance),
  })).filter((c) => !filter.task_type || c.types.includes(filter.task_type));
  const now = new Date();

  // Matières des échéances affichées (sans tenir compte du filtre matière, pour pouvoir en changer)
  const matieres = useMemo(() => {
    const parNom = new Map();
    tasks.forEach((t) => {
      if (!t.subject) return;
      const m = parNom.get(t.subject) || { nom: t.subject, total: 0, types: {} };
      m.total += 1;
      const libelle = getTaskType(t.task_type).label.toLowerCase();
      m.types[libelle] = (m.types[libelle] || 0) + 1;
      parNom.set(t.subject, m);
    });
    return [...parNom.values()]
      .map((m) => ({ ...m, detail: Object.entries(m.types).map(([l, n]) => `${n} ${l}${n > 1 ? 's' : ''}`).join(', ') }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }, [tasks]);

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <div className="flex items-end justify-between gap-ax-2">
        <div className="flex flex-col gap-ax-half">
          <Tag>Cours</Tag>
          <h1 className="text-ax-heading-lg">Devoirs & Évaluations</h1>
        </div>
        <button type="button" onClick={() => { setEditing(null); setModal(true); }} className="btn-primary">Nouveau</button>
      </div>

      {/* Compteurs par type (filtre) */}
      <div className="flex gap-ax-1 flex-wrap" role="group" aria-label="Filtrer par type">
        {TASK_TYPES.map(({ value, label }) => {
          const count = tasks.filter(t => (t.task_type || 'devoir') === value && !t.completed).length;
          if (count === 0) return null;
          const actif = filter.task_type === value;
          return (
            <button type="button" key={value} aria-pressed={actif}
              onClick={() => setFilter(f => ({ ...f, task_type: f.task_type === value ? '' : value }))}
              className={`min-h-ax-touch px-ax-2 rounded-ax-sm border text-ax-caption transition-colors duration-ax-fast
                ${actif ? 'border-ax-paper text-ax-paper font-bold' : 'border-ax-iron text-ax-fog hover:border-ax-slate'}`}>
              {count} {label}{count > 1 ? 's' : ''}
            </button>
          );
        })}
      </div>

      {/* Compteurs par matière (filtre) : quelle branche a un test, un devoir, un labo */}
      {matieres.length > 1 && (
        <div className="flex gap-ax-1 flex-wrap" role="group" aria-label="Filtrer par matière">
          {matieres.map(({ nom, total, detail }) => {
            const actif = filter.subject === nom;
            return (
              <button type="button" key={nom} aria-pressed={actif} title={detail}
                onClick={() => setFilter(f => ({ ...f, subject: f.subject === nom ? '' : nom }))}
                className={`min-h-ax-touch px-ax-2 rounded-ax-sm border text-ax-caption transition-colors duration-ax-fast
                  ${actif ? 'border-ax-paper text-ax-paper' : 'border-ax-iron text-ax-fog hover:border-ax-slate'}`}>
                <span className="font-bold text-ax-paper">{nom}</span> {total}
                <span className="ax-sr-only">, {detail}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filtres — téléphone : état sur toute la largeur, puis matière et priorité côte à côte */}
      <div className="flex flex-col md:flex-row md:items-end gap-ax-2 bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-2">
        <div className="grid grid-cols-3 border border-ax-slate rounded-ax-sm md:w-max" role="group" aria-label="État">
          {[['false', 'En cours'], ['true', 'Terminés'], ['', 'Tous']].map(([v, l]) => (
            <button type="button" key={v} aria-pressed={filter.completed === v} onClick={() => setFilter(f => ({ ...f, completed: v }))}
              className={`min-h-ax-touch px-ax-2 text-ax-caption whitespace-nowrap transition-colors duration-ax-fast
                ${filter.completed === v ? 'bg-ax-paper text-ax-void font-bold' : 'text-ax-fog hover:text-ax-paper'}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-ax-2 md:flex-1 md:max-w-xl">
          <div className="flex flex-col gap-ax-half min-w-0">
            <label className="text-ax-caption text-ax-fog" htmlFor="filtre-matiere">Matière</label>
            <select id="filtre-matiere" className="input min-h-ax-touch"
              value={filter.subject} onChange={e => setFilter(f => ({ ...f, subject: e.target.value }))}>
              <option value="">Toutes</option>
              <SubjectOptions />
            </select>
          </div>
          <div className="flex flex-col gap-ax-half min-w-0">
            <label className="text-ax-caption text-ax-fog" htmlFor="filtre-priorite">Priorité</label>
            <select id="filtre-priorite" className="input min-h-ax-touch"
              value={filter.priority} onChange={e => setFilter(f => ({ ...f, priority: e.target.value }))}>
              <option value="">Toutes</option>
              {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Liste : trois colonnes sur grand écran, l'une sous l'autre sur téléphone */}
      {loading ? (
        <p className="text-ax-body text-ax-steel">Chargement…</p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-start gap-ax-2 py-ax-4">
          <p className="text-ax-body text-ax-steel">Aucun devoir trouvé.</p>
          <button type="button" onClick={() => { setEditing(null); setModal(true); }} className="btn-secondaire">Ajouter</button>
        </div>
      ) : (
        <div className={`grid grid-cols-1 gap-ax-section lg:gap-ax-3 ${colonnes.length > 1 ? 'lg:grid-cols-3' : ''}`}>
          {colonnes.map((col) => (
            <section key={col.id} className="flex flex-col gap-ax-1 min-w-0" aria-labelledby={`col-${col.id}`}>
              <h2 id={`col-${col.id}`} className="text-ax-heading-sm border-b border-ax-iron pb-ax-half">
                {col.titre} <span className="text-ax-caption text-ax-steel">{col.taches.length}</span>
              </h2>
              {col.taches.length === 0 && <p className="text-ax-caption text-ax-steel">Rien pour l'instant.</p>}
              <ul className="flex flex-col gap-ax-1">
                {col.taches.map(task => (
                  <CarteTache key={task.id} task={task} now={now} typeVisible={col.types.length > 1}
                    onToggle={handleToggle} onModifier={() => { setEditing(task); setModal(true); }} onSupprimer={handleDelete} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Modal open={modal} onClose={() => { setModal(false); setEditing(null); }} size="lg"
        title={editing ? 'Modifier' : 'Nouveau devoir / évaluation'}>
        <TaskForm initial={editing || {}}
          onSave={handleSave} onCancel={() => { setModal(false); setEditing(null); }} />
      </Modal>
    </div>
  );
}
