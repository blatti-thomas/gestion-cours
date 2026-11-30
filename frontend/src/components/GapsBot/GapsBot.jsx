import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle, AlertTriangle, BellRing, CheckCircle2, History, KeyRound, PauseCircle, Play, Pause, RefreshCw, Send, ScanSearch,
} from 'lucide-react';
import useStore from '../../store/useStore';
import {
  getGapsBotStatus,
  getGapsBotConfig,
  saveGapsBotConfig,
  testGapsBotNotification,
  getGapsBotHistory,
  getGapsBotDiscordHistory,
  getDiscordMeta,
  checkGapsBotNow,
  pauseGapsBot,
  resumeGapsBot,
  sendGapsBotMessage,
  getAdminCode,
  setAdminCode,
} from '../../utils/api';
import Modal from '../Modal';
import Page, { Section } from '../app/Page';
import { Champ, Interrupteur, SelectNatif } from '../app/Champs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '-';
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return m > 0 ? `${h} h ${m} min` : `${h} h`;
  }
  return `${Math.floor(seconds / 86400)} j`;
}

function formatDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('fr-CH', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const ETATS = {
  active:      { libelle: 'Actif',          icone: CheckCircle2, ton: 'text-success' },
  paused:      { libelle: 'En pause',       icone: PauseCircle,  ton: 'text-muted-foreground' },
  degraded:    { libelle: 'Dégradé',        icone: AlertCircle,  ton: 'text-destructive', alerte: true },
  unreachable: { libelle: 'Injoignable',    icone: AlertCircle,  ton: 'text-destructive', alerte: true },
  no_data:     { libelle: 'Pas de données', icone: AlertCircle,  ton: 'text-muted-foreground' },
};
const etat = (s) => ETATS[s] || { libelle: 'Inconnu', icone: AlertCircle, ton: 'text-muted-foreground' };

const TYPE_LABEL = { NEW: 'nouvelle note', UPDATED: 'mise à jour', REMOVED: 'retirée', MESSAGE: 'envoyé' };

function deliveryLabel(n) {
  const parts = [];
  if (n.channel !== null && n.channel !== undefined) parts.push(n.channel ? 'salon' : 'salon : échec');
  if (n.dm !== null && n.dm !== undefined) parts.push(n.dm ? 'DM' : 'DM : échec');
  return parts.join(' · ') || '-';
}

function Erreur({ children }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" /><span>{children}</span>
    </p>
  );
}

function Ligne({ libelle, valeur, ok }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-muted-foreground">{libelle}</dt>
      <dd className={cn('text-right', ok === false ? 'font-medium text-destructive' : 'font-medium')}>
        {ok === false && <AlertTriangle aria-hidden="true" className="inline size-3.5 mr-1 align-[-2px]" />}{valeur}
      </dd>
    </div>
  );
}

const CARTE = 'rounded-xl border bg-card shadow-xs';

// ─── Statut du bot ──────────────────────────────────────────────────────────

function BotStatusCard({ status }) {
  if (!status) return <Skeleton className="h-56 rounded-xl" />;
  const e = etat(status.status);
  const I = e.icone;
  const moyenne = status.averageGrade ? parseFloat(status.averageGrade) : null;

  const chiffres = [
    ['Notes en cache', status.gradesCount || 0],
    ['Cours suivis', status.coursesCount || 0],
    ['Moyenne', status.averageGrade || '-', moyenne !== null && moyenne < 4],
    ['Dernier check', status.timeSinceCheck !== null ? formatDuration(status.timeSinceCheck) : '-'],
  ];

  return (
    <div className={cn(CARTE, 'p-4 flex flex-col gap-4')}>
      <div className="flex items-center gap-3">
        <div className={cn('size-11 rounded-xl bg-muted flex items-center justify-center', e.ton)}>
          <I aria-hidden="true" className="size-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Surveillance GAPS</h2>
            <Badge variant={e.alerte ? 'destructive' : 'secondary'}>{e.libelle}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">Vérifie les nouvelles notes et les annonce sur Discord.</p>
        </div>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {chiffres.map(([libelle, valeur, alerte]) => (
          <li key={libelle} className="rounded-lg bg-muted/60 p-3 text-center">
            <div className={cn('text-lg font-semibold tabular-nums', alerte && 'text-destructive')}>{valeur}</div>
            <div className="text-[11px] text-muted-foreground">{libelle}</div>
          </li>
        ))}
      </ul>

      {status.bot && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 text-sm divide-y sm:divide-y-0">
          {status.bot.discord_enabled !== false && (
            <Ligne libelle="Discord" ok={status.bot.discord_connected}
              valeur={status.bot.discord_connected ? 'Connecté' : 'Déconnecté'} />
          )}
          <Ligne libelle="GAPS" ok={status.bot.gaps_authenticated}
            valeur={status.bot.gaps_authenticated ? 'Session active' : `Non authentifié (${status.bot.auth_failures} échec(s))`} />
          <Ligne libelle="Dernière vérification" valeur={formatDate(status.lastCheck)} />
          <Ligne libelle="Prochaine vérification" valeur={status.bot.paused ? 'En pause' : formatDate(status.bot.next_check_at)} />
        </dl>
      )}
      {status.bot?.last_error && <Erreur>Dernière erreur : {status.bot.last_error}</Erreur>}
      {status.status === 'unreachable' && <Erreur>Le bot ne répond pas. Vérifie le conteneur gaps-bot sur le serveur.</Erreur>}
    </div>
  );
}

// ─── Configuration Discord ──────────────────────────────────────────────────

const HEURES = Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>);

function DiscordConfigForm({ config, onSave, saving, discord = true }) {
  const [local, setLocal] = useState(config || {});
  const [dirty, setDirty] = useState(false);
  const [meta, setMeta] = useState({ channels: [], roles: [] });
  const [loadingDiscord, setLoadingDiscord] = useState(false);
  const [discordError, setDiscordError] = useState(null);

  useEffect(() => {
    if (config) { setLocal(config); setDirty(false); }
  }, [config]);

  // Salons et rôles tels que le bot les voit
  useEffect(() => {
    if (!discord) return undefined;
    let cancelled = false;
    setLoadingDiscord(true);
    setDiscordError(null);
    getDiscordMeta()
      .then(res => { if (!cancelled) setMeta({ channels: res.data.channels || [], roles: res.data.roles || [] }); })
      .catch(() => { if (!cancelled) setDiscordError('Impossible de joindre le bot pour lister les salons et rôles.'); })
      .finally(() => { if (!cancelled) setLoadingDiscord(false); });
    return () => { cancelled = true; };
  }, [discord]);

  const update = (key, value) => { setLocal(prev => ({ ...prev, [key]: value })); setDirty(true); };

  if (!config) return <Skeleton className="h-64 rounded-xl" />;

  const channelKnown = meta.channels.some(ch => ch.id === local.channel_id);

  return (
    <form className={cn(CARTE, 'p-4 flex flex-col gap-5')}
      onSubmit={(e) => { e.preventDefault(); onSave(local); setDirty(false); }}>
      {discord && (<>
      {loadingDiscord ? (
        <div className="grid sm:grid-cols-2 gap-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : discordError ? (
        <Erreur>{discordError}</Erreur>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Champ libelle="Salon de notifications" aide="Le bot y annonce les notes, sans jamais la note elle-même.">
            <SelectNatif value={local.channel_id || ''} onChange={e => update('channel_id', e.target.value)}>
              {!channelKnown && local.channel_id && <option value={local.channel_id}>{local.channel_id}</option>}
              {meta.channels.map(ch => <option key={ch.id} value={ch.id}>#{ch.name}</option>)}
            </SelectNatif>
          </Champ>
          <Champ libelle="Rôle à mentionner" aide="@everyone et @here restent toujours bloqués.">
            <SelectNatif value={local.role_id || ''} onChange={e => update('role_id', e.target.value)}>
              <option value="">Aucune mention</option>
              {meta.roles.map(r => <option key={r.id} value={r.id}>@{r.name}</option>)}
            </SelectNatif>
          </Champ>
        </div>
      )}

      <Champ libelle="Destinataire des DM" aide="Reçoit le détail complet, note comprise.">
        <Input className="font-mono" value={local.dm_user_id || ''} placeholder="Identifiant Discord"
          onChange={e => update('dm_user_id', e.target.value.trim())} />
      </Champ>

      <div className="flex flex-col gap-4 rounded-lg border p-4">
        <Interrupteur libelle="Annoncer dans le salon" aide="Nouvelle note et moyenne de classe, avec mention du rôle"
          checked={local.post_channel} onChange={v => update('post_channel', v)} />
        <Interrupteur libelle="Envoyer le détail en DM" aide="Ta note, à toi uniquement"
          checked={local.send_dm} onChange={v => update('send_dm', v)} />
      </div>
      </>)}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Champ libelle="Intervalle de vérification">
          <SelectNatif value={local.interval_seconds || 1800} onChange={e => update('interval_seconds', Number(e.target.value))}>
            <option value={900}>15 minutes</option>
            <option value={1800}>30 minutes</option>
            <option value={3600}>1 heure</option>
            <option value={7200}>2 heures</option>
          </SelectNatif>
        </Champ>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Pause nocturne</span>
          <div className="flex items-center gap-2">
            <SelectNatif aria-label="Début de la pause" value={local.quiet_start ?? 23} onChange={e => update('quiet_start', Number(e.target.value))}>{HEURES}</SelectNatif>
            <span className="text-sm text-muted-foreground">à</span>
            <SelectNatif aria-label="Fin de la pause" value={local.quiet_end ?? 7} onChange={e => update('quiet_end', Number(e.target.value))}>{HEURES}</SelectNatif>
          </div>
          <p className="text-xs text-muted-foreground">Heures identiques : pas de pause.</p>
        </div>
      </div>

      {dirty && (
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={() => { setLocal(config); setDirty(false); }}>Annuler</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Envoi…' : 'Appliquer au bot'}</Button>
        </div>
      )}
    </form>
  );
}

// ─── Test de notifications ──────────────────────────────────────────────────

function TestNotifications({ addToast, config, onAdminError, discord = true }) {
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [sendPush, setSendPush] = useState(!discord);
  const [sendChannel, setSendChannel] = useState(discord);
  const [sendDm, setSendDm] = useState(false);

  const handleSend = async (e) => {
    e.preventDefault();
    const types = [sendPush && 'push', sendChannel && 'discord', sendDm && 'dm'].filter(Boolean);
    if (types.length === 0) return;
    setSending(true);
    setLastResult(null);
    const result = {};
    try {
      // Le bot envoie avec SES réglages : même salon et même rôle que les vraies notifications
      for (const type of types) {
        const res = await testGapsBotNotification({ type });
        if (type === 'push') result.push = res.data.push;
        else result[type] = res.data.discord;
      }
      setLastResult(result);
      for (const [key, r] of Object.entries(result)) {
        if (!r) continue;
        const label = key === 'push' ? 'Push' : key === 'dm' ? 'DM' : 'Salon';
        if (r.success) addToast(`${label} : test envoyé`);
        else addToast(`${label} : ${r.message || r.error || 'échec'}`, 'error');
      }
    } catch (err) {
      if (!onAdminError(err)) addToast(err.response?.data?.error || "Erreur d'envoi du test", 'error');
    } finally {
      setSending(false);
    }
  };

  const roleHint = config?.role_id ? 'avec mention du rôle configuré' : 'sans mention';

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSend}>
      <div className="flex flex-col gap-4 rounded-lg border p-4">
        <Interrupteur libelle="Push" aide="Notification sur tes appareils abonnés" checked={sendPush} onChange={setSendPush} />
        {discord && (<>
          <Interrupteur libelle="Salon Discord" aide={`Visible par tout le salon partagé, ${roleHint}`} checked={sendChannel} onChange={setSendChannel} />
          <Interrupteur libelle="DM Discord" aide="Message privé au destinataire configuré" checked={sendDm} onChange={setSendDm} />
        </>)}
      </div>

      {lastResult && (
        <ul className="rounded-lg bg-muted p-3 flex flex-col gap-1 text-sm">
          {[['push', 'Push'], ['discord', 'Salon'], ['dm', 'DM']].map(([key, label]) => {
            const r = lastResult[key];
            if (!r) return null;
            return (
              <li key={key} className={cn('flex items-center gap-2', !r.success && 'text-destructive')}>
                {r.success ? <CheckCircle2 aria-hidden="true" className="size-4 text-success" /> : <AlertTriangle aria-hidden="true" className="size-4" />}
                {r.success
                  ? `${label} : envoyé${key === 'push' && r.sent !== undefined ? ` (${r.sent} appareil(s))` : ''}`
                  : `${label} : échec, ${r.message || r.error || 'erreur'}`}
              </li>
            );
          })}
        </ul>
      )}

      <Button type="submit" disabled={sending || (!sendPush && !sendChannel && !sendDm)}>
        <BellRing />{sending ? 'Envoi en cours…' : 'Envoyer le test'}
      </Button>
    </form>
  );
}

// ─── Historique des notifications ───────────────────────────────────────────

function NotificationHistory() {
  const [logs, setLogs] = useState([]);
  const [discord, setDiscord] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([getGapsBotDiscordHistory(), getGapsBotHistory(20)])
      .then(([d, p]) => {
        setDiscord(d.status === 'fulfilled' && Array.isArray(d.value.data) ? d.value.data : []);
        setLogs(p.status === 'fulfilled' && Array.isArray(p.value.data) ? p.value.data : []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex flex-col gap-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-12" />)}</div>;

  const liste = (items, vide, rendu) => items.length === 0
    ? <p className="text-sm text-muted-foreground">{vide}</p>
    : <ul className="rounded-xl border divide-y overflow-hidden">{items.map(rendu)}</ul>;

  const ligne = (key, titre, sous, droite, date) => (
    <li key={key} className="flex items-center gap-3 px-3 py-2.5">
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate">{titre}</p>
        <p className="text-xs text-muted-foreground truncate">{sous}</p>
      </div>
      <div className="text-right shrink-0 text-xs text-muted-foreground">
        <p>{droite}</p>
        <p className="tabular-nums">{formatDate(date)}</p>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <Section titre="Discord">
        {liste(discord, 'Aucune notification Discord enregistrée.',
          (n, i) => ligne(`${n.at}-${i}`, `${n.course} · ${TYPE_LABEL[n.type] || n.type}`, n.description, deliveryLabel(n), n.at))}
      </Section>
      <Section titre="Push">
        {liste(logs, 'Aucune notification push enregistrée.',
          (log) => ligne(log.id, log.title, log.body, `${log.success_count}/${log.target_count}`, log.created_at))}
      </Section>
    </div>
  );
}

// ─── Message personnalisé ───────────────────────────────────────────────────

function CustomMessage({ addToast, config, onAdminError, onSent, onCancel }) {
  const [toChannel, setToChannel] = useState(true);
  const [toDm, setToDm] = useState(false);
  const [mentionRole, setMentionRole] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  const targets = [toChannel && 'channel', toDm && 'dm'].filter(Boolean);
  const canSend = targets.length > 0 && body.trim().length > 0 && body.length <= 2000;

  // Toute modification annule une confirmation en attente
  const edit = (setter) => (value) => { setter(value); setConfirming(false); };

  const send = async (e) => {
    e.preventDefault();
    if (!canSend) return;
    // Salon partagé : premier clic = confirmation, second clic = envoi
    if (toChannel && !confirming) { setConfirming(true); return; }
    setConfirming(false);
    setSending(true);
    try {
      const res = await sendGapsBotMessage({
        targets, title: title.trim(), body: body.trim(), mention_role: toChannel && mentionRole,
      });
      const failed = Object.entries(res.data).filter(([, ok]) => !ok).map(([k]) => (k === 'dm' ? 'DM' : 'salon'));
      if (failed.length) {
        addToast(`Échec d'envoi : ${failed.join(', ')}`, 'error');
      } else {
        addToast('Message envoyé');
        onSent();
      }
    } catch (err) {
      if (!onAdminError(err)) addToast(err.response?.data?.error || 'Envoi refusé', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={send}>
      <div className="flex flex-col gap-4 rounded-lg border p-4">
        <Interrupteur libelle="Salon Discord" aide="Visible par tous les membres du salon partagé" checked={toChannel} onChange={edit(setToChannel)} />
        {toChannel && (
          <Interrupteur className="pl-4 border-l-2" libelle="Mentionner le rôle"
            aide={config?.role_id ? 'Notifie les membres du rôle configuré' : 'Aucun rôle configuré : pas de mention'}
            checked={mentionRole} onChange={edit(setMentionRole)} />
        )}
        <Interrupteur libelle="DM Discord" aide="Message privé au destinataire configuré" checked={toDm} onChange={edit(setToDm)} />
      </div>

      <Champ libelle="Titre (facultatif)">
        <Input maxLength={256} value={title} onChange={e => edit(setTitle)(e.target.value)} placeholder="Titre du message" />
      </Champ>

      <div className="flex flex-col gap-2">
        <Champ libelle="Message" erreur={body.length > 2000 ? `${body.length} / 2000 caractères` : undefined}
          aide={`${body.length} / 2000`}>
          <Textarea rows={5} value={body} onChange={e => edit(setBody)(e.target.value)} placeholder="Texte envoyé par le bot" />
        </Champ>
      </div>

      {confirming && (
        <p className="rounded-lg bg-warning-soft text-warning-foreground px-3 py-2 text-sm">
          Le message part dans le salon partagé. Appuie encore une fois pour confirmer ; toute modification annule.
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>
        <Button type="submit" disabled={!canSend || sending} variant={confirming ? 'destructive' : 'default'}>
          <Send />{sending ? 'Envoi…' : confirming ? "Confirmer l'envoi" : 'Envoyer'}
        </Button>
      </div>
    </form>
  );
}

// ─── Code administrateur ────────────────────────────────────────────────────

function AdminCodeForm({ onDone }) {
  const [code, setCode] = useState('');
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (code) { setAdminCode(code); onDone(); } }}>
      <Champ libelle="Code administrateur" aide="Requis pour modifier le bot ou envoyer un message. Mémorisé sur cet appareil uniquement.">
        <Input type="password" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} autoFocus />
      </Champ>
      <Button type="submit" disabled={!code}>Enregistrer le code</Button>
    </form>
  );
}

// ─── Page principale Bot GAPS ───────────────────────────────────────────────

const SETTING_KEYS = ['channel_id', 'role_id', 'dm_user_id', 'post_channel', 'send_dm', 'interval_seconds', 'quiet_start', 'quiet_end'];

export default function GapsBot() {
  const { addToast } = useStore();
  const [status, setStatus] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);   // 'message' | 'test' | 'historique' | 'code'
  const [codeEnregistre, setCodeEnregistre] = useState(!!getAdminCode());

  // Code refusé ou absent : on efface le code mémorisé et on redemande
  const handleAdminError = useCallback((err) => {
    const code = err.response?.data?.code;
    if (code !== 'admin_invalid' && code !== 'admin_not_configured') return false;
    if (code === 'admin_invalid') { setAdminCode(''); setCodeEnregistre(false); setModal('code'); }
    addToast(err.response.data.error, 'error');
    return true;
  }, [addToast]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getGapsBotStatus();
      setStatus(res.data);
    } catch { /* nouvel essai au prochain rafraîchissement */ }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, configRes] = await Promise.allSettled([getGapsBotStatus(), getGapsBotConfig()]);
      if (statusRes.status === 'fulfilled') setStatus(statusRes.value.data);
      if (configRes.status === 'fulfilled') setConfig(configRes.value.data);
      else addToast('Réglages du bot indisponibles (bot injoignable ?)', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Rafraîchissement automatique toutes les 30 s
  useEffect(() => {
    const interval = setInterval(fetchStatus, 30000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const handleSaveConfig = async (newConfig) => {
    setSaving(true);
    try {
      const payload = Object.fromEntries(SETTING_KEYS.filter(k => k in newConfig).map(k => [k, newConfig[k]]));
      const res = await saveGapsBotConfig(payload);
      setConfig(res.data);
      addToast('Réglages appliqués au bot');
    } catch (err) {
      if (!handleAdminError(err)) addToast(err.response?.data?.error || 'Erreur de sauvegarde des réglages', 'error');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (action, okMessage) => {
    setBusy(true);
    try {
      await action();
      addToast(okMessage);
      await fetchStatus();
    } catch (err) {
      if (!handleAdminError(err)) addToast(err.response?.data?.error || 'Action refusée par le bot', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Sans code mémorisé, toute action qui modifie le bot passe d'abord par la saisie du code
  const avecCode = (fn) => () => (getAdminCode() ? fn() : setModal('code'));

  const pause = status?.bot?.paused;
  const menu = [
    status?.bot && { libelle: 'Vérifier maintenant', icone: ScanSearch, disabled: busy, onClick: avecCode(() => runAction(checkGapsBotNow, 'Vérification lancée')) },
    status?.bot && { libelle: pause ? 'Reprendre' : 'Mettre en pause', icone: pause ? Play : Pause, disabled: busy,
      onClick: avecCode(() => (pause ? runAction(resumeGapsBot, 'Bot relancé') : runAction(pauseGapsBot, 'Bot mis en pause'))) },
    { libelle: 'Tester les notifications', icone: BellRing, onClick: avecCode(() => setModal('test')) },
    { libelle: 'Historique', icone: History, onClick: () => setModal('historique') },
    { libelle: 'Actualiser', icone: RefreshCw, disabled: loading, onClick: fetchAll },
    { separateur: true },
    codeEnregistre
      ? { libelle: 'Oublier le code administrateur', icone: KeyRound, onClick: () => { setAdminCode(''); setCodeEnregistre(false); addToast('Code oublié sur cet appareil'); } }
      : { libelle: 'Saisir le code administrateur', icone: KeyRound, onClick: () => setModal('code') },
  ];

  const fermer = () => setModal(null);
  // Discord optionnel côté bot : sans lui, seules les notifications push existent
  const discord = status?.bot?.discord_enabled !== false;

  return (
    <Page titre="Bot GAPS" sousTitre={discord ? 'Notes GAPS annoncées sur Discord et en push' : 'Notes GAPS annoncées en notification push'}
      action={discord ? { libelle: 'Envoyer un message', icone: Send, onClick: avecCode(() => setModal('message')) } : undefined}
      menu={menu}>
      <div className="flex flex-col gap-8">
        <BotStatusCard status={status} />

        <Section titre={discord ? 'Configuration' : 'Vérification'}>
          <p className="text-sm text-muted-foreground -mt-1">Appliquée par le bot au cycle suivant, sans redémarrage.</p>
          <DiscordConfigForm config={config} saving={saving} discord={discord}
            onSave={(c) => (getAdminCode() ? handleSaveConfig(c) : setModal('code'))} />
        </Section>
      </div>

      <Modal open={modal === 'message'} onClose={fermer} title="Message du bot"
        description="Le bot l'envoie dans le salon et/ou en DM.">
        <CustomMessage addToast={addToast} config={config} onAdminError={handleAdminError} onSent={fermer} onCancel={fermer} />
      </Modal>

      <Modal open={modal === 'test'} onClose={fermer} title="Tester les notifications"
        description="Message de test envoyé avec les réglages actuels.">
        <TestNotifications addToast={addToast} config={config} onAdminError={handleAdminError} discord={discord} />
      </Modal>

      <Modal open={modal === 'historique'} onClose={fermer} size="lg" title="Historique" description="Notifications récemment envoyées.">
        {modal === 'historique' && <NotificationHistory />}
      </Modal>

      <Modal open={modal === 'code'} onClose={fermer} size="sm" title="Code administrateur">
        <AdminCodeForm onDone={() => { setCodeEnregistre(true); fermer(); addToast('Code enregistré sur cet appareil'); }} />
      </Modal>
    </Page>
  );
}
