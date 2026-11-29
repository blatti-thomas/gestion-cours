import { CheckCircle2, Clock, Circle, Eye, EyeOff } from 'lucide-react';
import React, { useEffect, useState, useCallback } from 'react';
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isToday, isSameDay, parseISO,
  addMonths, subMonths, addDays, differenceInMinutes,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  getEvents, createEvent, updateEvent, deleteEvent,
  getCalendars, createCalendar, updateCalendar, deleteCalendar,
  importICS, exportICS, getImportSessions, deleteImportSession,
  getTasks,
} from '../../utils/api';
import useStore from '../../store/useStore';
import Modal from '../Modal';
import SubjectOptions from '../SubjectOptions';
import { getTaskType } from '../Tasks/Tasks';
import { Matiere, Tag } from '../../ui';

// Axiom : les couleurs des calendriers et des événements restent en base (champ « color »,
// renvoyé tel quel) mais ne sont plus affichées. Un calendrier se reconnaît à son nom.
const COULEUR_PAR_DEFAUT = '#6366f1';

const LIBELLE = 'block text-ax-caption text-ax-fog mb-ax-half';
const ACTION = 'min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper transition-colors duration-ax-fast';

// Icône d'une échéance dans le calendrier : coche (faite), horloge (rappel : test, examen), cercle (à rendre)
function symboleTache(t) {
  const p = { 'aria-hidden': true, size: 13, strokeWidth: 2.2, className: 'inline-block align-[-2px] shrink-0' };
  if (t.completed) return <CheckCircle2 {...p} className={`${p.className} text-ax-ok`} />;
  return getTaskType(t.task_type).reminder ? <Clock {...p} /> : <Circle {...p} />;
}
// Barre Ember : échéance à rendre en retard ou dans moins de 48 h (non faite)
function tachePrioritaire(t) {
  if (t.completed || !t.due_date) return false;
  const minutes = differenceInMinutes(parseISO(t.due_date), new Date());
  return minutes < 48 * 60 && (minutes >= 0 || !getTaskType(t.task_type).reminder);
}

// ─── Formulaire événement ───────────────────────────────────────────────────
function EventForm({ initial = {}, calendars, onSave, onCancel, isRecurringSeries = false }) {
  const [updateSeries, setUpdateSeries] = useState(false);
  const [form, setForm] = useState({
    title:       initial.title       || '',
    description: initial.description || '',
    // Convertir ISO UTC → heure locale (évite le décalage de −1h à l'édition)
    start_date:  initial.start_date  ? format(parseISO(initial.start_date), "yyyy-MM-dd'T'HH:mm") : '',
    end_date:    initial.end_date    ? format(parseISO(initial.end_date),   "yyyy-MM-dd'T'HH:mm") : '',
    color:       initial.color       || COULEUR_PAR_DEFAUT,   // conservée telle quelle, non affichée
    all_day:     initial.all_day     || false,
    subject:     initial.subject     || '',
    location:    initial.location    || '',
    calendar_id: initial.calendar_id || calendars[0]?.id || '',
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="flex flex-col gap-ax-2">
      <div>
        <label htmlFor="ev-titre" className={LIBELLE}>Titre</label>
        <input id="ev-titre" className="input" value={form.title} onChange={e => set('title', e.target.value)}
          placeholder="Ex : Cours de maths" autoFocus />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-ax-2">
        <div>
          <label htmlFor="ev-debut" className={LIBELLE}>Début</label>
          <input id="ev-debut" className="input" type="datetime-local" value={form.start_date}
            onChange={e => set('start_date', e.target.value)} />
        </div>
        <div>
          <label htmlFor="ev-fin" className={LIBELLE}>Fin</label>
          <input id="ev-fin" className="input" type="datetime-local" value={form.end_date}
            onChange={e => set('end_date', e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-ax-2">
        <div>
          <label htmlFor="ev-calendrier" className={LIBELLE}>Calendrier</label>
          <select id="ev-calendrier" className="input" value={form.calendar_id} onChange={e => set('calendar_id', e.target.value)}>
            {calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ev-matiere" className={LIBELLE}>Matière</label>
          <select id="ev-matiere" className="input" value={form.subject} onChange={e => set('subject', e.target.value)}>
            <option value="">— Aucune —</option>
            <SubjectOptions current={form.subject} />
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="ev-lieu" className={LIBELLE}>Lieu</label>
        <input id="ev-lieu" className="input" value={form.location} onChange={e => set('location', e.target.value)}
          placeholder="Ex : salle B03" />
      </div>
      <div>
        <label htmlFor="ev-description" className={LIBELLE}>Description</label>
        <textarea id="ev-description" className="input resize-none" rows={2} value={form.description}
          onChange={e => set('description', e.target.value)} />
      </div>
      <label className="flex items-center gap-ax-1 min-h-ax-touch">
        <input type="checkbox" checked={form.all_day}
          onChange={e => set('all_day', e.target.checked)} className="w-ax-2 h-ax-2 accent-ax-paper" />
        <span className="text-ax-body">Journée entière</span>
      </label>
      {isRecurringSeries && (
        <label className="flex items-center gap-ax-1 min-h-ax-touch px-ax-2 border border-ax-slate rounded-ax-sm">
          <input type="checkbox" checked={updateSeries}
            onChange={e => setUpdateSeries(e.target.checked)} className="w-ax-2 h-ax-2 accent-ax-paper" />
          <span className="text-ax-body">Appliquer à toutes les occurrences de la série</span>
        </label>
      )}
      <div className="flex gap-ax-1 pt-ax-1 justify-end">
        <button type="button" onClick={onCancel} className="btn-ghost">Annuler</button>
        <button type="button" onClick={() => onSave({ ...form, update_series: updateSeries })} className="btn-primary">Enregistrer</button>
      </div>
    </div>
  );
}

// ─── Gestion calendriers ────────────────────────────────────────────────────
function CalendarManager({ calendars, onRefresh, addToast }) {
  const [creating, setCreating] = useState(false);
  const [newCal, setNewCal]     = useState({ name: '', color: COULEUR_PAR_DEFAUT });
  const [sessions, setSessions] = useState({});
  const [openSess, setOpenSess] = useState(null);

  const handleCreate = async () => {
    if (!newCal.name.trim()) return;
    await createCalendar(newCal);
    setCreating(false); setNewCal({ name: '', color: COULEUR_PAR_DEFAUT });
    onRefresh(); addToast('Calendrier créé');
  };

  const handleDelete = async (cal) => {
    if (!confirm(`Supprimer "${cal.name}" et TOUS ses événements ?`)) return;
    await deleteCalendar(cal.id);
    onRefresh(); addToast('Calendrier supprimé');
  };

  const loadSessions = async (calId) => {
    if (openSess === calId) { setOpenSess(null); return; }
    const res = await getImportSessions(calId);
    setSessions(s => ({ ...s, [calId]: res.data }));
    setOpenSess(calId);
  };

  const handleDeleteSession = async (calId, sessionId, filename) => {
    if (!confirm(`Supprimer l'import "${filename}" et tous ses événements ?`)) return;
    await deleteImportSession(calId, sessionId);
    const res = await getImportSessions(calId);
    setSessions(s => ({ ...s, [calId]: res.data }));
    onRefresh(); addToast('Import supprimé');
  };

  return (
    <div className="flex flex-col gap-ax-1">
      {calendars.map(cal => (
        <div key={cal.id} className="border border-ax-iron rounded-ax-sm">
          <div className="flex items-center gap-ax-2 px-ax-2 bg-ax-graphite">
            <div className="flex-1 min-w-0 py-ax-1">
              <p className="text-ax-body text-ax-paper">{cal.name}</p>
              <p className="text-ax-caption text-ax-steel">{cal.event_count} événement(s)</p>
            </div>
            {cal.session_count > 0 && (
              <button type="button" onClick={() => loadSessions(cal.id)} className={ACTION} aria-expanded={openSess === cal.id}>
                {openSess === cal.id ? 'Fermer' : `Imports (${cal.session_count})`}
              </button>
            )}
            <button type="button" onClick={() => handleDelete(cal)} className={ACTION}>Supprimer</button>
          </div>

          {openSess === cal.id && sessions[cal.id] && (
            <div className="border-t border-ax-iron p-ax-2 flex flex-col gap-ax-1">
              <p className="text-ax-caption text-ax-steel">Imports</p>
              {sessions[cal.id].length === 0
                ? <p className="text-ax-caption text-ax-steel">Aucun import.</p>
                : sessions[cal.id].map(s => (
                  <div key={s.id} className="flex items-center gap-ax-2 border-b border-ax-iron last:border-0">
                    <div className="flex-1 min-w-0 py-ax-half">
                      <p className="text-ax-caption text-ax-paper truncate">{s.filename}</p>
                      <p className="text-ax-caption text-ax-steel">
                        {s.imported_count} événements · {format(parseISO(s.created_at), 'd MMM yyyy HH:mm', { locale: fr })}
                      </p>
                    </div>
                    <button type="button" onClick={() => handleDeleteSession(cal.id, s.id, s.filename)} className={ACTION}>
                      Supprimer l'import
                    </button>
                  </div>
                ))
              }
            </div>
          )}
        </div>
      ))}

      {creating ? (
        <div className="flex flex-col sm:flex-row gap-ax-1 border border-ax-slate rounded-ax-sm p-ax-1">
          <label htmlFor="nouveau-calendrier" className="ax-sr-only">Nom du calendrier</label>
          <input id="nouveau-calendrier" className="input flex-1" placeholder="Nom du calendrier" autoFocus
            value={newCal.name} onChange={e => setNewCal(n => ({ ...n, name: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleCreate()} />
          <button type="button" onClick={handleCreate} className="btn-secondaire">Créer</button>
          <button type="button" onClick={() => setCreating(false)} className="btn-ghost">Annuler</button>
        </div>
      ) : (
        <button type="button" onClick={() => setCreating(true)} className="btn-secondaire">Nouveau calendrier</button>
      )}
    </div>
  );
}

// ─── Modal import ICS ───────────────────────────────────────────────────────
function ImportModal({ calendars, onImport, onClose }) {
  const [calId, setCalId]           = useState(calendars[0]?.id || '');
  const [file, setFile]             = useState(null);
  const [rangeStart, setRangeStart] = useState(format(addDays(new Date(), -30), 'yyyy-MM-dd'));
  const [rangeEnd, setRangeEnd]     = useState(format(addDays(new Date(), 730), 'yyyy-MM-dd'));
  const [loading, setLoading]       = useState(false);

  const handle = async () => {
    if (!file || !calId) return;
    setLoading(true);
    const fd = new FormData();
    fd.append('ics', file);
    fd.append('calendar_id', calId);
    // Forcer minuit heure locale pour éviter décalage UTC
    fd.append('range_start', rangeStart + 'T00:00:00');
    fd.append('range_end',   rangeEnd   + 'T23:59:59');
    await onImport(fd);
    setLoading(false);
  };

  return (
    <div className="flex flex-col gap-ax-2">
      <div>
        <label htmlFor="ics-fichier" className={LIBELLE}>Fichier .ics</label>
        <input id="ics-fichier" type="file" accept=".ics"
          className="block w-full text-ax-body text-ax-fog file:mr-ax-2 file:min-h-ax-touch file:px-ax-2 file:rounded-ax-sm
            file:border file:border-ax-slate file:bg-transparent file:text-ax-paper file:font-ax-mono cursor-pointer"
          onChange={e => setFile(e.target.files[0])} />
      </div>
      <div>
        <label htmlFor="ics-calendrier" className={LIBELLE}>Importer dans</label>
        <select id="ics-calendrier" className="input" value={calId} onChange={e => setCalId(e.target.value)}>
          {calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-ax-2">
        <div>
          <label htmlFor="ics-du" className={LIBELLE}>Du</label>
          <input id="ics-du" className="input" type="date" value={rangeStart} onChange={e => setRangeStart(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ics-au" className={LIBELLE}>Au</label>
          <input id="ics-au" className="input" type="date" value={rangeEnd} onChange={e => setRangeEnd(e.target.value)} />
        </div>
      </div>
      <p className="text-ax-caption text-ax-fog border-l-ax-bar border-l-ax-iron pl-ax-2">
        Les répétitions hebdomadaires (RRULE) et les jours exclus (vacances, fériés) sont gérés automatiquement.
        Tu peux réimporter le même fichier sans créer de doublons.
      </p>
      <div className="flex gap-ax-1 justify-end pt-ax-1">
        <button type="button" onClick={onClose} className="btn-ghost">Annuler</button>
        <button type="button" onClick={handle} disabled={!file || loading} className="btn-primary">
          {loading ? 'Import en cours…' : 'Importer'}
        </button>
      </div>
    </div>
  );
}

// Bloc d'événement positionné dans la grille horaire (neutre : plus de couleur)
function BlocEvenement({ ev, top, height, onClick, grand = false }) {
  return (
    <button type="button"
      onClick={e => { e.stopPropagation(); onClick(ev); }}
      style={{ position: 'absolute', top: top + 'px', height: height + 'px', left: 'var(--hairline)', right: 'var(--hairline)' }}
      className="text-left bg-ax-carbon border border-ax-slate border-l-ax-bar border-l-ax-fog rounded-ax-sm px-ax-half overflow-hidden z-10 hover:border-ax-fog transition-colors duration-ax-fast">
      <p className={`${grand ? 'text-ax-body' : 'text-ax-caption'} font-bold leading-tight truncate text-ax-paper`}>{ev.title}</p>
      <p className="text-ax-caption leading-tight truncate text-ax-fog">
        {format(parseISO(ev.start_date), 'HH:mm')}–{format(parseISO(ev.end_date), 'HH:mm')}
        {ev.location && ` · ${ev.location}`}
      </p>
      {grand && ev.subject && height > 52 && <p className="text-ax-caption leading-tight text-ax-steel">{ev.subject}</p>}
    </button>
  );
}

// Échéance affichée dans le calendrier : symbole, matière en gras (repère principal), titre ;
// barre Ember si prioritaire. Le titre passe en Fog pour laisser ressortir la matière.
function PuceTache({ t, className = '', onClick }) {
  const tt = getTaskType(t.task_type);
  return (
    <span onClick={onClick}
      className={`block truncate text-ax-caption px-ax-half border-l-ax-bar ${tachePrioritaire(t) ? 'border-l-ax-alerte' : 'border-l-transparent'}
        ${t.completed ? 'text-ax-steel line-through' : 'text-ax-fog'} ${className}`}
      title={`${tt.label}${t.subject ? ` ${t.subject}` : ''} : ${t.title}${t.completed ? ' (terminé)' : ''}`}>
      <span aria-hidden="true">{symboleTache(t)} </span>
      {t.subject && <span className={`font-bold ${t.completed ? '' : 'text-ax-paper'}`}>{t.subject} </span>}
      {t.title}
    </span>
  );
}

// ─── Vue semaine ────────────────────────────────────────────────────────────
const SLOT_MINUTES = 45;       // taille d'un créneau en minutes
const DAY_START    = 7 * 60;   // 7h00 en minutes
const DAY_END      = 22 * 60;  // 22h00 en minutes
const SLOT_HEIGHT  = 48;       // px par créneau
const COLONNES_SEMAINE = 'var(--space-6) repeat(7, minmax(0, 1fr))';

function timeToMinutes(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function WeekView({ currentDate, events, tasks = [], onEventClick, onSlotClick }) {
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const days  = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const scrollRef = React.useRef(null);

  // Génère tous les créneaux de 45 min entre DAY_START et DAY_END
  const slots = [];
  for (let m = DAY_START; m < DAY_END; m += SLOT_MINUTES) {
    slots.push(m);
  }

  // Scroll automatique vers 8h au chargement
  React.useEffect(() => {
    if (scrollRef.current) {
      const scrollTo = ((8 * 60 - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
      scrollRef.current.scrollTop = scrollTo;
    }
  }, []);

  // Positionne un événement dans la grille (top + height en px)
  function eventStyle(ev) {
    const start   = parseISO(ev.start_date);
    const end     = parseISO(ev.end_date);
    const startM  = Math.max(timeToMinutes(start), DAY_START);
    const endM    = Math.min(timeToMinutes(end),   DAY_END);
    const top     = ((startM - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
    const height  = Math.max(((endM - startM) / SLOT_MINUTES) * SLOT_HEIGHT, 20);
    return { top, height };
  }

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* En-têtes jours — fixes, ne défilent pas */}
      <div className="bg-ax-carbon border-b border-ax-iron flex-shrink-0 z-20"
        style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
        <div className="border-r border-ax-iron" />
        {days.map(day => (
          <div key={day.toISOString()} className="py-ax-half text-center border-r border-ax-iron last:border-0">
            <p className="text-ax-caption text-ax-steel">{format(day, 'EEE', { locale: fr })}</p>
            <span className={`text-ax-body inline-flex w-ax-4 h-ax-4 items-center justify-center rounded-full
              ${isToday(day) ? 'bg-ax-paper text-ax-void font-bold' : 'text-ax-chalk'}`}>
              {format(day, 'd')}
            </span>
          </div>
        ))}
      </div>

      {/* Rangée échéances — fixe sous les en-têtes */}
      {tasks.some(t => t.due_date && days.some(d => isSameDay(parseISO(t.due_date), d))) && (
        <div className="bg-ax-carbon border-b border-ax-iron flex-shrink-0 z-20"
          style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
          <div className="border-r border-ax-iron" />
          {days.map(day => {
            const dayTasks = tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), day));
            return (
              <div key={day.toISOString()} className="p-ax-half border-r border-ax-iron last:border-0 flex flex-col gap-ax-half">
                {dayTasks.map(t => <PuceTache key={t.id} t={t} />)}
              </div>
            );
          })}
        </div>
      )}

      {/* Corps de la grille — défilant */}
      <div ref={scrollRef} className="overflow-auto flex-1">
      <div className="relative" style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
        {/* Colonne heures */}
        <div className="border-r border-ax-iron">
          {slots.map((m) => {
            const h   = Math.floor(m / 60);
            const min = m % 60;
            const isHour = min === 0;
            return (
              <div key={m} style={{ height: SLOT_HEIGHT }}
                className={`flex items-start justify-end pr-ax-1 pt-ax-half border-t ${isHour ? 'border-ax-iron' : 'border-ax-iron/40'}`}>
                <span className={`text-ax-caption leading-none ${isHour ? 'text-ax-steel' : 'text-ax-pewter'}`}>
                  {isHour ? `${h}h` : `${h}h${String(min).padStart(2, '0')}`}
                </span>
              </div>
            );
          })}
        </div>

        {/* Colonnes jours */}
        {days.map(day => {
          const dayEvents = events.filter(e => isSameDay(parseISO(e.start_date), day));
          return (
            <div key={day.toISOString()} className="border-r border-ax-iron/60 last:border-0 relative">
              {/* Lignes de créneaux cliquables */}
              {slots.map((m) => (
                <div key={m} style={{ height: SLOT_HEIGHT }}
                  onClick={() => onSlotClick(day, Math.floor(m / 60))}
                  className={`cursor-pointer hover:bg-ax-graphite transition-colors duration-ax-fast border-t ${m % 60 === 0 ? 'border-ax-iron' : 'border-ax-iron/40'}`}
                />
              ))}

              {/* Événements positionnés en absolu */}
              {dayEvents.map(ev => {
                const { top, height } = eventStyle(ev);
                return <BlocEvenement key={ev.id} ev={ev} top={top} height={height} onClick={onEventClick} />;
              })}
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}

// ─── Vue jour (mobile) ──────────────────────────────────────────────────────
function DayView({ currentDate, events, tasks = [], onEventClick, onSlotClick }) {
  const scrollRef = React.useRef(null);

  const slots = [];
  for (let m = DAY_START; m < DAY_END; m += SLOT_MINUTES) slots.push(m);

  // Scroll vers 8h à chaque changement de jour
  React.useEffect(() => {
    if (scrollRef.current) {
      const scrollTo = ((8 * 60 - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
      scrollRef.current.scrollTop = scrollTo;
    }
  }, [currentDate]);

  function eventStyle(ev) {
    const start  = parseISO(ev.start_date);
    const end    = parseISO(ev.end_date);
    const startM = Math.max(timeToMinutes(start), DAY_START);
    const endM   = Math.min(timeToMinutes(end),   DAY_END);
    const top    = ((startM - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
    const height = Math.max(((endM - startM) / SLOT_MINUTES) * SLOT_HEIGHT, 28);
    return { top, height };
  }

  const dayEvents = events.filter(e => isSameDay(parseISO(e.start_date), currentDate));
  const dayTasks  = tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), currentDate));

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Échéances du jour */}
      {dayTasks.length > 0 && (
        <div className="bg-ax-carbon border-b border-ax-iron flex-shrink-0 px-ax-2 py-ax-1 flex flex-col gap-ax-half">
          <p className="text-ax-caption text-ax-steel">Devoirs et évaluations</p>
          {dayTasks.map(t => <PuceTache key={t.id} t={t} className="text-ax-body py-ax-half" />)}
        </div>
      )}

      {/* Grille horaire défilante */}
      <div ref={scrollRef} className="overflow-auto flex-1">
        <div className="relative" style={{ display: 'grid', gridTemplateColumns: 'var(--space-6) minmax(0, 1fr)' }}>
          {/* Colonne heures */}
          <div className="border-r border-ax-iron">
            {slots.map(m => {
              const isHour = m % 60 === 0;
              return (
                <div key={m} style={{ height: SLOT_HEIGHT }}
                  className={`flex items-start justify-end pr-ax-1 pt-ax-half border-t ${isHour ? 'border-ax-iron' : 'border-ax-iron/40'}`}>
                  {isHour && <span className="text-ax-caption text-ax-steel leading-none">{Math.floor(m / 60)}h</span>}
                </div>
              );
            })}
          </div>

          {/* Colonne événements */}
          <div className="relative">
            {slots.map(m => (
              <div key={m} style={{ height: SLOT_HEIGHT }}
                onClick={() => onSlotClick(currentDate, Math.floor(m / 60))}
                className={`cursor-pointer hover:bg-ax-graphite transition-colors duration-ax-fast border-t ${m % 60 === 0 ? 'border-ax-iron' : 'border-ax-iron/40'}`}
              />
            ))}

            {dayEvents.map(ev => {
              const { top, height } = eventStyle(ev);
              return <BlocEvenement key={ev.id} ev={ev} top={top} height={height} onClick={onEventClick} grand />;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Composant principal ────────────────────────────────────────────────────
export default function Calendar() {
  const { addToast } = useStore();
  const [currentDate, setCurrentDate]   = useState(new Date());
  const [view, setView]                 = useState(() => window.innerWidth < 640 ? 'day' : 'week');
  const [events, setEvents]             = useState([]);
  const [tasks, setTasks]               = useState([]);
  const [calendars, setCalendars]       = useState([]);
  const [selectedDay, setSelectedDay]   = useState(null);
  const [modal, setModal]               = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);

  const fetchCalendars = useCallback(async () => {
    const res = await getCalendars();
    setCalendars(res.data);
  }, []);

  const fetchEvents = useCallback(async () => {
    let start, end;
    if (view === 'month') {
      start = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 }).toISOString();
      end   = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 }).toISOString();
    } else if (view === 'week') {
      const ws = startOfWeek(currentDate, { weekStartsOn: 1 });
      start = ws.toISOString();
      end   = addDays(ws, 7).toISOString();
    } else {
      const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
      start = d.toISOString();
      end   = addDays(d, 1).toISOString();
    }
    const res = await getEvents({ start, end });
    setEvents(res.data);
  }, [currentDate, view]);

  const fetchTasks = useCallback(async () => {
    const res = await getTasks({});
    setTasks(res.data.filter(t => t.due_date));
  }, []);

  useEffect(() => { fetchCalendars(); }, [fetchCalendars]);
  useEffect(() => { fetchEvents(); fetchTasks(); }, [fetchEvents, fetchTasks]);

  const visibleCalIds = new Set(calendars.filter(c => c.visible).map(c => c.id));
  const visibleEvents = events.filter(e => !e.calendar_id || visibleCalIds.has(e.calendar_id));

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 }),
    end:   endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 }),
  });

  const getEventsForDay = (day) =>
    visibleEvents.filter(e => isSameDay(parseISO(e.start_date), day));

  const getTasksForDay = (day) =>
    tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), day));

  const handleSave = async (form) => {
    try {
      const payload = {
        ...form,
        start_date: new Date(form.start_date).toISOString(),
        end_date:   new Date(form.end_date).toISOString(),
        all_day:    form.all_day ? 1 : 0,
      };
      if (editingEvent?.id) {
        await updateEvent(editingEvent.id, payload);
        addToast(form.update_series ? 'Série mise à jour' : 'Événement mis à jour');
      } else {
        await createEvent(payload);
        addToast('Événement créé');
      }
      setModal(null); setEditingEvent(null); fetchEvents();
    } catch { addToast('Erreur lors de la sauvegarde', 'error'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Supprimer cet événement ?')) return;
    await deleteEvent(id);
    addToast('Événement supprimé');
    fetchEvents(); setModal(null);
  };

  const handleImport = async (fd) => {
    try {
      const res = await importICS(fd);
      addToast(`${res.data.imported} événements importés`);
      fetchEvents(); fetchCalendars(); setModal(null);
    } catch (e) {
      addToast(e.response?.data?.error || "Erreur d'importation", 'error');
    }
  };

  const openCreate = (day, hour) => {
    const base = day || new Date();
    if (hour !== undefined) base.setHours(hour, 0);
    const iso  = format(base, "yyyy-MM-dd'T'HH:mm");
    const isoEnd = format(addDays(base, 0), "yyyy-MM-dd'T'HH:mm").slice(0,13) +
      `:${String((hour || 8) + 1).padStart(2,'0')}:00`.slice(0,6);
    setEditingEvent({ start_date: iso, end_date: isoEnd.slice(0,16), calendar_id: calendars[0]?.id || '' });
    setModal('create');
  };

  const navigate = (dir) => {
    if (view === 'month') setCurrentDate(d => dir > 0 ? addMonths(d, 1) : subMonths(d, 1));
    else if (view === 'week') setCurrentDate(d => addDays(d, dir * 7));
    else setCurrentDate(d => addDays(d, dir));
  };

  const periodLabel = view === 'month'
    ? format(currentDate, 'MMMM yyyy', { locale: fr })
    : view === 'week'
      ? `Sem. du ${format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'd MMM', { locale: fr })}`
      : format(currentDate, 'EEEE d MMMM', { locale: fr });

  return (
    <div className="flex h-full overflow-hidden">
      {/* Calendriers — colonne cachée sur mobile */}
      <aside className="hidden md:flex md:flex-col w-56 flex-shrink-0 border-r border-ax-iron overflow-hidden">
        <div className="p-ax-2 flex flex-col gap-ax-1 overflow-y-auto flex-1">
          <div className="flex items-center justify-between">
            <p className="text-ax-caption text-ax-steel">Calendriers</p>
            <button type="button" onClick={() => setModal('manage')} className={ACTION}>Gérer</button>
          </div>
          <ul className="flex flex-col">
            {calendars.map(cal => (
              <li key={cal.id}>
                <button type="button" aria-pressed={!!cal.visible}
                  onClick={() => updateCalendar(cal.id, { ...cal, visible: !cal.visible }).then(fetchCalendars)}
                  className="w-full min-h-ax-touch flex items-center gap-ax-1 text-left hover:text-ax-paper transition-colors duration-ax-fast">
                  {cal.visible ? <Eye aria-hidden="true" size={16} className="text-ax-ember-texte" /> : <EyeOff aria-hidden="true" size={16} className="text-ax-steel" />}
                  <span className={`text-ax-body flex-1 truncate ${cal.visible ? 'text-ax-paper' : 'text-ax-steel'}`}>{cal.name}</span>
                  <span className="text-ax-caption text-ax-steel">{cal.event_count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-ax-2 border-t border-ax-iron flex flex-col gap-ax-half">
          <button type="button" onClick={() => setModal('import')} className={`${ACTION} text-left`}>Importer .ics</button>
          <a href={exportICS()} download="cours.ics" className={`${ACTION} inline-flex items-center`}>Exporter tout</a>
        </div>
      </aside>

      {/* Contenu */}
      <div className="flex-1 flex flex-col overflow-hidden p-ax-2 gap-ax-2 min-w-0">
        {/* Barre de navigation — téléphone : ligne 1 période, ligne 2 vue + actions */}
        <div className="flex flex-col gap-ax-1 flex-shrink-0 md:flex-row md:items-center md:justify-between md:flex-wrap">
          <div className="flex items-center gap-ax-half min-w-0">
            <button type="button" onClick={() => navigate(-1)} className="btn-ghost" aria-label="Période précédente">Préc.</button>
            <h1 className="text-ax-heading-sm flex-1 md:flex-none min-w-0 truncate text-center first-letter:uppercase">{periodLabel}</h1>
            <button type="button" onClick={() => navigate(1)} className="btn-ghost" aria-label="Période suivante">Suiv.</button>
            <button type="button" onClick={() => setCurrentDate(new Date())} className="btn-ghost">Auj.</button>
          </div>
          <div className="flex items-center gap-ax-1">
            <div className="flex border border-ax-slate rounded-ax-sm" role="group" aria-label="Vue">
              {[
                { id: 'month', label: 'Mois',  mobileHidden: false },
                { id: 'week',  label: 'Sem.',  mobileHidden: true  },
                { id: 'day',   label: 'Jour',  mobileHidden: false },
              ].map(({ id, label, mobileHidden }) => (
                <button type="button" key={id} onClick={() => setView(id)} aria-pressed={view === id}
                  className={`min-h-ax-touch px-ax-2 text-ax-caption transition-colors duration-ax-fast
                    ${view === id ? 'bg-ax-paper text-ax-void font-bold' : 'text-ax-fog hover:text-ax-paper'}
                    ${mobileHidden ? 'hidden sm:block' : ''}`}>
                  {label}
                </button>
              ))}
            </div>
            {/* Calendriers, import et export — téléphone (la colonne de gauche est cachée) */}
            <button type="button" onClick={() => setModal('manage')} className={`md:hidden ${ACTION}`}>Calendriers</button>
            <span className="flex-1 md:hidden" />
            <button type="button" onClick={() => openCreate()} className="btn-primary" aria-label="Nouvel événement">
              <span className="hidden sm:inline">Événement</span><span className="sm:hidden">Ajouter</span>
            </button>
          </div>
        </div>

        {/* Vue mois */}
        {view === 'month' && (
          <div className="bg-ax-carbon border border-ax-iron rounded-ax-sm overflow-hidden flex-1 flex flex-col min-h-0">
            <div className="grid grid-cols-7 border-b border-ax-iron flex-shrink-0">
              {['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(d => (
                <div key={d} className="py-ax-half text-center text-ax-caption text-ax-steel">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 overflow-y-auto flex-1">
              {days.map((day, i) => {
                const dayEvents = getEventsForDay(day);
                const dayTasks  = getTasksForDay(day);
                const total     = dayEvents.length + dayTasks.length;
                return (
                  <div key={i}
                    onClick={() => { setSelectedDay(day); setModal(total ? 'day' : null); if (!total) openCreate(day); }}
                    className={`min-h-ax-12 p-ax-half border-b border-r border-ax-iron cursor-pointer min-w-0
                      transition-colors duration-ax-fast hover:bg-ax-graphite
                      ${!isSameMonth(day, currentDate) ? 'text-ax-pewter' : ''}
                      ${i % 7 === 6 ? 'border-r-0' : ''}`}>
                    <span className={`inline-flex w-ax-3 h-ax-3 items-center justify-center rounded-full text-ax-caption mb-ax-half
                      ${isToday(day) ? 'bg-ax-paper text-ax-void font-bold' : isSameMonth(day, currentDate) ? 'text-ax-fog' : 'text-ax-pewter'}`}>
                      {format(day, 'd')}
                    </span>
                    <div className="flex flex-col gap-ax-half">
                      {dayEvents.slice(0, 2).map(ev => (
                        <div key={ev.id}
                          onClick={e => { e.stopPropagation(); setEditingEvent(ev); setModal('edit'); }}
                          className="truncate text-ax-caption px-ax-half border-l-ax-bar border-l-ax-fog text-ax-chalk hover:text-ax-paper">
                          {!ev.all_day && format(parseISO(ev.start_date), "HH'h'")} {ev.title}
                        </div>
                      ))}
                      {dayTasks.slice(0, 2).map(t => (
                        <PuceTache key={t.id} t={t} onClick={e => { e.stopPropagation(); setSelectedDay(day); setModal('day'); }} />
                      ))}
                      {total > 4 && <div className="text-ax-caption text-ax-steel pl-ax-half">+{total - 4} autres</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Vue semaine */}
        {view === 'week' && (
          <div className="bg-ax-void border border-ax-iron rounded-ax-sm overflow-hidden flex-1">
            <WeekView
              currentDate={currentDate}
              events={visibleEvents}
              tasks={tasks}
              onEventClick={ev => { setEditingEvent(ev); setModal('edit'); }}
              onSlotClick={(day, hour) => openCreate(day, hour)}
            />
          </div>
        )}

        {/* Vue jour */}
        {view === 'day' && (
          <div className="bg-ax-void border border-ax-iron rounded-ax-sm overflow-hidden flex-1">
            <DayView
              currentDate={currentDate}
              events={visibleEvents}
              tasks={tasks}
              onEventClick={ev => { setEditingEvent(ev); setModal('edit'); }}
              onSlotClick={(day, hour) => openCreate(day, hour)}
            />
          </div>
        )}
      </div>

      {/* Modal créer/éditer */}
      <Modal open={modal === 'create' || modal === 'edit'}
        onClose={() => { setModal(null); setEditingEvent(null); }}
        title={modal === 'edit' ? "Modifier l'événement" : 'Nouvel événement'}>
        <EventForm initial={editingEvent || {}} calendars={calendars}
          onSave={handleSave} onCancel={() => { setModal(null); setEditingEvent(null); }}
          isRecurringSeries={modal === 'edit' && !!editingEvent?.recurrence_group} />
        {modal === 'edit' && editingEvent && (
          <div className="mt-ax-2 pt-ax-2 border-t border-ax-iron flex flex-col gap-ax-1 items-start">
            {editingEvent.recurrence_group && <Tag>Série récurrente</Tag>}
            {editingEvent.location && <p className="text-ax-caption text-ax-fog">{editingEvent.location}</p>}
            {editingEvent.import_session_id && !editingEvent.recurrence_group && <Tag>Importé d'un .ics</Tag>}
            <button type="button" onClick={() => handleDelete(editingEvent.id)}
              className="min-h-ax-touch text-ax-caption font-bold text-ax-paper underline underline-offset-4 hover:text-ax-fog">
              Supprimer cet événement
            </button>
          </div>
        )}
      </Modal>

      {/* Modal jour */}
      <Modal open={modal === 'day'} onClose={() => setModal(null)}
        title={selectedDay ? format(selectedDay, 'EEEE d MMMM', { locale: fr }) : ''}>
        <div className="flex flex-col gap-ax-1">
          {selectedDay && getEventsForDay(selectedDay)
            .sort((a,b) => new Date(a.start_date) - new Date(b.start_date))
            .map(ev => (
              <button type="button" key={ev.id}
                className="text-left flex items-center gap-ax-2 p-ax-2 rounded-ax-sm border border-ax-iron border-l-ax-bar border-l-ax-fog bg-ax-graphite hover:border-ax-slate"
                onClick={() => { setEditingEvent(ev); setModal('edit'); }}>
                <div className="flex-1 min-w-0">
                  <p className="text-ax-body text-ax-paper">{ev.title}</p>
                  <p className="text-ax-caption text-ax-fog">
                    {ev.all_day ? 'Journée entière'
                      : `${format(parseISO(ev.start_date), 'HH:mm')} – ${format(parseISO(ev.end_date), 'HH:mm')}`}
                    {ev.location && ` · ${ev.location}`}
                  </p>
                </div>
                <span className="text-ax-caption text-ax-steel">Modifier</span>
              </button>
            ))}

          {selectedDay && getTasksForDay(selectedDay).length > 0 && (
            <div className="pt-ax-1 flex flex-col gap-ax-1">
              <p className="text-ax-caption text-ax-steel">Devoirs et évaluations</p>
              {getTasksForDay(selectedDay).map(t => {
                const tt = getTaskType(t.task_type);
                return (
                  <div key={t.id}
                    className={`flex items-center gap-ax-2 p-ax-2 rounded-ax-sm bg-ax-graphite border-l-ax-bar ${tachePrioritaire(t) ? 'border-l-ax-alerte' : 'border-l-transparent'}`}>
                    <span aria-hidden="true" className={t.completed ? 'text-ax-ok' : 'text-ax-fog'}>{symboleTache(t)}</span>
                    <div className="flex-1 min-w-0 flex flex-col gap-ax-half">
                      <Matiere matiere={t.subject} type={tt.label} />
                      <p className={`text-ax-body ${t.completed ? 'line-through text-ax-steel' : 'text-ax-paper'}`}>{t.title}</p>
                      {t.due_date && <p className="text-ax-caption text-ax-fog">{format(parseISO(t.due_date), 'HH:mm')}</p>}
                    </div>
                    {t.completed && <Tag>Fait</Tag>}
                  </div>
                );
              })}
            </div>
          )}

          <button type="button" onClick={() => openCreate(selectedDay)} className="btn-primary w-full mt-ax-1">Ajouter un événement</button>
        </div>
      </Modal>

      <Modal open={modal === 'import'} onClose={() => setModal(null)} title="Importer un fichier .ics">
        <ImportModal calendars={calendars} onImport={handleImport} onClose={() => setModal(null)} />
      </Modal>

      <Modal open={modal === 'manage'} onClose={() => { setModal(null); fetchCalendars(); }}
        title="Gérer les calendriers">
        <div className="flex flex-wrap gap-ax-1 mb-ax-2">
          <button type="button" onClick={() => setModal('import')} className="btn-secondaire">Importer un .ics</button>
          <a href={exportICS()} download="cours.ics" className="btn-secondaire">Exporter tout</a>
        </div>
        <CalendarManager calendars={calendars} onRefresh={fetchCalendars} addToast={addToast} />
      </Modal>
    </div>
  );
}
