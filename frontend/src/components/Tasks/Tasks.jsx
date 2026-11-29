import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  AlertCircle, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Circle, ClipboardList, Clock, Pencil, Plus, Trash2,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import Page, { MenuSecondaire, Vide } from '../app/Page';
import { Champ, Puce, Puces, Segment, SelectNatif } from '../app/Champs';
import { cn } from '@/lib/utils';

// Priorité et type sont des badges ; l'urgence (en retard, moins de 48 h) est signalée en orange.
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

// Colonnes de la page Devoirs (les identifiants de type en base ne changent pas)
const COLONNES = [
  { id: 'tests',   titre: 'Tests',   types: ['test', 'examen'] },
  { id: 'devoirs', titre: 'Devoirs', types: ['devoir', 'projet', 'autre'] },
  { id: 'labos',   titre: 'Labos',   types: ['labo'] },
];

// Une échéance : case ronde, matière, titre, notes, badges, date ; menu « ⋯ » (modifier, supprimer).
function CarteTache({ task, now, typeVisible, onToggle, onModifier, onSupprimer }) {
  const prio    = getPriority(task.priority);
  const tType   = getTaskType(task.task_type);
  const overdue = task.due_date && !task.completed && !tType.reminder && isPast(parseISO(task.due_date));
  const minutes = task.due_date ? differenceInMinutes(parseISO(task.due_date), now) : null;
  const bientot = !task.completed && minutes !== null && minutes >= 0 && minutes < 48 * 60;
  const urgent = overdue || bientot;
  return (
    <li className={cn('flex items-start gap-1 rounded-xl border bg-card p-2 pr-1 shadow-xs',
      urgent && 'border-warning/50')}>
      <button type="button" onClick={() => onToggle(task.id)}
        aria-label={task.completed ? `Marquer « ${task.title} » comme à faire` : `Marquer « ${task.title} » comme fait`}
        className={cn('size-10 shrink-0 flex items-center justify-center rounded-full transition-colors',
          task.completed ? 'text-success' : 'text-muted-foreground/60 hover:text-primary')}>
        {task.completed ? <CheckCircle2 aria-hidden="true" className="size-[22px]" /> : <Circle aria-hidden="true" className="size-[22px]" />}
      </button>
      <div className="flex-1 min-w-0 flex flex-col gap-1 py-2">
        {(task.subject || typeVisible) && (
          <p className={cn('text-xs text-muted-foreground', task.completed && 'opacity-60')}>
            {task.subject && <span className="font-semibold text-foreground/80">{task.subject}</span>}
            {task.subject && typeVisible && ' · '}
            {typeVisible && tType.label}
          </p>
        )}
        <p className={cn('text-[15px] leading-snug break-words', task.completed ? 'line-through text-muted-foreground' : 'font-medium')}>{task.title}</p>
        {task.description && <p className="text-sm text-muted-foreground line-clamp-2 break-words">{task.description}</p>}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {task.due_date && (
            <Badge variant="outline" className={cn('font-normal', urgent && 'border-warning/40 bg-warning-soft text-warning-foreground')}>
              {urgent ? <AlertCircle /> : tType.reminder ? <Clock /> : <CalendarClock />}
              {format(parseISO(task.due_date), 'EEE d MMM, HH:mm', { locale: fr })}
              {overdue && ' · en retard'}
            </Badge>
          )}
          {task.priority === 'high' && <Badge variant="secondary">Priorité haute</Badge>}
          {task.priority === 'low' && <Badge variant="secondary" className="text-muted-foreground">Priorité {prio.label.toLowerCase()}</Badge>}
        </div>
      </div>
      <MenuSecondaire discret libelle={`Actions pour « ${task.title} »`} items={[
        { libelle: 'Modifier', icone: Pencil, onClick: onModifier },
        { libelle: 'Supprimer', icone: Trash2, onClick: () => onSupprimer(task.id), destructif: true },
      ]} />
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
    <div className="flex flex-col gap-3">
      {/* Calendrier */}
      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between p-1">
          <Button type="button" variant="ghost" size="icon" onClick={() => setMonth(m => subMonths(m, 1))} aria-label="Mois précédent"><ChevronLeft /></Button>
          <span className="text-sm font-semibold first-letter:uppercase">{format(month, 'MMMM yyyy', { locale: fr })}</span>
          <Button type="button" variant="ghost" size="icon" onClick={() => setMonth(m => addMonths(m, 1))} aria-label="Mois suivant"><ChevronRight /></Button>
        </div>
        <div className="grid grid-cols-7">
          {['L','M','M','J','V','S','D'].map((d, i) => (
            <div key={i} className="py-1 text-center text-xs text-muted-foreground">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 p-1 gap-0.5">
          {days.map((day, i) => {
            const isSel      = selectedDate && isSameDay(day, selectedDate);
            const inMonth    = isSameMonth(day, month);
            const hasCourse  = daysWithSubjectCourse.has(format(day, 'yyyy-MM-dd'));
            return (
              <button type="button" key={i} onClick={() => selectDay(day)}
                aria-pressed={!!isSel}
                aria-label={`${format(day, 'EEEE d MMMM', { locale: fr })}${hasCourse ? ', cours de la matière' : ''}`}
                className={cn('h-10 flex flex-col items-center justify-center gap-0.5 text-sm rounded-md transition-colors',
                  isSel ? 'bg-primary text-primary-foreground font-semibold'
                    : isToday(day) ? 'text-primary font-semibold hover:bg-accent'
                    : inMonth ? 'hover:bg-accent' : 'text-muted-foreground/50')}>
                <span className="leading-none">{format(day, 'd')}</span>
                <span aria-hidden="true" className={cn('size-1 rounded-full', hasCourse ? (isSel ? 'bg-primary-foreground' : 'bg-primary') : 'bg-transparent')} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Heure */}
      {selectedDate && (
        <Champ libelle={reminder ? 'Heure' : 'Heure limite'}>
          <Input type="time" value={value ? value.slice(11, 16) : '08:00'} onChange={e => setTime(e.target.value)} className="w-36" />
        </Champ>
      )}

      {/* Cours du jour */}
      {selectedDate && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground first-letter:uppercase">
            Cours le {format(selectedDate, 'EEEE d MMM', { locale: fr })}
          </p>
          {loadingEvt ? (
            <Skeleton className="h-12 w-full" />
          ) : dayEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun cours importé ce jour.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {dayEvents.map(ev => (
                <button type="button" key={ev.id} onClick={() => selectCourse(ev)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg border bg-card hover:bg-accent transition-colors text-left">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{ev.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(parseISO(ev.start_date), 'HH:mm')}–{format(parseISO(ev.end_date), 'HH:mm')}
                      {ev.location && <> · {ev.location}</>}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-primary whitespace-nowrap">Caler sur {format(parseISO(ev.start_date), 'HH:mm')}</span>
                </button>
              ))}
              <p className="text-xs text-muted-foreground">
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
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (form.title.trim()) onSave(form); }}>
      {/* Type */}
      <fieldset>
        <legend className="text-sm font-medium mb-2">Type</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {TASK_TYPES.map(({ value, label }) => (
            <button type="button" key={value} onClick={() => set('task_type', value)} aria-pressed={form.task_type === value}
              className={cn('h-10 px-2 rounded-md border text-sm font-medium transition-colors',
                form.task_type === value ? 'border-primary bg-primary-soft text-primary-soft-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Titre + matière + priorité */}
      <Champ libelle="Titre">
        <Input value={form.title} onChange={e => set('title', e.target.value)} placeholder={`Ex. ${tType.label} chapitre 4`} autoFocus />
      </Champ>
      <div className="grid grid-cols-2 gap-3">
        <Champ libelle="Matière">
          <SelectNatif value={form.subject} onChange={e => set('subject', e.target.value)}>
            <option value="">Aucune</option>
            <SubjectOptions current={form.subject} />
          </SelectNatif>
        </Champ>
        <Champ libelle="Priorité">
          <SelectNatif value={form.priority} onChange={e => set('priority', e.target.value)}>
            {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </SelectNatif>
        </Champ>
      </div>

      {/* Date & heure */}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{tType.reminder ? 'Date et heure' : 'Date et heure limite'}</p>
        <SmartDatePicker value={form.due_date} onChange={v => set('due_date', v)} subject={form.subject} reminder={!!tType.reminder} />
      </div>

      {/* Notes */}
      <Champ libelle="Notes">
        <Textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)}
          placeholder="Chapitres, ressources, remarques…" />
      </Champ>

      {/* Résumé */}
      {form.due_date && (
        <p className="text-sm text-muted-foreground rounded-lg bg-muted px-3 py-2">
          <span className="font-medium text-foreground">{tType.label}</span>
          {form.subject && <> · {form.subject}</>}
          {' · '}{tType.reminder ? 'le' : 'à rendre le'} {format(parseISO(form.due_date), "d MMM 'à' HH:mm", { locale: fr })}
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>
        <Button type="submit" disabled={!form.title.trim()}>Enregistrer</Button>
      </div>
    </form>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function Tasks() {
  const { addToast, creationDemandee, setCreationDemandee } = useStore();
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

  // « Nouveau devoir » demandé depuis une autre page
  useEffect(() => {
    if (creationDemandee === 'tasks') { setEditing(null); setModal(true); setCreationDemandee(null); }
  }, [creationDemandee, setCreationDemandee]);

  const ouvrir = (t = null) => { setEditing(t); setModal(true); };
  const fermer = () => { setModal(false); setEditing(null); };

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
      fermer(); fetchTasks();
    } catch { addToast("Impossible d'enregistrer le devoir", 'error'); }
  };

  const handleToggle = async (id) => { await toggleTask(id); fetchTasks(); };
  const handleDelete = async (id) => {
    if (!confirm('Supprimer ce devoir ?')) return;
    await deleteTask(id); addToast('Devoir supprimé'); fetchTasks();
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

  // Matières présentes (sans tenir compte du filtre matière, pour pouvoir en changer)
  const matieres = useMemo(() => {
    const parNom = new Map();
    tasks.forEach((t) => { if (t.subject) parNom.set(t.subject, (parNom.get(t.subject) || 0) + 1); });
    return [...parNom.entries()].map(([nom, total]) => ({ nom, total })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }, [tasks]);

  const types = TASK_TYPES.map(({ value, label }) => ({
    value, label, count: tasks.filter(t => (t.task_type || 'devoir') === value).length,
  })).filter((t) => t.count > 0);

  return (
    <Page titre="Devoirs et évaluations" large
      action={{ libelle: 'Nouveau devoir', icone: Plus, onClick: () => ouvrir() }}
      outils={(
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <Segment libelle="État" className="w-full sm:w-auto" valeur={filter.completed}
              onChange={(v) => setFilter(f => ({ ...f, completed: v }))}
              options={[{ valeur: 'false', libelle: 'En cours' }, { valeur: 'true', libelle: 'Terminés' }, { valeur: '', libelle: 'Tous' }]} />
            <div className="grid grid-cols-2 gap-2 sm:flex sm:ml-auto">
              <SelectNatif aria-label="Filtrer par matière" className="sm:w-48" value={filter.subject}
                onChange={e => setFilter(f => ({ ...f, subject: e.target.value }))}>
                <option value="">Toutes les matières</option>
                {filter.subject && !matieres.some(m => m.nom === filter.subject) && <option value={filter.subject}>{filter.subject}</option>}
                {matieres.map(({ nom, total }) => <option key={nom} value={nom}>{nom} ({total})</option>)}
              </SelectNatif>
              <SelectNatif aria-label="Filtrer par priorité" className="sm:w-40" value={filter.priority}
                onChange={e => setFilter(f => ({ ...f, priority: e.target.value }))}>
                <option value="">Toutes priorités</option>
                {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </SelectNatif>
            </div>
          </div>
          {types.length > 1 && (
            <Puces libelle="Filtrer par type">
              <Puce actif={!filter.task_type} onClick={() => setFilter(f => ({ ...f, task_type: '' }))}>Tout</Puce>
              {types.map(({ value, label, count }) => (
                <Puce key={value} actif={filter.task_type === value}
                  onClick={() => setFilter(f => ({ ...f, task_type: f.task_type === value ? '' : value }))}>
                  {label}<span className="opacity-60 tabular-nums">{count}</span>
                </Puce>
              ))}
            </Puces>
          )}
        </div>
      )}>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : filtered.length === 0 ? (
        <Vide icone={ClipboardList} titre="Aucun devoir">
          {filter.completed === 'false' && !filter.subject && !filter.priority && !filter.task_type
            ? 'Rien à faire pour le moment.' : 'Aucun devoir ne correspond aux filtres.'}
        </Vide>
      ) : (
        <div className={cn('grid grid-cols-1 gap-8 lg:gap-5', colonnes.length > 1 && 'lg:grid-cols-3')}>
          {colonnes.map((col) => (
            <section key={col.id} className="flex flex-col gap-2 min-w-0" aria-labelledby={`col-${col.id}`}>
              <h2 id={`col-${col.id}`} className="flex items-center gap-2 text-sm font-semibold text-muted-foreground px-1">
                {col.titre}<Badge variant="secondary" className="tabular-nums">{col.taches.length}</Badge>
              </h2>
              {col.taches.length === 0 && <p className="text-sm text-muted-foreground px-1">Rien pour l'instant.</p>}
              <ul className="flex flex-col gap-2">
                {col.taches.map(task => (
                  <CarteTache key={task.id} task={task} now={now} typeVisible={col.types.length > 1}
                    onToggle={handleToggle} onModifier={() => ouvrir(task)} onSupprimer={handleDelete} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Modal open={modal} onClose={fermer} size="lg" title={editing ? 'Modifier le devoir' : 'Nouveau devoir'}>
        <TaskForm key={editing?.id || 'nouveau'} initial={editing || {}} onSave={handleSave} onCancel={fermer} />
      </Modal>
    </Page>
  );
}
