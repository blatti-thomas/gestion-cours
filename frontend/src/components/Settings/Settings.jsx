import { BellOff, BellRing, Monitor, Moon, Sun } from 'lucide-react';
import React, { useEffect, useState, useCallback } from 'react';
import useStore from '../../store/useStore';
import {
  getSettings, saveSettings,
  getCalendars, createCalendar, updateCalendar, deleteCalendar,
  getImportSessions, deleteImportSession,
  getVapidPublicKey, subscribePush, unsubscribePush,
  getPushSubscriptions, deletePushSubscription, testPushNotification,
  saveNotificationPrefs,
} from '../../utils/api';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { IconeAlerte } from '../../ui';

// ─── Section wrapper ────────────────────────────────────────────────────────
function Section({ icon: Icon, title, description, children }) {
  return (
    <section className="bg-ax-carbon border border-ax-iron rounded-ax-md shadow-ax-hairline p-ax-card-compact md:p-ax-card flex flex-col gap-ax-2">
      <div className="flex flex-col gap-ax-half pb-ax-2 border-b border-ax-iron">
        <h2 className="text-ax-heading-sm font-semibold">{title}</h2>
        {description && <p className="text-ax-caption text-ax-fog">{description}</p>}
      </div>
      {children}
    </section>
  );
}

// Thème : suit le système par défaut ; un choix manuel est gardé sur cet appareil
// (localStorage.theme, appliqué avant le premier rendu par index.html).
const THEMES = [
  { id: 'systeme', libelle: 'Système', Icone: Monitor },
  { id: 'light', libelle: 'Clair', Icone: Sun },
  { id: 'dark', libelle: 'Sombre', Icone: Moon },
];

function ChoixTheme() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('theme') || 'systeme'; } catch { return 'systeme'; }
  });
  const choisir = (id) => {
    setTheme(id);
    try {
      if (id === 'systeme') localStorage.removeItem('theme'); else localStorage.setItem('theme', id);
    } catch { /* stockage indisponible : choix limité à la session */ }
    if (id === 'systeme') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', id);
  };
  return (
    <div>
      <p className="block text-ax-small font-medium text-ax-chalk mb-ax-1" id="theme-libelle">Thème</p>
      <div role="radiogroup" aria-labelledby="theme-libelle" className="inline-flex p-0.5 gap-0.5 rounded-ax-sm bg-ax-graphite border border-ax-iron">
        {THEMES.map(({ id, libelle, Icone }) => (
          <button key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => choisir(id)}
            className={`flex items-center gap-ax-half px-ax-2 min-h-10 rounded-ax-xs text-ax-small font-medium transition-colors duration-ax-fast
              ${theme === id ? 'bg-ax-carbon text-ax-paper shadow-ax-hairline' : 'text-ax-fog hover:text-ax-paper'}`}>
            <Icone aria-hidden="true" size={16} />{libelle}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Gestion des matières ───────────────────────────────────────────────────
function SubjectsManager({ subjects, onChange }) {
  const [newSubject, setNewSubject] = useState('');
  const [editIndex, setEditIndex]   = useState(null);
  const [editValue, setEditValue]   = useState('');

  const add = () => {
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

  const moveUp   = (i) => { if (i === 0) return; const s = [...subjects]; [s[i-1],s[i]] = [s[i],s[i-1]]; onChange(s); };
  const moveDown = (i) => { if (i === subjects.length-1) return; const s = [...subjects]; [s[i],s[i+1]] = [s[i+1],s[i]]; onChange(s); };

  return (
    <div className="space-y-3">
      {/* Liste */}
      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
        {subjects.map((s, i) => (
          // Téléphone : le nom sur sa propre ligne, les actions en dessous ; une seule ligne dès 640 px
          <div key={i} className="flex flex-wrap items-center gap-x-ax-2 px-ax-2 rounded-ax-sm bg-ax-carbon border border-ax-iron">
            {editIndex === i ? (
              <input
                className="input basis-full sm:basis-0 flex-1 min-w-0 my-ax-1"
                value={editValue}
                autoFocus
                onChange={e => setEditValue(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditIndex(null); }}
              />
            ) : (
              <span className="basis-full sm:basis-0 flex-1 min-w-0 break-words text-ax-body text-ax-paper pt-ax-1 sm:pt-0">{s}</span>
            )}

            {/* Ordre */}
            <div className="flex gap-ax-2">
              <button type="button" onClick={() => moveUp(i)} disabled={i === 0} aria-label={`Monter ${s}`} className="text-ax-caption text-ax-fog hover:text-ax-paper disabled:text-ax-pewter min-h-ax-touch">Monter</button>
              <button type="button" onClick={() => moveDown(i)} disabled={i === subjects.length - 1} aria-label={`Descendre ${s}`} className="text-ax-caption text-ax-fog hover:text-ax-paper disabled:text-ax-pewter min-h-ax-touch">Desc.</button>
            </div>
            <span className="flex-1 sm:hidden" />

            <div className="flex gap-ax-2 flex-shrink-0">
              {editIndex === i ? (
                <>
                  <button type="button" onClick={confirmEdit} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">OK</button>
                  <button type="button" onClick={() => setEditIndex(null)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Annuler</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => startEdit(i)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Modifier</button>
                  <button type="button" onClick={() => remove(i)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Retirer</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Ajouter */}
      <div className="flex gap-2">
        <input
          className="input text-sm flex-1"
          placeholder="Nouvelle matière..."
          value={newSubject}
          onChange={e => setNewSubject(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && add()}
        />
        <button type="button" onClick={add} className="btn-secondaire">Ajouter</button>
      </div>
    </div>
  );
}

// ─── Gestion des calendriers ────────────────────────────────────────────────
function CalendarsManager({ addToast }) {
  const [calendars, setCalendars]   = useState([]);
  const [creating, setCreating]     = useState(false);
  const [newCal, setNewCal]         = useState({ name: '', color: '#6366f1' });
  const [editId, setEditId]         = useState(null);
  const [editVal, setEditVal]       = useState({});
  const [sessions, setSessions]     = useState({});
  const [openSess, setOpenSess]     = useState(null);

  const load = useCallback(async () => {
    const res = await getCalendars();
    setCalendars(res.data);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!newCal.name.trim()) return;
    await createCalendar(newCal);
    setCreating(false); setNewCal({ name: '', color: '#6366f1' });
    load(); addToast('Calendrier créé');
  };

  const handleEdit = (cal) => { setEditId(cal.id); setEditVal({ name: cal.name, color: cal.color }); };

  const confirmEdit = async () => {
    const cal = calendars.find(c => c.id === editId);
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
    setSessions(s => ({ ...s, [calId]: res.data }));
    setOpenSess(calId);
  };

  const handleDeleteSession = async (calId, sessionId, filename) => {
    if (!confirm(`Supprimer l'import "${filename}" et tous ses événements ?`)) return;
    await deleteImportSession(calId, sessionId);
    const res = await getImportSessions(calId);
    setSessions(s => ({ ...s, [calId]: res.data }));
    load(); addToast('Import supprimé');
  };

  return (
    <div className="space-y-3">
      {calendars.map(cal => (
        <div key={cal.id} className="rounded-xl border border-slate-700 overflow-hidden">
          {/* En-tête calendrier */}
          <div className="flex items-center gap-3 p-3 bg-surface-700/30">
            {editId === cal.id ? (
              <>
                <input className="input text-sm flex-1 py-1"
                  value={editVal.name} autoFocus
                  onChange={e => setEditVal(v => ({ ...v, name: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditId(null); }} />
                <button type="button" onClick={confirmEdit} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">OK</button>
                <button type="button" onClick={() => setEditId(null)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Annuler</button>
              </>
            ) : (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200">{cal.name}</p>
                  <p className="text-xs text-slate-500">{cal.event_count} événement(s)</p>
                </div>
                <div className="flex items-center gap-1">
                  {cal.session_count > 0 && (
                    <button onClick={() => loadSessions(cal.id)}
                      className="text-xs px-2 py-1 rounded bg-surface-600 text-slate-400 hover:text-ax-paper hover:bg-surface-600 transition-colors">
                      {openSess === cal.id ? 'Fermer les imports' : `Imports (${cal.session_count})`}
                    </button>
                  )}
                  <button type="button" onClick={() => handleEdit(cal)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Renommer</button>
                  <button type="button" onClick={() => handleDelete(cal)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Supprimer</button>
                </div>
              </>
            )}
          </div>

          {/* Sessions d'import */}
          {openSess === cal.id && sessions[cal.id] && (
            <div className="border-t border-slate-700 bg-surface-800/60 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-500 tracking-wider mb-2">
                Imports .ics — supprimer un import retire tous ses événements
              </p>
              {sessions[cal.id].length === 0
                ? <p className="text-xs text-slate-600 italic">Aucun import enregistré</p>
                : sessions[cal.id].map(s => (
                  <div key={s.id} className="flex items-center gap-3 py-2 px-3 rounded-lg bg-surface-700/40 border border-slate-700/50">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-300 font-medium truncate">{s.filename}</p>
                      <p className="text-xs text-slate-500">
                        {s.imported_count} événements · importé le {format(parseISO(s.created_at), "d MMM yyyy 'à' HH'h'mm", { locale: fr })}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteSession(cal.id, s.id, s.filename)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors flex-shrink-0">
                       Supprimer
                    </button>
                  </div>
                ))
              }
            </div>
          )}
        </div>
      ))}

      {/* Créer un calendrier */}
      {creating ? (
        <div className="rounded-ax-sm border border-ax-slate p-ax-2 flex flex-col gap-ax-2">
          <p className="text-xs font-semibold text-accent-light tracking-wider">Nouveau calendrier</p>
          <input className="input text-sm" placeholder="Nom du calendrier" autoFocus
            value={newCal.name} onChange={e => setNewCal(n => ({ ...n, name: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleCreate()} />
          <div className="flex items-center gap-3">
            <button type="button" onClick={handleCreate} className="btn-secondaire">Créer</button>
            <button type="button" onClick={() => setCreating(false)} className="btn-ghost">Annuler</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setCreating(true)} className="btn-secondaire w-full">
           Nouveau calendrier
        </button>
      )}
    </div>
  );
}

// ─── Gestion des notifications push ─────────────────────────────────────────
function NotificationsManager({ addToast }) {
  const [isSupported, setIsSupported]       = useState(false);
  const [isSubscribed, setIsSubscribed]     = useState(false);
  const [isLoading, setIsLoading]           = useState(true);
  const [isPWA, setIsPWA]                   = useState(false);
  const [subscriptions, setSubscriptions]   = useState([]);
  const [showDevices, setShowDevices]        = useState(false);
  const [testing, setTesting]               = useState(false);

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
        if (supported) {
          checkSubscription();
        } else {
          setIsLoading(false);
        }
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
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      await subscribePush(subscription.toJSON(), getDeviceName());
      setIsSubscribed(true);
      addToast('Notifications activées !');
      const res = await getPushSubscriptions();
      setSubscriptions(res.data);
    } catch (err) {
      console.error('[Push] Erreur inscription:', err);
      addToast('Erreur lors de l\'activation des notifications', 'error');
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
      setSubscriptions(s => s.filter(sub => sub.id !== id));
      addToast('Appareil supprimé');
    } catch {
      addToast('Erreur suppression', 'error');
    }
  };

  // Pas supporté
  if (!isSupported) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 p-4 rounded-xl bg-surface-700/30 border border-slate-600">
          <div>
            <p className="text-sm font-bold text-slate-100"><IconeAlerte />Notifications non disponibles</p>
            <p className="text-xs text-slate-400 mt-1">
              {!isPWA
                ? "Pour recevoir des notifications push sur iPhone, tu dois d'abord installer cette app : ouvre le menu de partage Safari, puis \"Sur l'écran d'accueil\"."
                : "Ton navigateur ne supporte pas les notifications push. Assure-toi d'utiliser iOS 16.4+ et HTTPS."
              }
            </p>
          </div>
        </div>
        {!isPWA && (
          <div className="p-4 rounded-xl bg-surface-700/30 border border-slate-700/50">
            <p className="text-sm font-semibold text-slate-300 mb-2">Comment installer l'app :</p>
            <ol className="text-xs text-slate-400 space-y-1 list-decimal list-inside">
              <li>Ouvre cette page dans <strong>Safari</strong> sur ton iPhone</li>
              <li>Appuie sur le bouton de partage (rectangle avec flèche vers le haut)</li>
              <li>Fais défiler et appuie sur <strong>"Sur l'écran d'accueil"</strong></li>
              <li>Confirme avec <strong>"Ajouter"</strong></li>
              <li>Ouvre l'app depuis l'écran d'accueil et active les notifications ici</li>
            </ol>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Statut et toggle */}
      <div className="flex items-center justify-between p-4 rounded-xl bg-surface-700/30 border border-slate-700/50">
        <div className="flex items-center gap-3">
          {isSubscribed ? <BellRing aria-hidden="true" size={20} className="text-ax-ok" /> : <BellOff aria-hidden="true" size={20} className="text-ax-steel" />}
          <div>
            <p className="text-sm font-medium text-slate-200">
              {isSubscribed ? 'Notifications activées' : 'Notifications désactivées'}
            </p>
            <p className="text-xs text-slate-500">
              {isSubscribed
                ? 'Tu recevras des rappels configurés ci-dessous'
                : 'Active les notifications pour ne rien manquer'
              }
            </p>
          </div>
        </div>
        <button
          onClick={isSubscribed ? handleUnsubscribe : handleSubscribe}
          disabled={isLoading}
          className="btn-secondaire"
        >
          {isLoading ? '…' : isSubscribed ? 'Désactiver' : 'Activer'}
        </button>
      </div>

      {/* Actions */}
      {isSubscribed && (
        <div className="flex gap-2">
          <button onClick={handleTest} disabled={testing}
            className="btn-secondaire flex-1">
            {testing
              ? <> Envoi...</>
              : <> Tester</>
            }
          </button>
          <button onClick={() => setShowDevices(!showDevices)}
            className="btn-ghost" aria-expanded={showDevices}>
            Appareils ({subscriptions.length})
          </button>
        </div>
      )}

      {/* Liste des appareils */}
      {showDevices && subscriptions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500 tracking-wider">Appareils inscrits</p>
          {subscriptions.map(sub => (
            <div key={sub.id} className="flex items-center gap-3 p-3 rounded-lg bg-surface-700/40 border border-slate-700/50">

              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-300 font-medium truncate">{sub.device_name}</p>
                <p className="text-xs text-slate-500">
                  Inscrit le {format(parseISO(sub.created_at), "d MMM yyyy", { locale: fr })}
                </p>
              </div>
              <button type="button" onClick={() => handleDeleteDevice(sub.id)} className="min-h-ax-touch text-ax-caption text-ax-fog underline underline-offset-4 hover:text-ax-paper">Retirer</button>
            </div>
          ))}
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

function NotificationPrefsManager({ addToast }) {
  const [prefs, setPrefs]     = useState(DEFAULT_NOTIF_PREFS);
  const [loaded, setLoaded]   = useState(false);
  const [saving, setSaving]   = useState(false);
  const [dirty, setDirty]     = useState(false);

  useEffect(() => {
    getSettings().then(res => {
      if (res.data.notificationPrefs) {
        const saved = res.data.notificationPrefs;
        setPrefs(p => ({
          cours: {
            ...p.cours,
            ...saved.cours,
            minutesBefore: sanitizeNumericOption(
              saved.cours?.minutesBefore,
              COURSE_MINUTE_OPTIONS,
              DEFAULT_NOTIF_PREFS.cours.minutesBefore
            ),
          },
          devoirs: { ...p.devoirs, ...saved.devoirs },
          events: {
            ...p.events,
            ...saved.events,
            minutesBefore: sanitizeNumericOption(
              saved.events?.minutesBefore,
              EVENT_MINUTE_OPTIONS,
              DEFAULT_NOTIF_PREFS.events.minutesBefore
            ),
          },
          overdue: { ...p.overdue, ...saved.overdue },
          grades: {
            ...p.grades,
            ...saved.grades,
            checkInterval: sanitizeNumericOption(
              saved.grades?.checkInterval,
              GRADES_INTERVAL_OPTIONS,
              DEFAULT_NOTIF_PREFS.grades.checkInterval
            ),
          },
        }));
      }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, []);

  const update = (category, key, value) => {
    setPrefs(p => ({
      ...p,
      [category]: { ...p[category], [key]: value },
    }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveNotificationPrefs(prefs);
      setDirty(false);
      addToast('Préférences de notifications sauvegardées');
    } catch {
      addToast('Erreur sauvegarde', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <p className="text-ax-body text-ax-steel py-ax-2">Chargement…</p>
    );
  }

  return (
    <div className="space-y-3">
      {/* Cours */}
      <NotifPrefCard
        title="Rappel de cours"
        description="Notification avant chaque cours avec la salle"
        enabled={prefs.cours.enabled}
        onToggle={(v) => update('cours', 'enabled', v)}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-ax-2">
            <span className="text-xs text-slate-400">Minutes avant le cours</span>
            <select
              value={sanitizeNumericOption(
                prefs.cours.minutesBefore,
                COURSE_MINUTE_OPTIONS,
                DEFAULT_NOTIF_PREFS.cours.minutesBefore
              )}
              onChange={e => update('cours', 'minutesBefore', sanitizeNumericOption(
                e.target.value,
                COURSE_MINUTE_OPTIONS,
                DEFAULT_NOTIF_PREFS.cours.minutesBefore
              ))}
              className="input text-sm py-1 px-2 w-28 flex-shrink-0"
            >
              {COURSE_MINUTE_OPTIONS.map(v => (
                <option key={v} value={v}>{v} min</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-ax-2">
            <div>
              <span className="text-xs text-slate-400">Pause intelligente</span>
              <p className="text-xs text-slate-600">Si pause avant le cours, notifier au début de la pause</p>
            </div>
            <ToggleSwitch
              value={prefs.cours.smartBreak}
              onChange={(v) => update('cours', 'smartBreak', v)}
              libelle="Pause intelligente"
            />
          </div>
        </div>
      </NotifPrefCard>

      {/* Devoirs */}
      <NotifPrefCard
        title="Rappel de devoirs"
        description="Notification la veille des devoirs/tests/labos"
        enabled={prefs.devoirs.enabled}
        onToggle={(v) => update('devoirs', 'enabled', v)}
      >
        <div className="flex items-center justify-between gap-ax-2">
          <span className="text-xs text-slate-400">Heure de notification (la veille)</span>
          <input
            type="time"
            value={prefs.devoirs.reminderTime}
            onChange={e => update('devoirs', 'reminderTime', e.target.value)}
            className="input text-sm py-1 px-2 w-28 flex-shrink-0"
          />
        </div>
      </NotifPrefCard>

      {/* Événements */}
      <NotifPrefCard
        title="Rappel d'événements"
        description="Notification avant les événements personnels"
        enabled={prefs.events.enabled}
        onToggle={(v) => update('events', 'enabled', v)}
      >
        <div className="flex items-center justify-between gap-ax-2">
          <span className="text-xs text-slate-400">Minutes avant l'événement</span>
          <select
            value={sanitizeNumericOption(
              prefs.events.minutesBefore,
              EVENT_MINUTE_OPTIONS,
              DEFAULT_NOTIF_PREFS.events.minutesBefore
            )}
            onChange={e => update('events', 'minutesBefore', sanitizeNumericOption(
              e.target.value,
              EVENT_MINUTE_OPTIONS,
              DEFAULT_NOTIF_PREFS.events.minutesBefore
            ))}
            className="input text-sm py-1 px-2 w-28 flex-shrink-0"
          >
            {EVENT_MINUTE_OPTIONS.map(v => (
              <option key={v} value={v}>{v} min</option>
            ))}
          </select>
        </div>
      </NotifPrefCard>

      {/* Notes GAPS */}
      <NotifPrefCard
        title="Notes GAPS"
        description="Notification quand une nouvelle note est publiée"
        enabled={prefs.grades.enabled}
        onToggle={(v) => update('grades', 'enabled', v)}
      >
        <div className="flex items-center justify-between gap-ax-2">
          <span className="text-xs text-slate-400">Vérification toutes les</span>
          <select
            value={sanitizeNumericOption(
              prefs.grades.checkInterval,
              GRADES_INTERVAL_OPTIONS,
              DEFAULT_NOTIF_PREFS.grades.checkInterval
            )}
            onChange={e => update('grades', 'checkInterval', sanitizeNumericOption(
              e.target.value,
              GRADES_INTERVAL_OPTIONS,
              DEFAULT_NOTIF_PREFS.grades.checkInterval
            ))}
            className="input text-sm py-1 px-2 w-28 flex-shrink-0"
          >
            {GRADES_INTERVAL_OPTIONS.map(v => (
              <option key={v} value={v}>{v} min</option>
            ))}
          </select>
        </div>
      </NotifPrefCard>

      {/* Tâches en retard */}
      <NotifPrefCard
        title="Tâches en retard"
        description="Devoirs, labos et projets non rendus (8h et 14h) — pas les tests"
        enabled={prefs.overdue.enabled}
        onToggle={(v) => update('overdue', 'enabled', v)}
      />

      {/* Bouton sauvegarder */}
      {dirty && (
        <button onClick={handleSave} disabled={saving}
          className="btn-secondaire w-full">
          {saving
            ? <> Sauvegarde...</>
            : <> Sauvegarder les préférences</>
          }
        </button>
      )}
    </div>
  );
}

// ─── Carte de préférence de notification ────────────────────────────────────
function NotifPrefCard({ title, description, icon: Icon, enabled, onToggle, children }) {
  return (
    <div className={`rounded-xl border transition-colors ${
      enabled ? 'border-slate-700/50 bg-surface-700/30' : 'border-slate-800/50 bg-surface-800/20 opacity-60'
    }`}>
      <div className="flex items-center justify-between gap-ax-2 p-3">
        <div className="flex items-center gap-3 min-w-0">

          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-200">{title}</p>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
        </div>
        <ToggleSwitch value={enabled} onChange={onToggle} libelle={title} />
      </div>
      {enabled && children && (
        <div className="px-3 pb-3 pt-1 border-t border-slate-700/30">
          {children}
        </div>
      )}
    </div>
  );
}

// ─── Toggle switch ──────────────────────────────────────────────────────────
function ToggleSwitch({ value, onChange, libelle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      aria-label={libelle}
      onClick={() => onChange(!value)}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
        value ? 'bg-accent' : 'bg-slate-600'
      }`}
    >
      <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-transform ${
        value ? 'translate-x-[22px]' : 'translate-x-0.5'
      }`} />
    </button>
  );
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

// ─── Page principale Paramètres ─────────────────────────────────────────────
export default function Settings() {
  const { subjects, setSubjects, settings, setSettings, addToast } = useStore();
  const [localSubjects, setLocalSubjects] = useState(subjects);
  const [localSettings, setLocalSettings] = useState(settings);
  const [dirty, setDirty]               = useState(false);
  const [saving, setSaving]             = useState(false);

  // Charger les settings depuis l'API
  useEffect(() => {
    getSettings().then(res => {
      if (res.data.subjects) {
        setSubjects(res.data.subjects);
        setLocalSubjects(res.data.subjects);
      }
      if (res.data.appSettings) {
        setSettings(res.data.appSettings);
        setLocalSettings(prev => ({ ...prev, ...res.data.appSettings }));
      }
    }).catch(() => {});
  }, []);

  const handleSubjectsChange = (s) => {
    setLocalSubjects(s);
    setDirty(true);
  };

  const handleSettingChange = (key, val) => {
    setLocalSettings(s => ({ ...s, [key]: val }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSettings({
        subjects: localSubjects,
        appSettings: localSettings,
      });
      setSubjects(localSubjects);
      setSettings(localSettings);
      setDirty(false);
      addToast('Paramètres sauvegardés');
    } catch {
      addToast('Erreur lors de la sauvegarde', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    const defaults = ['Maths','Physique','Chimie','Info','Électronique','Anglais','Français','Histoire','Autres'];
    setLocalSubjects(defaults);
    setDirty(true);
    addToast('Matières réinitialisées (sauvegarder pour confirmer)');
  };

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-ax-caption text-ax-steel">Réglages</p>
          <h1 className="text-ax-heading-lg">Paramètres</h1>
          <p className="text-ax-caption text-ax-fog">Personnalise ton application</p>
        </div>
        {dirty && (
          <button onClick={handleSave} disabled={saving}
            className="btn-secondaire">
            {saving
              ? <> Sauvegarde...</>
              : <> Sauvegarder</>
            }
          </button>
        )}
      </div>

      {/* Section Matières */}
      <Section title="Matières & Catégories"
        description="Les matières apparaissent dans les devoirs, le calendrier et les fichiers. Monter et Desc. changent leur ordre.">
        <SubjectsManager subjects={localSubjects} onChange={handleSubjectsChange} />
        <div className="flex gap-2 pt-1">
          <button onClick={handleReset} className="btn-ghost">
            Réinitialiser par défaut
          </button>
        </div>
      </Section>

      {/* Section Calendriers */}
      <Section title="Calendriers"
        description="Crée, modifie ou supprime tes calendriers. Supprime un import .ics pour retirer tous les cours importés d'un coup.">
        <CalendarsManager addToast={addToast} />
      </Section>

      {/* Section Notifications Push */}
      <Section title="Notifications Push"
        description="Reçois des rappels sur ton iPhone pour les devoirs, tests et événements à venir.">
        <NotificationsManager addToast={addToast} />
      </Section>

      {/* Section Préférences de rappels */}
      <Section title="Préférences de rappels"
        description="Configure quand et comment tu reçois tes rappels pour chaque type de notification.">
        <NotificationPrefsManager addToast={addToast} />
      </Section>

      {/* Section Apparence */}
      <Section title="Apparence"
        description="Thème et nom affiché par l'application.">
        <div className="space-y-4">
          <ChoixTheme />
          <div>
            <label className="block text-xs text-slate-400 mb-2">Nom de l'application</label>
            <input className="input max-w-xs" value={localSettings.appName || ''}
              onChange={e => handleSettingChange('appName', e.target.value)}
              placeholder="Gestion de cours" />
          </div>
        </div>
      </Section>

      {/* Section Infos */}
      <Section title="À propos">
        <div className="space-y-2 text-sm text-slate-400">
          <div className="flex justify-between py-1 border-b border-slate-700/40">
            <span>Version</span><span className="text-slate-300 font-mono">1.0.0</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-700/40">
            <span>Stack</span><span className="text-slate-300">React + Node.js + SQLite</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-700/40">
            <span>Base de données</span><span className="text-slate-300 font-mono">/data/cours.db</span>
          </div>
          <div className="flex justify-between py-1">
            <span>Hébergement</span><span className="text-slate-300">Auto-hébergé (Proxmox/Docker)</span>
          </div>
        </div>
      </Section>

      {/* Bouton save flottant si dirty */}
      {dirty && (
        <div className="fixed ax-flottant-bas right-ax-2 md:right-ax-3 z-40">
          <button onClick={handleSave} disabled={saving}
            className="btn-primary">
            {saving
              ? <> Sauvegarde...</>
              : <> Sauvegarder les changements</>
            }
          </button>
        </div>
      )}
    </div>
  );
}
