import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle, BellOff, BellRing, Check, ChevronDown, ChevronUp, Monitor, Moon, Pencil, Plus, RotateCcw, Save,
  Send, Smartphone, Sun, Trash2, X,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import useStore from '../../store/useStore';
import {
  getSettings, saveSettings,
  getCalendars, createCalendar, updateCalendar, deleteCalendar,
  getImportSessions, deleteImportSession,
  getVapidPublicKey, subscribePush, unsubscribePush,
  getPushSubscriptions, deletePushSubscription, testPushNotification,
  saveNotificationPrefs,
} from '../../utils/api';
import { choisirTheme, lireTheme } from '@/lib/theme';
import Page, { MenuSecondaire } from '../app/Page';
import { Champ, Interrupteur, Segment, SelectNatif } from '../app/Champs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

// Réglages : une seule action principale, « Enregistrer », visible seulement quand
// quelque chose a changé (matières, nom de l'application, préférences de rappels).
// Les actions immédiates (calendriers, appareils, thème) s'appliquent sans enregistrer.

// ─── Carte de section ───────────────────────────────────────────────────────
function Carte({ titre, description, children, action }) {
  return (
    <section className="rounded-xl border bg-card shadow-xs">
      <div className="flex items-start gap-3 px-4 md:px-5 pt-4 md:pt-5 pb-3">
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold">{titre}</h2>
          {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
        </div>
        {action}
      </div>
      <div className="px-4 md:px-5 pb-4 md:pb-5">{children}</div>
    </section>
  );
}

// ─── Thème (appliqué tout de suite, gardé sur cet appareil) ────────────────
const THEMES = [
  { valeur: 'systeme', libelle: 'Système', icone: Monitor },
  { valeur: 'light', libelle: 'Clair', icone: Sun },
  { valeur: 'dark', libelle: 'Sombre', icone: Moon },
];

function ChoixTheme() {
  const [theme, setTheme] = useState(lireTheme);
  const choisir = (id) => { setTheme(id); choisirTheme(id); };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium" id="theme-libelle">Thème</span>
      <Segment libelle="Thème" valeur={theme} onChange={choisir} options={THEMES} className="w-full sm:w-auto" />
    </div>
  );
}

// ─── Matières ───────────────────────────────────────────────────────────────
function SubjectsManager({ subjects, onChange }) {
  const [newSubject, setNewSubject] = useState('');
  const [editIndex, setEditIndex]   = useState(null);
  const [editValue, setEditValue]   = useState('');

  const add = (e) => {
    e?.preventDefault();
    const v = newSubject.trim();
    if (!v || subjects.includes(v)) return;
    onChange([...subjects, v]);
    setNewSubject('');
  };
  const remove = (i) => onChange(subjects.filter((_, idx) => idx !== i));
  const startEdit = (i) => { setEditIndex(i); setEditValue(subjects[i]); };
  const confirmEdit = () => {
    const v = editValue.trim();
    if (!v) { setEditIndex(null); return; }
    const updated = [...subjects];
    updated[editIndex] = v;
    onChange(updated);
    setEditIndex(null);
  };
  const move = (i, delta) => {
    const j = i + delta;
    if (j < 0 || j >= subjects.length) return;
    const s = [...subjects]; [s[i], s[j]] = [s[j], s[i]]; onChange(s);
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border divide-y max-h-80 overflow-y-auto">
        {subjects.map((s, i) => (
          <li key={`${s}-${i}`} className="flex items-center gap-1 pl-3 pr-1 min-h-12">
            {editIndex === i ? (
              <>
                <Input aria-label={`Renommer ${s}`} value={editValue} autoFocus className="flex-1 h-9 my-1.5"
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditIndex(null); }} />
                <Button variant="ghost" size="icon" onClick={confirmEdit} aria-label="Valider"><Check /></Button>
                <Button variant="ghost" size="icon" onClick={() => setEditIndex(null)} aria-label="Annuler"><X /></Button>
              </>
            ) : (
              <>
                <span className="flex-1 min-w-0 text-sm break-words py-2">{s}</span>
                <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Monter ${s}`}><ChevronUp /></Button>
                <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" onClick={() => move(i, 1)} disabled={i === subjects.length - 1} aria-label={`Descendre ${s}`}><ChevronDown /></Button>
                <MenuSecondaire discret libelle={`Actions pour ${s}`} items={[
                  { libelle: 'Renommer', icone: Pencil, onClick: () => startEdit(i) },
                  { libelle: 'Retirer', icone: Trash2, destructif: true, onClick: () => remove(i) },
                ]} />
              </>
            )}
          </li>
        ))}
        {subjects.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Aucune matière.</li>}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <Input aria-label="Nouvelle matière" placeholder="Nouvelle matière…" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} />
        <Button type="submit" variant="outline" disabled={!newSubject.trim()}><Plus />Ajouter</Button>
      </form>
    </div>
  );
}

// ─── Calendriers (actions immédiates) ───────────────────────────────────────
function CalendarsManager({ addToast }) {
  const [calendars, setCalendars] = useState([]);
  const [nouveau, setNouveau]     = useState('');
  const [editId, setEditId]       = useState(null);
  const [editVal, setEditVal]     = useState({});
  const [sessions, setSessions]   = useState({});
  const [openSess, setOpenSess]   = useState(null);

  const load = useCallback(async () => {
    const res = await getCalendars();
    setCalendars(res.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!nouveau.trim()) return;
    await createCalendar({ name: nouveau.trim(), color: '#6366f1' });
    setNouveau('');
    load(); addToast('Calendrier créé');
  };

  const handleEdit = (cal) => { setEditId(cal.id); setEditVal({ name: cal.name, color: cal.color }); };
  const confirmEdit = async () => {
    const cal = calendars.find((c) => c.id === editId);
    await updateCalendar(editId, { ...cal, ...editVal });
    setEditId(null); load(); addToast('Calendrier mis à jour');
  };

  const handleDelete = async (cal) => {
    if (!confirm(`Supprimer "${cal.name}" et TOUS ses événements (${cal.event_count}) ?`)) return;
    await deleteCalendar(cal.id);
    load(); addToast('Calendrier supprimé');
  };

  const loadSessions = async (calId) => {
    if (openSess === calId) { setOpenSess(null); return; }
    const res = await getImportSessions(calId);
    setSessions((s) => ({ ...s, [calId]: res.data }));
    setOpenSess(calId);
  };

  const handleDeleteSession = async (calId, sessionId, filename) => {
    if (!confirm(`Supprimer l'import "${filename}" et tous ses événements ?`)) return;
    await deleteImportSession(calId, sessionId);
    const res = await getImportSessions(calId);
    setSessions((s) => ({ ...s, [calId]: res.data }));
    load(); addToast('Import supprimé');
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-lg border divide-y">
        {calendars.map((cal) => (
          <li key={cal.id}>
            <div className="flex items-center gap-2 pl-3 pr-1 min-h-14">
              <span aria-hidden="true" className="size-3 rounded-full shrink-0" style={{ backgroundColor: cal.color }} />
              {editId === cal.id ? (
                <>
                  <Input aria-label="Nom du calendrier" className="flex-1 h-9 my-2" value={editVal.name} autoFocus
                    onChange={(e) => setEditVal((v) => ({ ...v, name: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditId(null); }} />
                  <Button variant="ghost" size="icon" onClick={confirmEdit} aria-label="Valider"><Check /></Button>
                  <Button variant="ghost" size="icon" onClick={() => setEditId(null)} aria-label="Annuler"><X /></Button>
                </>
              ) : (
                <>
                  <div className="flex-1 min-w-0 py-2">
                    <p className="text-sm font-medium truncate">{cal.name}</p>
                    <p className="text-xs text-muted-foreground">{cal.event_count} événement(s)</p>
                  </div>
                  {cal.session_count > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => loadSessions(cal.id)} aria-expanded={openSess === cal.id}>
                      Imports <Badge variant="secondary" className="tabular-nums">{cal.session_count}</Badge>
                    </Button>
                  )}
                  <MenuSecondaire discret libelle={`Actions pour ${cal.name}`} items={[
                    { libelle: 'Renommer', icone: Pencil, onClick: () => handleEdit(cal) },
                    { separateur: true },
                    { libelle: 'Supprimer', icone: Trash2, destructif: true, onClick: () => handleDelete(cal) },
                  ]} />
                </>
              )}
            </div>

            {openSess === cal.id && sessions[cal.id] && (
              <div className="border-t bg-muted/40 px-3 py-3 flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">Imports .ics : supprimer un import retire tous ses événements.</p>
                {sessions[cal.id].length === 0
                  ? <p className="text-xs text-muted-foreground">Aucun import enregistré.</p>
                  : sessions[cal.id].map((s) => (
                    <div key={s.id} className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{s.filename}</p>
                        <p className="text-xs text-muted-foreground">
                          {s.imported_count} événements · importé le {format(parseISO(s.created_at), "d MMM yyyy 'à' HH'h'mm", { locale: fr })}
                        </p>
                      </div>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() => handleDeleteSession(cal.id, s.id, s.filename)} aria-label={`Supprimer l'import ${s.filename}`}>
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
              </div>
            )}
          </li>
        ))}
        {calendars.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">Aucun calendrier.</li>}
      </ul>
      <form onSubmit={handleCreate} className="flex gap-2">
        <Input aria-label="Nom du nouveau calendrier" placeholder="Nouveau calendrier…" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
        <Button type="submit" variant="outline" disabled={!nouveau.trim()}><Plus />Créer</Button>
      </form>
    </div>
  );
}

// ─── Notifications push (actions immédiates) ────────────────────────────────
function NotificationsManager({ addToast }) {
  const [isSupported, setIsSupported]     = useState(false);
  const [isSubscribed, setIsSubscribed]   = useState(false);
  const [isLoading, setIsLoading]         = useState(true);
  const [isPWA, setIsPWA]                 = useState(false);
  const [subscriptions, setSubscriptions] = useState([]);
  const [testing, setTesting]             = useState(false);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
    setIsPWA(isStandalone);

    const checkPushSupport = async () => {
      if (!('serviceWorker' in navigator)) {
        setIsSupported(false);
        setIsLoading(false);
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const supported = !!reg.pushManager;
        setIsSupported(supported);
        if (supported) checkSubscription();
        else setIsLoading(false);
      } catch {
        setIsSupported(false);
        setIsLoading(false);
      }
    };
    checkPushSupport();
  }, []);

  const checkSubscription = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setIsSubscribed(!!sub);
      const res = await getPushSubscriptions();
      setSubscriptions(res.data);
    } catch (err) {
      console.error('[Push] Erreur vérification:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubscribe = async () => {
    setIsLoading(true);
    try {
      if ('Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          addToast('Permission de notification refusée', 'error');
          setIsLoading(false);
          return;
        }
      }
      const keyRes = await getVapidPublicKey();
      const applicationServerKey = urlBase64ToUint8Array(keyRes.data.publicKey);
      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      await subscribePush(subscription.toJSON(), getDeviceName());
      setIsSubscribed(true);
      addToast('Notifications activées');
      const res = await getPushSubscriptions();
      setSubscriptions(res.data);
    } catch (err) {
      console.error('[Push] Erreur inscription:', err);
      addToast("Erreur lors de l'activation des notifications", 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnsubscribe = async () => {
    setIsLoading(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setIsSubscribed(false);
      addToast('Notifications désactivées');
      const res = await getPushSubscriptions();
      setSubscriptions(res.data);
    } catch (err) {
      console.error('[Push] Erreur désinscription:', err);
      addToast('Erreur lors de la désactivation', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testPushNotification();
      const { sent, failed } = res.data;
      addToast(`Notification test envoyée (${sent} succès, ${failed} échecs)`);
    } catch {
      addToast('Erreur envoi de test', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleDeleteDevice = async (id) => {
    try {
      await deletePushSubscription(id);
      setSubscriptions((s) => s.filter((sub) => sub.id !== id));
      addToast('Appareil supprimé');
    } catch {
      addToast('Erreur suppression', 'error');
    }
  };

  if (isLoading && !isSupported) return <Skeleton className="h-16 rounded-lg" />;

  if (!isSupported) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-warning-foreground">
          <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Notifications non disponibles</p>
            <p className="text-xs">
              {!isPWA
                ? "Pour recevoir des notifications push sur iPhone, tu dois d'abord installer cette app : ouvre le menu de partage Safari, puis \"Sur l'écran d'accueil\"."
                : "Ton navigateur ne supporte pas les notifications push. Assure-toi d'utiliser iOS 16.4+ et HTTPS."}
            </p>
          </div>
        </div>
        {!isPWA && (
          <div className="rounded-lg border px-4 py-3">
            <p className="text-sm font-medium mb-2">Comment installer l'app :</p>
            <ol className="text-sm text-muted-foreground flex flex-col gap-1 list-decimal list-inside">
              <li>Ouvre cette page dans <strong className="text-foreground">Safari</strong> sur ton iPhone</li>
              <li>Appuie sur le bouton de partage (rectangle avec flèche vers le haut)</li>
              <li>Fais défiler et appuie sur <strong className="text-foreground">"Sur l'écran d'accueil"</strong></li>
              <li>Confirme avec <strong className="text-foreground">"Ajouter"</strong></li>
              <li>Ouvre l'app depuis l'écran d'accueil et active les notifications ici</li>
            </ol>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-lg border px-4 py-3">
        {isSubscribed
          ? <BellRing aria-hidden="true" className="size-5 text-success shrink-0" />
          : <BellOff aria-hidden="true" className="size-5 text-muted-foreground shrink-0" />}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{isSubscribed ? 'Activées sur cet appareil' : 'Désactivées sur cet appareil'}</p>
          <p className="text-xs text-muted-foreground">
            {isSubscribed ? 'Tu recevras les rappels configurés ci-dessous.' : 'Active-les pour ne rien manquer.'}
          </p>
        </div>
        <Button variant={isSubscribed ? 'outline' : 'default'} size="sm" disabled={isLoading}
          onClick={isSubscribed ? handleUnsubscribe : handleSubscribe}>
          {isLoading ? '…' : isSubscribed ? 'Désactiver' : 'Activer'}
        </Button>
      </div>

      {subscriptions.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Appareils inscrits <Badge variant="secondary" className="ml-1 tabular-nums">{subscriptions.length}</Badge></p>
            {isSubscribed && (
              <Button variant="ghost" size="sm" onClick={handleTest} disabled={testing}><Send />{testing ? 'Envoi…' : 'Tester'}</Button>
            )}
          </div>
          <ul className="rounded-lg border divide-y">
            {subscriptions.map((sub) => (
              <li key={sub.id} className="flex items-center gap-3 pl-3 pr-1 min-h-12">
                <Smartphone aria-hidden="true" className="size-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0 py-2">
                  <p className="text-sm font-medium truncate">{sub.device_name}</p>
                  <p className="text-xs text-muted-foreground">Inscrit le {format(parseISO(sub.created_at), 'd MMM yyyy', { locale: fr })}</p>
                </div>
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
                  onClick={() => handleDeleteDevice(sub.id)} aria-label={`Retirer ${sub.device_name}`}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Préférences de notifications (quand/quoi notifier) ─────────────────────
const DEFAULT_NOTIF_PREFS = {
  cours:   { enabled: true, minutesBefore: 5, smartBreak: true },
  devoirs: { enabled: true, reminderTime: '19:00' },
  events:  { enabled: true, minutesBefore: 15 },
  overdue: { enabled: true },
  grades:  { enabled: true, checkInterval: 5 },
};

const COURSE_MINUTE_OPTIONS = [2, 3, 5, 10, 15, 20, 30];
const EVENT_MINUTE_OPTIONS = [5, 10, 15, 20, 30, 60];
const GRADES_INTERVAL_OPTIONS = [1, 2, 5, 10, 15, 30, 60];

function sanitizeNumericOption(value, options, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return options.includes(parsed) ? parsed : fallback;
}

// Utilitaires pour les notifications
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getDeviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Appareil inconnu';
}


// Fusionne les préférences enregistrées avec les valeurs par défaut (options numériques validées)
function normaliserPrefs(saved) {
  const p = DEFAULT_NOTIF_PREFS;
  if (!saved) return p;
  return {
    cours: {
      ...p.cours, ...saved.cours,
      minutesBefore: sanitizeNumericOption(saved.cours?.minutesBefore, COURSE_MINUTE_OPTIONS, p.cours.minutesBefore),
    },
    devoirs: { ...p.devoirs, ...saved.devoirs },
    events: {
      ...p.events, ...saved.events,
      minutesBefore: sanitizeNumericOption(saved.events?.minutesBefore, EVENT_MINUTE_OPTIONS, p.events.minutesBefore),
    },
    overdue: { ...p.overdue, ...saved.overdue },
    grades: {
      ...p.grades, ...saved.grades,
      checkInterval: sanitizeNumericOption(saved.grades?.checkInterval, GRADES_INTERVAL_OPTIONS, p.grades.checkInterval),
    },
  };
}

// Une préférence : interrupteur, puis ses options quand elle est active
function Preference({ titre, description, enabled, onToggle, children }) {
  return (
    <li className="px-4 py-3 flex flex-col gap-3">
      <Interrupteur libelle={titre} aide={description} checked={enabled} onChange={onToggle} />
      {enabled && children && <div className="flex flex-col gap-3 pl-0 sm:pl-4 sm:border-l-2 sm:ml-1">{children}</div>}
    </li>
  );
}

// Ligne d'option : libellé à gauche, contrôle compact à droite
function Option({ libelle, children }) {
  const id = React.useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm text-muted-foreground">{libelle}</label>
      {React.cloneElement(React.Children.only(children), { id })}
    </div>
  );
}

function SelectMinutes({ valeur, options, onChange, id }) {
  return (
    <SelectNatif id={id} value={valeur} onChange={(e) => onChange(e.target.value)} className="w-28 shrink-0">
      {options.map((v) => <option key={v} value={v}>{v} min</option>)}
    </SelectNatif>
  );
}

function NotificationPrefs({ prefs, update }) {
  const gapsActif = useStore((s) => s.modules?.gaps !== false);
  const minutes = (cat, cle, options) => (
    <SelectMinutes valeur={sanitizeNumericOption(prefs[cat][cle], options, DEFAULT_NOTIF_PREFS[cat][cle])} options={options}
      onChange={(v) => update(cat, cle, sanitizeNumericOption(v, options, DEFAULT_NOTIF_PREFS[cat][cle]))} />
  );
  return (
    <ul className="rounded-lg border divide-y">
      <Preference titre="Rappel de cours" description="Notification avant chaque cours avec la salle"
        enabled={prefs.cours.enabled} onToggle={(v) => update('cours', 'enabled', v)}>
        <Option libelle="Minutes avant le cours">{minutes('cours', 'minutesBefore', COURSE_MINUTE_OPTIONS)}</Option>
        <Interrupteur libelle="Pause intelligente" aide="Si pause avant le cours, notifier au début de la pause"
          checked={prefs.cours.smartBreak} onChange={(v) => update('cours', 'smartBreak', v)} />
      </Preference>
      <Preference titre="Rappel de devoirs" description="Notification la veille des devoirs, tests et labos"
        enabled={prefs.devoirs.enabled} onToggle={(v) => update('devoirs', 'enabled', v)}>
        <Option libelle="Heure (la veille)">
          <Input type="time" value={prefs.devoirs.reminderTime} onChange={(e) => update('devoirs', 'reminderTime', e.target.value)} className="w-28 shrink-0" />
        </Option>
      </Preference>
      <Preference titre="Rappel d'événements" description="Notification avant les événements personnels"
        enabled={prefs.events.enabled} onToggle={(v) => update('events', 'enabled', v)}>
        <Option libelle="Minutes avant l'événement">{minutes('events', 'minutesBefore', EVENT_MINUTE_OPTIONS)}</Option>
      </Preference>
      {gapsActif && (
        <Preference titre="Notes GAPS" description="Notification quand une nouvelle note est publiée"
          enabled={prefs.grades.enabled} onToggle={(v) => update('grades', 'enabled', v)}>
          <Option libelle="Vérification toutes les">{minutes('grades', 'checkInterval', GRADES_INTERVAL_OPTIONS)}</Option>
        </Preference>
      )}
      <Preference titre="Tâches en retard" description="Devoirs, labos et projets non rendus (8h et 14h), pas les tests"
        enabled={prefs.overdue.enabled} onToggle={(v) => update('overdue', 'enabled', v)} />
    </ul>
  );
}

const MATIERES_DEFAUT = ['Maths', 'Physique', 'Chimie', 'Info', 'Électronique', 'Anglais', 'Français', 'Histoire', 'Autres'];

// ─── Page principale ────────────────────────────────────────────────────────
export default function Settings() {
  const { subjects, setSubjects, settings, setSettings, addToast } = useStore();
  const [localSubjects, setLocalSubjects] = useState(subjects);
  const [localSettings, setLocalSettings] = useState(settings);
  const [prefs, setPrefs]                 = useState(DEFAULT_NOTIF_PREFS);
  const [prefsChargees, setPrefsChargees] = useState(false);
  const [dirty, setDirty]                 = useState(false);
  const [prefsDirty, setPrefsDirty]       = useState(false);
  const [saving, setSaving]               = useState(false);

  useEffect(() => {
    getSettings().then((res) => {
      if (res.data.subjects) {
        setSubjects(res.data.subjects);
        setLocalSubjects(res.data.subjects);
      }
      if (res.data.appSettings) {
        setSettings(res.data.appSettings);
        setLocalSettings((prev) => ({ ...prev, ...res.data.appSettings }));
      }
      setPrefs(normaliserPrefs(res.data.notificationPrefs));
    }).catch(() => {}).finally(() => setPrefsChargees(true));
  }, []);

  const handleSubjectsChange = (s) => { setLocalSubjects(s); setDirty(true); };
  const handleSettingChange = (key, val) => { setLocalSettings((s) => ({ ...s, [key]: val })); setDirty(true); };
  const updatePref = (category, key, value) => {
    setPrefs((p) => ({ ...p, [category]: { ...p[category], [key]: value } }));
    setPrefsDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (dirty) {
        await saveSettings({ subjects: localSubjects, appSettings: localSettings });
        setSubjects(localSubjects);
        setSettings(localSettings);
        setDirty(false);
      }
      if (prefsDirty) {
        await saveNotificationPrefs(prefs);
        setPrefsDirty(false);
      }
      addToast('Réglages enregistrés');
    } catch {
      addToast("Erreur lors de l'enregistrement", 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setLocalSubjects(MATIERES_DEFAUT);
    setDirty(true);
    addToast('Matières réinitialisées (enregistrer pour confirmer)');
  };

  const aEnregistrer = dirty || prefsDirty;

  return (
    <Page titre="Réglages" sousTitre={aEnregistrer ? 'Modifications non enregistrées' : 'Personnalise ton application'}
      action={aEnregistrer ? { libelle: saving ? 'Enregistrement…' : 'Enregistrer', icone: Save, onClick: handleSave, disabled: saving } : undefined}
      menu={[{ libelle: 'Réinitialiser les matières', icone: RotateCcw, onClick: handleReset }]}>
      <div className="flex flex-col gap-4">
        <Carte titre="Matières" description="Elles apparaissent dans les devoirs, le calendrier et les fichiers.">
          <SubjectsManager subjects={localSubjects} onChange={handleSubjectsChange} />
        </Carte>

        <Carte titre="Calendriers" description="Supprime un import .ics pour retirer d'un coup tous les cours importés. Appliqué immédiatement.">
          <CalendarsManager addToast={addToast} />
        </Carte>

        <Carte titre="Notifications push" description="Rappels sur ton iPhone pour les devoirs, tests et événements à venir.">
          <NotificationsManager addToast={addToast} />
        </Carte>

        <Carte titre="Préférences de rappels" description="Quand et pour quoi tu reçois une notification.">
          {prefsChargees ? <NotificationPrefs prefs={prefs} update={updatePref} /> : <Skeleton className="h-64 rounded-lg" />}
        </Carte>

        <Carte titre="Apparence" description="Le thème s'applique tout de suite, sur cet appareil.">
          <div className="flex flex-col gap-5">
            <ChoixTheme />
            <Champ libelle="Nom de l'application" className="sm:max-w-xs">
              <Input value={localSettings.appName || ''} onChange={(e) => handleSettingChange('appName', e.target.value)} placeholder="Gestion de cours" />
            </Champ>
          </div>
        </Carte>

        <Carte titre="À propos">
          <dl className="text-sm divide-y">
            {[
              ['Version', <span className="font-mono">1.0.0</span>],
              ['Stack', 'React + Node.js + SQLite'],
              ['Base de données', <span className="font-mono">/data/cours.db</span>],
              ['Hébergement', 'Auto-hébergé (Proxmox/Docker)'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </Carte>
      </div>
    </Page>
  );
}
