import React, { useEffect, useState, useCallback } from 'react';
import {
  CalendarCog, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, Download, Eye, EyeOff, Plus, Repeat, Trash2, Upload,
} from 'lucide-react';
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isToday, isSameDay, parseISO,
  addMonths, subMonths, addDays, addHours, differenceInMinutes,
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
import { MenuSecondaire } from '../app/Page';
import { Champ, Segment, SelectNatif } from '../app/Champs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

// Les couleurs des calendriers et des événements restent en base (champ « color »,
// renvoyé tel quel) mais ne sont pas affichées. Un calendrier se reconnaît à son nom.
const COULEUR_PAR_DEFAUT = '#6366f1';

// Icône d'une échéance : coche (faite), horloge (rappel : test, examen), cercle (à rendre)
function symboleTache(t) {
  const c = 'inline-block size-3 align-[-1px] shrink-0';
  if (t.completed) return <CheckCircle2 aria-hidden="true" className={cn(c, 'text-success')} />;
  return getTaskType(t.task_type).reminder ? <Clock aria-hidden="true" className={c} /> : <Circle aria-hidden="true" className={c} />;
}
// Échéance prioritaire : à rendre en retard ou dans moins de 48 h (non faite)
function tachePrioritaire(t) {
  if (t.completed || !t.due_date) return false;
  const minutes = differenceInMinutes(parseISO(t.due_date), new Date());
  return minutes < 48 * 60 && (minutes >= 0 || !getTaskType(t.task_type).reminder);
}

function Actions({ onCancel, libelle = 'Enregistrer', disabled }) {
  return (
    <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-2">
      <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>
      <Button type="submit" disabled={disabled}>{libelle}</Button>
    </div>
  );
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
  const valide = form.title.trim() && form.start_date && form.end_date;

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valide) onSave({ ...form, update_series: updateSeries }); }}>
      <Champ libelle="Titre">
        <Input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Ex. Cours de maths" autoFocus />
      </Champ>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Champ libelle="Début">
          <Input type="datetime-local" value={form.start_date} onChange={e => set('start_date', e.target.value)} />
        </Champ>
        <Champ libelle="Fin">
          <Input type="datetime-local" value={form.end_date} onChange={e => set('end_date', e.target.value)} />
        </Champ>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Champ libelle="Calendrier">
          <SelectNatif value={form.calendar_id} onChange={e => set('calendar_id', e.target.value)}>
            {calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectNatif>
        </Champ>
        <Champ libelle="Matière">
          <SelectNatif value={form.subject} onChange={e => set('subject', e.target.value)}>
            <option value="">Aucune</option>
            <SubjectOptions current={form.subject} />
          </SelectNatif>
        </Champ>
      </div>
      <Champ libelle="Lieu">
        <Input value={form.location} onChange={e => set('location', e.target.value)} placeholder="Ex. salle B03" />
      </Champ>
      <Champ libelle="Description">
        <Textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)} />
      </Champ>
      <div className="flex items-center gap-3">
        <Checkbox id="ev-journee" checked={!!form.all_day} onCheckedChange={v => set('all_day', v === true)} />
        <Label htmlFor="ev-journee" className="font-normal">Journée entière</Label>
      </div>
      {isRecurringSeries && (
        <div className="flex items-center gap-3 rounded-lg border p-3">
          <Checkbox id="ev-serie" checked={updateSeries} onCheckedChange={v => setUpdateSeries(v === true)} />
          <Label htmlFor="ev-serie" className="font-normal">Appliquer à toutes les occurrences de la série</Label>
        </div>
      )}
      <Actions onCancel={onCancel} disabled={!valide} />
    </form>
  );
}

// ─── Gestion calendriers ────────────────────────────────────────────────────
function CalendarManager({ calendars, onRefresh, addToast }) {
  const [nom, setNom]           = useState('');
  const [sessions, setSessions] = useState({});
  const [openSess, setOpenSess] = useState(null);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!nom.trim()) return;
    await createCalendar({ name: nom.trim(), color: COULEUR_PAR_DEFAUT });
    setNom('');
    onRefresh(); addToast('Calendrier créé');
  };

  const handleDelete = async (cal) => {
    if (!confirm(`Supprimer « ${cal.name} » et TOUS ses événements ?`)) return;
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
    if (!confirm(`Supprimer l'import « ${filename} » et tous ses événements ?`)) return;
    await deleteImportSession(calId, sessionId);
    const res = await getImportSessions(calId);
    setSessions(s => ({ ...s, [calId]: res.data }));
    onRefresh(); addToast('Import supprimé');
  };

  const basculer = (cal) => updateCalendar(cal.id, { ...cal, visible: !cal.visible }).then(onRefresh);

  return (
    <div className="flex flex-col gap-4">
      <ul className="rounded-xl border divide-y overflow-hidden">
        {calendars.map(cal => (
          <li key={cal.id}>
            <div className="flex items-center gap-2 pl-1 pr-1 py-1">
              <Button variant="ghost" size="icon" onClick={() => basculer(cal)} aria-pressed={!!cal.visible}
                aria-label={cal.visible ? `Masquer « ${cal.name} »` : `Afficher « ${cal.name} »`}
                className={cal.visible ? 'text-primary' : 'text-muted-foreground'}>
                {cal.visible ? <Eye /> : <EyeOff />}
              </Button>
              <div className="flex-1 min-w-0">
                <p className={cn('text-sm font-medium truncate', !cal.visible && 'text-muted-foreground')}>{cal.name}</p>
                <p className="text-xs text-muted-foreground">{cal.event_count} événement(s)</p>
              </div>
              <MenuSecondaire discret libelle={`Actions pour « ${cal.name} »`} items={[
                cal.session_count > 0 && { libelle: openSess === cal.id ? 'Masquer les imports' : `Imports (${cal.session_count})`, icone: Upload, onClick: () => loadSessions(cal.id) },
                { libelle: 'Supprimer le calendrier', icone: Trash2, destructif: true, onClick: () => handleDelete(cal) },
              ]} />
            </div>
            {openSess === cal.id && sessions[cal.id] && (
              <ul className="bg-muted/50 border-t divide-y">
                {sessions[cal.id].length === 0
                  ? <li className="px-4 py-3 text-sm text-muted-foreground">Aucun import.</li>
                  : sessions[cal.id].map(s => (
                    <li key={s.id} className="flex items-center gap-2 pl-4 pr-1 py-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{s.filename}</p>
                        <p className="text-xs text-muted-foreground">
                          {s.imported_count} événements · {format(parseISO(s.created_at), 'd MMM yyyy HH:mm', { locale: fr })}
                        </p>
                      </div>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
                        aria-label={`Supprimer l'import « ${s.filename} »`} onClick={() => handleDeleteSession(cal.id, s.id, s.filename)}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={handleCreate} className="flex gap-2">
        <Input aria-label="Nom du nouveau calendrier" placeholder="Nouveau calendrier" value={nom} onChange={e => setNom(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!nom.trim()}><Plus />Créer</Button>
      </form>
    </div>
  );
}

// ─── Import ICS ─────────────────────────────────────────────────────────────
function ImportModal({ calendars, onImport, onClose }) {
  const [calId, setCalId]           = useState(calendars[0]?.id || '');
  const [file, setFile]             = useState(null);
  const [rangeStart, setRangeStart] = useState(format(addDays(new Date(), -30), 'yyyy-MM-dd'));
  const [rangeEnd, setRangeEnd]     = useState(format(addDays(new Date(), 730), 'yyyy-MM-dd'));
  const [loading, setLoading]       = useState(false);

  const handle = async (e) => {
    e.preventDefault();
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
    <form className="flex flex-col gap-4" onSubmit={handle}>
      <Champ libelle="Fichier .ics">
        <Input type="file" accept=".ics" className="h-auto py-2" onChange={e => setFile(e.target.files[0])} />
      </Champ>
      <Champ libelle="Importer dans">
        <SelectNatif value={calId} onChange={e => setCalId(e.target.value)}>
          {calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectNatif>
      </Champ>
      <div className="grid grid-cols-2 gap-3">
        <Champ libelle="Du"><Input type="date" value={rangeStart} onChange={e => setRangeStart(e.target.value)} /></Champ>
        <Champ libelle="Au"><Input type="date" value={rangeEnd} onChange={e => setRangeEnd(e.target.value)} /></Champ>
      </div>
      <p className="text-sm text-muted-foreground rounded-lg bg-muted px-3 py-2">
        Les répétitions hebdomadaires (RRULE) et les jours exclus (vacances, fériés) sont gérés automatiquement.
        Tu peux réimporter le même fichier sans créer de doublons.
      </p>
      <Actions onCancel={onClose} disabled={!file || loading} libelle={loading ? 'Import en cours…' : 'Importer'} />
    </form>
  );
}

// Bloc d'événement positionné dans la grille horaire
function BlocEvenement({ ev, top, height, onClick, grand = false }) {
  return (
    <button type="button"
      onClick={e => { e.stopPropagation(); onClick(ev); }}
      style={{ position: 'absolute', top: top + 'px', height: height + 'px', left: 2, right: 2 }}
      className="text-left rounded-md border bg-secondary text-secondary-foreground px-1.5 py-0.5 overflow-hidden z-10 hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 transition-colors">
      <p className={cn(grand ? 'text-sm' : 'text-xs', 'font-semibold leading-tight truncate')}>{ev.title}</p>
      <p className="text-[11px] leading-tight truncate opacity-80">
        {format(parseISO(ev.start_date), 'HH:mm')}–{format(parseISO(ev.end_date), 'HH:mm')}
        {ev.location && ` · ${ev.location}`}
      </p>
      {grand && ev.subject && height > 52 && <p className="text-[11px] leading-tight opacity-70">{ev.subject}</p>}
    </button>
  );
}

// Échéance affichée dans le calendrier : symbole, matière en gras, titre ; orange si prioritaire
function PuceTache({ t, className = '', onClick }) {
  const tt = getTaskType(t.task_type);
  const prio = tachePrioritaire(t);
  return (
    <span onClick={onClick}
      className={cn('block truncate text-[11px] leading-snug px-1 py-0.5 rounded',
        prio ? 'bg-warning-soft text-warning-foreground' : 'bg-muted text-muted-foreground',
        t.completed && 'line-through opacity-70', className)}
      title={`${tt.label}${t.subject ? ` ${t.subject}` : ''} : ${t.title}${t.completed ? ' (terminé)' : ''}`}>
      {symboleTache(t)}{' '}
      {t.subject && <span className="font-semibold">{t.subject} </span>}
      {t.title}
    </span>
  );
}

// ─── Grille horaire ─────────────────────────────────────────────────────────
const SLOT_MINUTES = 45;       // taille d'un créneau en minutes
const DAY_START    = 7 * 60;   // 7h00 en minutes
const DAY_END      = 22 * 60;  // 22h00 en minutes
const SLOT_HEIGHT  = 48;       // px par créneau
const COL_HEURES   = '3rem';
const COLONNES_SEMAINE = `${COL_HEURES} repeat(7, minmax(0, 1fr))`;
const SLOTS = [];
for (let m = DAY_START; m < DAY_END; m += SLOT_MINUTES) SLOTS.push(m);

function timeToMinutes(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function positionner(ev, min) {
  const startM = Math.max(timeToMinutes(parseISO(ev.start_date)), DAY_START);
  const endM   = Math.min(timeToMinutes(parseISO(ev.end_date)),   DAY_END);
  const top    = ((startM - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
  const height = Math.max(((endM - startM) / SLOT_MINUTES) * SLOT_HEIGHT, min);
  return { top, height };
}

function ColonneHeures({ toutes = true }) {
  return (
    <div className="border-r">
      {SLOTS.map((m) => {
        const h = Math.floor(m / 60), min = m % 60, isHour = min === 0;
        return (
          <div key={m} style={{ height: SLOT_HEIGHT }}
            className={cn('flex items-start justify-end pr-1.5 pt-1 border-t', !isHour && 'border-border/40')}>
            {(isHour || toutes) && (
              <span className={cn('text-[11px] leading-none tabular-nums', isHour ? 'text-muted-foreground' : 'text-muted-foreground/60')}>
                {isHour ? `${h}h` : `${h}h${String(min).padStart(2, '0')}`}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Creneaux({ jour, onSlotClick }) {
  return SLOTS.map((m) => (
    <div key={m} style={{ height: SLOT_HEIGHT }}
      onClick={() => onSlotClick(jour, Math.floor(m / 60))}
      className={cn('cursor-pointer hover:bg-accent/60 transition-colors border-t', m % 60 !== 0 && 'border-border/40')} />
  ));
}

function useDefilementVers8h(dep) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (ref.current) ref.current.scrollTop = ((8 * 60 - DAY_START) / SLOT_MINUTES) * SLOT_HEIGHT;
  }, [dep]);
  return ref;
}

// ─── Vue semaine ────────────────────────────────────────────────────────────
function WeekView({ currentDate, events, tasks = [], onEventClick, onSlotClick }) {
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const days  = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const scrollRef = useDefilementVers8h();

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {/* En-têtes jours, fixes */}
      <div className="bg-card border-b shrink-0 z-20" style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
        <div className="border-r" />
        {days.map(day => (
          <div key={day.toISOString()} className="py-1.5 flex flex-col items-center border-r last:border-0">
            <p className="text-xs text-muted-foreground first-letter:uppercase">{format(day, 'EEE', { locale: fr })}</p>
            <span className={cn('text-sm inline-flex size-7 items-center justify-center rounded-full tabular-nums',
              isToday(day) ? 'bg-primary text-primary-foreground font-semibold' : 'font-medium')}>
              {format(day, 'd')}
            </span>
          </div>
        ))}
      </div>

      {/* Rangée échéances, fixe sous les en-têtes */}
      {tasks.some(t => t.due_date && days.some(d => isSameDay(parseISO(t.due_date), d))) && (
        <div className="bg-card border-b shrink-0 z-20" style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
          <div className="border-r" />
          {days.map(day => (
            <div key={day.toISOString()} className="p-1 border-r last:border-0 flex flex-col gap-1 min-w-0">
              {tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), day)).map(t => <PuceTache key={t.id} t={t} />)}
            </div>
          ))}
        </div>
      )}

      {/* Corps de la grille, défilant */}
      <div ref={scrollRef} className="overflow-auto flex-1">
        <div className="relative" style={{ display: 'grid', gridTemplateColumns: COLONNES_SEMAINE }}>
          <ColonneHeures />
          {days.map(day => (
            <div key={day.toISOString()} className="border-r border-border/60 last:border-0 relative">
              <Creneaux jour={day} onSlotClick={onSlotClick} />
              {events.filter(e => isSameDay(parseISO(e.start_date), day)).map(ev => {
                const { top, height } = positionner(ev, 20);
                return <BlocEvenement key={ev.id} ev={ev} top={top} height={height} onClick={onEventClick} />;
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Vue jour (mobile) ──────────────────────────────────────────────────────
function DayView({ currentDate, events, tasks = [], onEventClick, onSlotClick }) {
  const scrollRef = useDefilementVers8h(currentDate);
  const dayEvents = events.filter(e => isSameDay(parseISO(e.start_date), currentDate));
  const dayTasks  = tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), currentDate));

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {dayTasks.length > 0 && (
        <div className="bg-card border-b shrink-0 px-3 py-2 flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">Devoirs et évaluations</p>
          {dayTasks.map(t => <PuceTache key={t.id} t={t} className="text-sm py-1 px-2" />)}
        </div>
      )}
      <div ref={scrollRef} className="overflow-auto flex-1">
        <div className="relative" style={{ display: 'grid', gridTemplateColumns: `${COL_HEURES} minmax(0, 1fr)` }}>
          <ColonneHeures toutes={false} />
          <div className="relative">
            <Creneaux jour={currentDate} onSlotClick={onSlotClick} />
            {dayEvents.map(ev => {
              const { top, height } = positionner(ev, 28);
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
  const { addToast, creationDemandee, setCreationDemandee } = useStore();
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

  const getEventsForDay = (day) => visibleEvents.filter(e => isSameDay(parseISO(e.start_date), day));
  const getTasksForDay = (day) => tasks.filter(t => t.due_date && isSameDay(parseISO(t.due_date), day));

  const fermer = () => { setModal(null); setEditingEvent(null); };

  const handleSave = async (form) => {
    try {
      const payload = {
        ...form,
        start_date: new Date(form.start_date).toISOString(),
        end_date:   new Date(form.end_date).toISOString(),
        all_day:    form.all_day ? 1 : 0,
        tz:         Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      if (editingEvent?.id) {
        await updateEvent(editingEvent.id, payload);
        addToast(form.update_series ? 'Série mise à jour' : 'Événement mis à jour');
      } else {
        await createEvent(payload);
        addToast('Événement créé');
      }
      fermer(); fetchEvents();
    } catch { addToast("Impossible d'enregistrer l'événement", 'error'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Supprimer cet événement ?')) return;
    await deleteEvent(id);
    addToast('Événement supprimé');
    fetchEvents(); fermer();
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

  // Nouveau créneau d'une heure : à l'heure cliquée, sinon à la prochaine heure pleine (aujourd'hui) ou à 8 h
  const openCreate = (day, hour) => {
    const debut = new Date(day || new Date());
    if (hour !== undefined) debut.setHours(hour, 0, 0, 0);
    else if (day && !isToday(day)) debut.setHours(8, 0, 0, 0);
    else debut.setHours(new Date().getHours() + 1, 0, 0, 0);
    setEditingEvent({
      start_date: debut.toISOString(),
      end_date: addHours(debut, 1).toISOString(),
      calendar_id: calendars[0]?.id || '',
    });
    setModal('create');
  };

  // « Nouvel événement » demandé depuis Aujourd'hui
  useEffect(() => {
    if (creationDemandee === 'calendar' && calendars.length) { setCreationDemandee(null); openCreate(); }
  }, [creationDemandee, calendars]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = (dir) => {
    if (view === 'month') setCurrentDate(d => dir > 0 ? addMonths(d, 1) : subMonths(d, 1));
    else if (view === 'week') setCurrentDate(d => addDays(d, dir * 7));
    else setCurrentDate(d => addDays(d, dir));
  };

  const periodLabel = view === 'month'
    ? format(currentDate, 'MMMM yyyy', { locale: fr })
    : view === 'week'
      ? `Semaine du ${format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'd MMM', { locale: fr })}`
      : format(currentDate, 'EEEE d MMMM', { locale: fr });

  const menu = [
    { libelle: 'Gérer les calendriers', icone: CalendarCog, onClick: () => setModal('manage') },
    { separateur: true },
    { libelle: 'Importer un .ics', icone: Upload, onClick: () => setModal('import') },
    { libelle: 'Exporter tout (.ics)', icone: Download, href: exportICS(), download: 'cours.ics' },
  ];

  const ouvrirEvenement = (ev) => { setEditingEvent(ev); setModal('edit'); };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Calendriers : colonne sur ordinateur */}
      <aside className="hidden lg:flex lg:flex-col w-56 shrink-0 border-r bg-card/50 overflow-y-auto p-3 gap-1">
        <p className="px-2 pt-1 pb-2 text-xs font-medium text-muted-foreground">Calendriers</p>
        <ul className="flex flex-col gap-0.5">
          {calendars.map(cal => (
            <li key={cal.id}>
              <button type="button" aria-pressed={!!cal.visible}
                onClick={() => updateCalendar(cal.id, { ...cal, visible: !cal.visible }).then(fetchCalendars)}
                className="w-full h-9 px-2 flex items-center gap-2 rounded-md text-left text-sm hover:bg-accent transition-colors">
                {cal.visible ? <Eye aria-hidden="true" className="size-4 text-primary" /> : <EyeOff aria-hidden="true" className="size-4 text-muted-foreground" />}
                <span className={cn('flex-1 truncate', !cal.visible && 'text-muted-foreground')}>{cal.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{cal.event_count}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Contenu */}
      <div className="flex-1 flex flex-col overflow-hidden px-3 md:px-6 pt-3 md:pt-6 pb-3 gap-3 min-w-0">
        {/* En-tête : période et navigation ; vue, menu « ⋯ » et action principale */}
        <div className="flex flex-col gap-3 shrink-0 md:flex-row md:items-center">
          <div className="flex items-center gap-1 min-w-0 md:flex-1">
            <h1 className="text-xl md:text-2xl font-semibold tracking-tight truncate first-letter:uppercase flex-1 md:flex-none">{periodLabel}</h1>
            <div className="flex items-center md:ml-3">
              <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Période précédente"><ChevronLeft /></Button>
              <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>Aujourd'hui</Button>
              <Button variant="ghost" size="icon" onClick={() => navigate(1)} aria-label="Période suivante"><ChevronRight /></Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Segment libelle="Vue" valeur={view} onChange={setView} className="flex-1 md:flex-none"
              options={[
                { valeur: 'month', libelle: 'Mois' },
                ...(window.innerWidth >= 640 ? [{ valeur: 'week', libelle: 'Semaine' }] : []),
                { valeur: 'day', libelle: 'Jour' },
              ]} />
            <MenuSecondaire items={menu} />
            <Button onClick={() => openCreate()} className="hidden md:inline-flex"><Plus />Nouvel événement</Button>
          </div>
        </div>

        {/* Vue mois */}
        {view === 'month' && (
          <div className="bg-card border rounded-xl overflow-hidden flex-1 flex flex-col min-h-0">
            <div className="grid grid-cols-7 border-b shrink-0">
              {['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(d => (
                <div key={d} className="py-1.5 text-center text-xs font-medium text-muted-foreground">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 auto-rows-fr overflow-y-auto flex-1">
              {days.map((day, i) => {
                const dayEvents = getEventsForDay(day);
                const dayTasks  = getTasksForDay(day);
                const total     = dayEvents.length + dayTasks.length;
                const dansMois  = isSameMonth(day, currentDate);
                return (
                  <div key={i}
                    onClick={() => { setSelectedDay(day); if (total) setModal('day'); else openCreate(day); }}
                    className={cn('min-h-20 md:min-h-24 p-1 border-b border-r cursor-pointer min-w-0 hover:bg-accent/60 transition-colors',
                      !dansMois && 'bg-muted/40', i % 7 === 6 && 'border-r-0')}>
                    <span className={cn('inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums mb-0.5',
                      isToday(day) ? 'bg-primary text-primary-foreground font-semibold' : dansMois ? 'font-medium' : 'text-muted-foreground/60')}>
                      {format(day, 'd')}
                    </span>
                    {/* Téléphone : points ; ordinateur : titres */}
                    {total > 0 && (
                      <div className="flex md:hidden gap-0.5 px-1" aria-label={`${total} élément(s)`}>
                        {dayEvents.slice(0, 3).map(ev => <span key={ev.id} className="size-1.5 rounded-full bg-primary" />)}
                        {dayTasks.slice(0, 3).map(t => <span key={t.id} className={cn('size-1.5 rounded-full', tachePrioritaire(t) ? 'bg-warning' : 'bg-muted-foreground/50')} />)}
                      </div>
                    )}
                    <div className="hidden md:flex flex-col gap-0.5">
                      {dayEvents.slice(0, 2).map(ev => (
                        <div key={ev.id}
                          onClick={e => { e.stopPropagation(); ouvrirEvenement(ev); }}
                          className="truncate text-[11px] leading-snug px-1 py-0.5 rounded bg-primary-soft text-primary-soft-foreground hover:brightness-95">
                          {!ev.all_day && <span className="tabular-nums">{format(parseISO(ev.start_date), "HH'h'")} </span>}{ev.title}
                        </div>
                      ))}
                      {dayTasks.slice(0, 2).map(t => (
                        <PuceTache key={t.id} t={t} onClick={e => { e.stopPropagation(); setSelectedDay(day); setModal('day'); }} />
                      ))}
                      {total > 4 && <div className="text-[11px] text-muted-foreground px-1">+{total - 4} autres</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === 'week' && (
          <div className="bg-background border rounded-xl overflow-hidden flex-1">
            <WeekView currentDate={currentDate} events={visibleEvents} tasks={tasks}
              onEventClick={ouvrirEvenement} onSlotClick={(day, hour) => openCreate(day, hour)} />
          </div>
        )}

        {view === 'day' && (
          <div className="bg-background border rounded-xl overflow-hidden flex-1">
            <DayView currentDate={currentDate} events={visibleEvents} tasks={tasks}
              onEventClick={ouvrirEvenement} onSlotClick={(day, hour) => openCreate(day, hour)} />
          </div>
        )}
      </div>

      {/* Action principale sur téléphone : bouton flottant au-dessus de la barre d'onglets */}
      <Button onClick={() => openCreate(view === 'day' ? currentDate : undefined)} size="lg"
        className="md:hidden fixed z-30 right-4 h-12 rounded-full px-5 shadow-lg
          bottom-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px)+16px)]">
        <Plus />Nouvel événement
      </Button>

      {/* Créer / modifier */}
      <Modal open={modal === 'create' || modal === 'edit'} onClose={fermer}
        title={modal === 'edit' ? "Modifier l'événement" : 'Nouvel événement'}>
        {modal === 'edit' && editingEvent && (editingEvent.recurrence_group || editingEvent.import_session_id) && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {editingEvent.recurrence_group && <Badge variant="secondary"><Repeat />Série récurrente</Badge>}
            {editingEvent.import_session_id && <Badge variant="secondary"><Upload />Importé d'un .ics</Badge>}
          </div>
        )}
        <EventForm key={editingEvent?.id || editingEvent?.start_date || 'nouveau'} initial={editingEvent || {}} calendars={calendars}
          onSave={handleSave} onCancel={fermer}
          isRecurringSeries={modal === 'edit' && !!editingEvent?.recurrence_group} />
        {modal === 'edit' && editingEvent?.id && (
          <Button variant="ghost" className="w-full mt-2 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => handleDelete(editingEvent.id)}>
            <Trash2 />Supprimer cet événement
          </Button>
        )}
      </Modal>

      {/* Détail d'un jour (vue mois) */}
      <Modal open={modal === 'day'} onClose={() => setModal(null)}
        title={selectedDay ? format(selectedDay, 'EEEE d MMMM', { locale: fr }).replace(/^./, c => c.toUpperCase()) : ''}>
        <div className="flex flex-col gap-4">
          {selectedDay && getEventsForDay(selectedDay).length > 0 && (
            <ul className="rounded-xl border divide-y overflow-hidden">
              {getEventsForDay(selectedDay)
                .sort((a, b) => new Date(a.start_date) - new Date(b.start_date))
                .map(ev => (
                  <li key={ev.id}>
                    <button type="button" onClick={() => ouvrirEvenement(ev)}
                      className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-accent transition-colors">
                      <span className="w-1 self-stretch rounded-full bg-primary" aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{ev.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {ev.all_day ? 'Journée entière'
                            : `${format(parseISO(ev.start_date), 'HH:mm')} – ${format(parseISO(ev.end_date), 'HH:mm')}`}
                          {ev.location && ` · ${ev.location}`}
                        </p>
                      </div>
                      <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
            </ul>
          )}

          {selectedDay && getTasksForDay(selectedDay).length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">Devoirs et évaluations</p>
              <ul className="rounded-xl border divide-y overflow-hidden">
                {getTasksForDay(selectedDay).map(t => (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                    <span className={cn('mt-1', tachePrioritaire(t) ? 'text-warning' : 'text-muted-foreground')}>{symboleTache(t)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {t.subject && <span className="font-semibold text-foreground/80">{t.subject} · </span>}{getTaskType(t.task_type).label}
                      </p>
                      <p className={cn('font-medium break-words', t.completed && 'line-through text-muted-foreground')}>{t.title}</p>
                      <p className="text-sm text-muted-foreground">{format(parseISO(t.due_date), 'HH:mm')}</p>
                    </div>
                    {t.completed && <Badge variant="secondary">Fait</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Button variant="outline" onClick={() => openCreate(selectedDay)}><Plus />Ajouter un événement ce jour</Button>
        </div>
      </Modal>

      <Modal open={modal === 'import'} onClose={() => setModal(null)} title="Importer un fichier .ics">
        <ImportModal calendars={calendars} onImport={handleImport} onClose={() => setModal(null)} />
      </Modal>

      <Modal open={modal === 'manage'} onClose={() => { setModal(null); fetchCalendars(); }} title="Calendriers"
        description="Afficher, masquer, supprimer ; gérer les imports .ics.">
        <CalendarManager calendars={calendars} onRefresh={fetchCalendars} addToast={addToast} />
      </Modal>
    </div>
  );
}
