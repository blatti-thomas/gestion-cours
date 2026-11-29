import React, { useEffect, useState, useCallback } from 'react';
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '-';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
  }
  const d = Math.floor(seconds / 86400);
  return `${d}j`;
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('fr-CH', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function statusColor(status) {
  switch (status) {
    case 'active':      return 'text-slate-100';
    case 'paused':      return 'text-slate-400';
    case 'degraded':
    case 'unreachable': return 'text-red-400';
    default:            return 'text-slate-500';
  }
}

function statusBg(status) {
  switch (status) {
    case 'degraded':
    case 'unreachable': return 'bg-red-500/10 border-red-500/30';
    default:            return 'bg-surface-800 border-slate-700/50';
  }
}

function statusLabel(status) {
  switch (status) {
    case 'active':      return 'Actif';
    case 'paused':      return 'En pause';
    case 'degraded':    return 'Degrade';
    case 'unreachable': return 'Injoignable';
    case 'no_data':     return 'Pas de donnees';
    default:            return 'Inconnu';
  }
}

// Axiom : l'état est rendu par un symbole mono, pas par une icône
function statusIcon(status) {
  switch (status) {
    case 'active': return '[✓]';
    case 'paused': return '[~]';
    default:       return '[!]';
  }
}

const TYPE_LABEL = { NEW: 'nouvelle note', UPDATED: 'mise a jour', REMOVED: 'retiree', MESSAGE: 'envoye' };

function deliveryLabel(n) {
  const parts = [];
  if (n.channel !== null && n.channel !== undefined) parts.push(n.channel ? 'salon' : 'salon : echec');
  if (n.dm !== null && n.dm !== undefined) parts.push(n.dm ? 'DM' : 'DM : echec');
  return parts.join(' · ') || '-';
}

function StatusRow({ label, value, ok }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-700/40">
      <span className="text-slate-500">{label}</span>
      <span className={`${ok === false ? 'font-bold text-slate-100' : 'font-medium text-slate-200'}`}>{ok === false && <span aria-hidden="true" className="text-ax-alerte">[!] </span>}{value}</span>
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="mt-0.5 rounded border-slate-600 bg-surface-700 text-accent focus:ring-accent/50"
      />
      <span>
        <span className="block text-sm text-slate-200">{label}</span>
        {hint && <span className="block text-[10px] text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

// ─── Section wrapper (meme style que Settings.jsx) ──────────────────────────

function Section({ icon: Icon, title, description, children }) {
  return (
    <div className="card space-y-4">
      <div className="flex items-start gap-3 pb-3 border-b border-slate-700/60">
        <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center flex-shrink-0">

        </div>
        <div>
          <h2 className="font-semibold text-slate-200">{title}</h2>
          {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

// ─── Carte Statut du Bot ────────────────────────────────────────────────────

function BotStatusCard({ status, onRefresh, loading, onCheck, onTogglePause, busy }) {
  if (!status) {
    return (
      <div className="card flex items-center justify-center py-12">

      </div>
    );
  }

  const StatusIconComponent = statusIcon(status.status);

  return (
    <div className={`rounded-xl border ${statusBg(status.status)} p-4 space-y-4`}>
      {/* En-tete statut */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
            status.status === 'active' ? 'bg-emerald-500/20' : 'bg-slate-600/30'
          }`}>
            <span aria-hidden="true" className="font-mono font-bold">{StatusIconComponent}</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-slate-100">GAPS Bot</h3>
              <span className={`badge ${
                status.status === 'degraded' || status.status === 'unreachable'
                  ? 'bg-red-500/15 text-red-400'
                  : 'bg-slate-700/40 text-slate-300'
              }`}>
                {(status.status === 'degraded' || status.status === 'unreachable') && <span aria-hidden="true" className="text-ax-alerte">[!] </span>}{statusLabel(status.status)}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Surveillance automatique des notes GAPS
            </p>
          </div>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="btn-ghost"
        >
          {loading ? 'Lecture…' : 'Rafraîchir'}
        </button>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-surface-800/50 rounded-lg p-3 text-center">
          <div className="text-lg font-bold text-slate-100 tabular-nums">
            {status.gradesCount || 0}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Notes en cache</div>
        </div>
        <div className="bg-surface-800/50 rounded-lg p-3 text-center">
          <div className="text-lg font-bold text-slate-100 tabular-nums">
            {status.coursesCount || 0}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Cours suivis</div>
        </div>
        <div className="bg-surface-800/50 rounded-lg p-3 text-center">
          <div className={`text-lg font-bold tabular-nums ${
            status.averageGrade
              ? parseFloat(status.averageGrade) >= 4.0 ? 'text-emerald-400' : 'text-red-400'
              : 'text-slate-400'
          }`}>
            {status.averageGrade && parseFloat(status.averageGrade) < 4.0 && <span aria-hidden="true" className="text-ax-alerte">[!] </span>}{status.averageGrade || '-'}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Moyenne</div>
        </div>
        <div className="bg-surface-800/50 rounded-lg p-3 text-center">
          <div className="flex items-center justify-center gap-1">

            <span className="text-sm font-medium text-slate-300">
              {status.timeSinceCheck !== null ? formatDuration(status.timeSinceCheck) : '-'}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Dernier check</div>
        </div>
      </div>

      {/* Etat reel du bot */}
      {status.bot && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 text-xs">
          <StatusRow
            label="Discord"
            ok={status.bot.discord_connected}
            value={status.bot.discord_connected ? 'Connecte' : 'Deconnecte'}
          />
          <StatusRow
            label="GAPS"
            ok={status.bot.gaps_authenticated}
            value={status.bot.gaps_authenticated ? 'Session active' : `Non authentifie (${status.bot.auth_failures} echec(s))`}
          />
          <StatusRow label="Derniere verification" value={formatDate(status.lastCheck)} />
          <StatusRow
            label="Prochaine verification"
            value={status.bot.paused ? 'En pause' : formatDate(status.bot.next_check_at)}
          />
        </div>
      )}
      {status.bot?.last_error && (
        <p className="text-xs text-red-400 border-t border-slate-700/50 pt-3">
          <span aria-hidden="true" className="text-ax-alerte">[!] </span>Derniere erreur : {status.bot.last_error}
        </p>
      )}
      {status.status === 'unreachable' && (
        <p className="text-xs text-red-400 border-t border-slate-700/50 pt-3">
          <span aria-hidden="true" className="text-ax-alerte">[!] </span>Le bot ne repond pas. Verifie le conteneur gaps-bot sur le serveur.
        </p>
      )}

      {/* Actions */}
      {status.bot && (
        <div className="flex flex-wrap gap-2 pt-1">
          <button onClick={onCheck} disabled={busy} className="btn-primary">

            Verifier maintenant
          </button>
          <button onClick={onTogglePause} disabled={busy} className="btn-ghost border border-slate-700/60">
            {status.bot.paused
              ? <> Reprendre</>
              : <> Mettre en pause</>}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Configuration Discord ──────────────────────────────────────────────────

function DiscordConfigForm({ config, onSave, saving }) {
  const [local, setLocal] = useState(config || {});
  const [dirty, setDirty] = useState(false);

  // Salons et roles tels que le bot les voit
  const [meta, setMeta] = useState({ channels: [], roles: [] });
  const [loadingDiscord, setLoadingDiscord] = useState(false);
  const [discordError, setDiscordError] = useState(null);

  useEffect(() => {
    if (config) {
      setLocal(config);
      setDirty(false);
    }
  }, [config]);

  useEffect(() => {
    let cancelled = false;
    setLoadingDiscord(true);
    setDiscordError(null);
    getDiscordMeta()
      .then(res => {
        if (!cancelled) setMeta({ channels: res.data.channels || [], roles: res.data.roles || [] });
      })
      .catch(() => {
        if (!cancelled) setDiscordError('Impossible de joindre le bot pour lister les salons et roles');
      })
      .finally(() => { if (!cancelled) setLoadingDiscord(false); });
    return () => { cancelled = true; };
  }, []);

  const roleColor = (color) => {
    if (!color) return null;
    return `#${color.toString(16).padStart(6, '0')}`;
  };

  const update = (key, value) => {
    setLocal(prev => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const handleSave = () => {
    onSave(local);
    setDirty(false);
  };

  if (!config) {
    return (
      <div className="flex items-center justify-center py-6">

      </div>
    );
  }

  const selectedRole = meta.roles.find(r => r.id === local.role_id);
  const channelKnown = meta.channels.some(ch => ch.id === local.channel_id);

  return (
    <div className="space-y-4">
      {loadingDiscord ? (
        <div className="flex items-center gap-2 py-3">

          <span className="text-xs text-slate-500">Chargement des salons et roles Discord...</span>
        </div>
      ) : discordError ? (
        <p className="text-xs text-red-400 py-2"><span aria-hidden="true" className="text-ax-alerte">[!] </span>{discordError}</p>
      ) : (
        <>
          {/* Salon */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-slate-400">

              Salon de notifications
            </label>
            <select
              className="input text-sm"
              value={local.channel_id || ''}
              onChange={e => update('channel_id', e.target.value)}
            >
              {!channelKnown && local.channel_id && (
                <option value={local.channel_id}>{local.channel_id}</option>
              )}
              {meta.channels.map(ch => (
                <option key={ch.id} value={ch.id}>#{ch.name}</option>
              ))}
            </select>
            <p className="text-[10px] text-slate-600">
              Salon partage ou le bot annonce les notes, sans jamais la note elle-meme
            </p>
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-slate-400">

              Role a mentionner
            </label>
            <select
              className="input text-sm"
              value={local.role_id || ''}
              onChange={e => update('role_id', e.target.value)}
              style={selectedRole?.color ? { borderColor: roleColor(selectedRole.color) } : {}}
            >
              <option value="">Aucune mention</option>
              {meta.roles.map(r => (
                <option key={r.id} value={r.id}>@{r.name}</option>
              ))}
            </select>
            <p className="text-[10px] text-slate-600">
              Seul ce role est mentionne ; @everyone et @here restent toujours bloques
            </p>
          </div>
        </>
      )}

      {/* Destinataire des DM */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-xs text-slate-400">

          Destinataire des DM
        </label>
        <input
          className="input text-sm font-mono"
          value={local.dm_user_id || ''}
          onChange={e => update('dm_user_id', e.target.value.trim())}
          placeholder="Identifiant Discord"
        />
        <p className="text-[10px] text-slate-600">
          Recoit le detail complet, note comprise
        </p>
      </div>

      {/* Canaux */}
      <div className="space-y-2.5 pt-1">
        <Toggle
          checked={!!local.post_channel}
          onChange={v => update('post_channel', v)}
          label="Annoncer dans le salon"
          hint="Nouvelle note et moyenne de classe, avec mention du role"
        />
        <Toggle
          checked={!!local.send_dm}
          onChange={v => update('send_dm', v)}
          label="Envoyer le detail en DM"
          hint="Ta note, a toi uniquement"
        />
      </div>

      {/* Rythme */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs text-slate-400">

            Intervalle de verification
          </label>
          <select
            className="input text-sm"
            value={local.interval_seconds || 1800}
            onChange={e => update('interval_seconds', Number(e.target.value))}
          >
            <option value={900}>15 minutes</option>
            <option value={1800}>30 minutes</option>
            <option value={3600}>1 heure</option>
            <option value={7200}>2 heures</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs text-slate-400">

            Pause nocturne
          </label>
          <div className="flex items-center gap-2">
            <select
              className="input text-sm"
              value={local.quiet_start ?? 23}
              onChange={e => update('quiet_start', Number(e.target.value))}
            >
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
            </select>
            <span className="text-xs text-slate-500">a</span>
            <select
              className="input text-sm"
              value={local.quiet_end ?? 7}
              onChange={e => update('quiet_end', Number(e.target.value))}
            >
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </div>
          <p className="text-[10px] text-slate-600">Heures identiques : pas de pause</p>
        </div>
      </div>

      {/* Bouton save */}
      {dirty && (
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-secondaire w-full"
        >
          {saving
            ? <> Sauvegarde...</>
            : <> Appliquer au bot</>
          }
        </button>
      )}
    </div>
  );
}

// ─── Test de notifications ──────────────────────────────────────────────────

function TestNotifications({ addToast, config, onAdminError }) {
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [sendPush, setSendPush] = useState(false);
  const [sendChannel, setSendChannel] = useState(true);
  const [sendDm, setSendDm] = useState(false);

  const handleSend = async () => {
    const types = [sendPush && 'push', sendChannel && 'discord', sendDm && 'dm'].filter(Boolean);
    if (types.length === 0) {
      addToast('Selectionne au moins un canal', 'error');
      return;
    }

    setSending(true);
    setLastResult(null);
    const result = {};
    try {
      // Le bot envoie avec SES reglages : meme salon et meme role que les vraies notifications
      for (const type of types) {
        const res = await testGapsBotNotification({ type });
        if (type === 'push') result.push = res.data.push;
        else result[type] = res.data.discord;
      }
      setLastResult(result);
      for (const [key, r] of Object.entries(result)) {
        if (!r) continue;
        const label = key === 'push' ? 'Push' : key === 'dm' ? 'DM' : 'Salon';
        if (r.success) addToast(`${label} : test envoye`);
        else addToast(`${label} : ${r.message || r.error || 'echec'}`, 'error');
      }
    } catch (err) {
      if (!onAdminError(err)) addToast(err.response?.data?.error || 'Erreur envoi test', 'error');
    } finally {
      setSending(false);
    }
  };

  const roleHint = config?.role_id ? 'avec mention du role configure' : 'sans mention';

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Le test salon est visible par tous les membres du salon partage.
      </p>

      <div className="space-y-2.5">
        <Toggle checked={sendPush} onChange={setSendPush} label="Push" hint="Notification sur tes appareils abonnes" />
        <Toggle checked={sendChannel} onChange={setSendChannel} label="Salon Discord" hint={`Message dans le salon partage, ${roleHint}`} />
        <Toggle checked={sendDm} onChange={setSendDm} label="DM Discord" hint="Message prive au destinataire configure" />
      </div>

      <button
        onClick={handleSend}
        disabled={sending || (!sendPush && !sendChannel && !sendDm)}
        className="btn-secondaire w-full"
      >
        {sending ? (
          <> Envoi en cours...</>
        ) : (
          <> Envoyer le test</>
        )}
      </button>

      {lastResult && (
        <div className="rounded-lg bg-surface-700/30 border border-slate-700/50 p-3 space-y-1">
          <p className="text-xs font-semibold text-slate-400 mb-2">Resultat</p>
          {[['push', 'Push'], ['discord', 'Salon'], ['dm', 'DM']].map(([key, label]) => {
            const r = lastResult[key];
            if (!r) return null;
            return (
              <div key={key} className={`flex items-center gap-2 text-xs ${r.success ? 'text-slate-200' : 'text-red-400'}`}>
                <span aria-hidden="true" className={`font-mono ${r.success ? 'text-ax-ok' : 'text-ax-alerte'}`}>{r.success ? '[✓]' : '[!]'}</span>
                {r.success
                  ? `${label} : envoye${key === 'push' && r.sent !== undefined ? ` (${r.sent} appareil(s))` : ''}`
                  : `${label} : echec — ${r.message || r.error || 'erreur'}`}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Historique des notifications ───────────────────────────────────────────

function NotificationHistory() {
  const [logs, setLogs] = useState([]);
  const [discord, setDiscord] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    setLoading(true);
    Promise.allSettled([getGapsBotDiscordHistory(), getGapsBotHistory(20)])
      .then(([d, p]) => {
        setDiscord(d.status === 'fulfilled' && Array.isArray(d.value.data) ? d.value.data : []);
        setLogs(p.status === 'fulfilled' && Array.isArray(p.value.data) ? p.value.data : []);
      })
      .finally(() => setLoading(false));
  }, [expanded]);

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 text-left"
      >
        {expanded
          ? null
          : null
        }
        <span className="text-sm font-medium text-slate-300">
          Historique des notifications
        </span>
      </button>

      {expanded && (
        <div className="mt-3 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-4">

            </div>
          ) : (
          <>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Discord</h3>
            {discord.length === 0 ? (
              <p className="text-xs text-slate-600 py-2">Aucune notification Discord enregistree</p>
            ) : discord.map((n, i) => (
              <div key={`${n.at}-${i}`} className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-700/30 border border-slate-700/50">

                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-300 truncate">{n.course} — {TYPE_LABEL[n.type] || n.type}</p>
                  <p className="text-[10px] text-slate-500 truncate">{n.description}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[10px] text-slate-500">{deliveryLabel(n)}</p>
                  <p className="text-[10px] text-slate-600">{formatDate(n.at)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Push</h3>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-600 py-2">
              Aucune notification push enregistree
            </p>
          ) : (
            logs.map(log => (
              <div key={log.id} className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-700/30 border border-slate-700/50">

                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-300 truncate">{log.title}</p>
                  <p className="text-[10px] text-slate-500 truncate">{log.body}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[10px] text-slate-500">
                    {log.success_count}/{log.target_count}
                  </p>
                  <p className="text-[10px] text-slate-600">
                    {formatDate(log.created_at)}
                  </p>
                </div>
              </div>
            ))
          )}
          </div>
          </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Message personnalise ───────────────────────────────────────────────────

function CustomMessage({ addToast, config, onAdminError }) {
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
  const edit = (setter) => (value) => {
    setter(value);
    setConfirming(false);
  };

  const send = async () => {
    // Salon partage : premier clic = confirmation, second clic = envoi
    if (toChannel && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setSending(true);
    try {
      const res = await sendGapsBotMessage({
        targets,
        title: title.trim(),
        body: body.trim(),
        mention_role: toChannel && mentionRole,
      });
      const failed = Object.entries(res.data).filter(([, ok]) => !ok).map(([k]) => (k === 'dm' ? 'DM' : 'salon'));
      if (failed.length) {
        addToast(`Echec d'envoi : ${failed.join(', ')}`, 'error');
      } else {
        addToast('Message envoye');
        setTitle('');
        setBody('');
      }
    } catch (err) {
      if (!onAdminError(err)) addToast(err.response?.data?.error || 'Envoi refuse', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <Toggle
          checked={toChannel}
          onChange={edit(setToChannel)}
          label="Salon Discord"
          hint="Visible par tous les membres du salon partage"
        />
        {toChannel && (
          <div className="pl-7">
            <Toggle
              checked={mentionRole}
              onChange={edit(setMentionRole)}
              label="Mentionner le role"
              hint={config?.role_id ? 'Notifie les membres du role configure' : 'Aucun role configure : pas de mention'}
            />
          </div>
        )}
        <Toggle
          checked={toDm}
          onChange={edit(setToDm)}
          label="DM Discord"
          hint="Message prive au destinataire configure"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs text-slate-400 font-medium">Titre (facultatif)</label>
        <input
          className="input text-sm w-full"
          maxLength={256}
          value={title}
          onChange={e => edit(setTitle)(e.target.value)}
          placeholder="Titre du message"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs text-slate-400 font-medium">Message</label>
          <span className={`text-[10px] tabular-nums ${body.length > 2000 ? 'text-red-400' : 'text-slate-600'}`}>
            {body.length > 2000 && '[!] '}{body.length} / 2000
          </span>
        </div>
        <textarea
          className="input text-sm w-full resize-y"
          rows={4}
          value={body}
          onChange={e => edit(setBody)(e.target.value)}
          placeholder="Texte envoye par le bot"
        />
      </div>

      <button onClick={send} disabled={!canSend || sending} className="btn-secondaire w-full">
        {sending
          ? <> Envoi...</>
          : confirming
            ? <> Confirmer l'envoi dans le salon partage</>
            : <> Envoyer</>}
      </button>
      {confirming && (
        <p className="text-[10px] text-slate-500 text-center">
          Clique a nouveau pour confirmer. Toute modification annule la confirmation.
        </p>
      )}
    </div>
  );
}

// ─── Code administrateur ────────────────────────────────────────────────────

function AdminCodeBar() {
  const [code, setCode] = useState('');
  const [saved, setSaved] = useState(!!getAdminCode());

  const save = () => {
    setAdminCode(code);
    setSaved(!!code);
    setCode('');
  };
  const forget = () => {
    setAdminCode('');
    setSaved(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg border border-slate-700/60 bg-surface-800">

      {saved ? (
        <>
          <span className="text-xs text-slate-300 flex-1">Code administrateur enregistre sur cet appareil</span>
          <button onClick={forget} className="btn-ghost text-xs">Oublier</button>
        </>
      ) : (
        <>
          <input
            type="password"
            autoComplete="off"
            className="input text-sm flex-1 min-w-[10rem]"
            placeholder="Code administrateur (requis pour modifier le bot)"
            value={code}
            onChange={e => setCode(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && code) save(); }}
          />
          <button onClick={save} disabled={!code} className="btn-secondaire">Enregistrer</button>
        </>
      )}
    </div>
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
  const [codeBarKey, setCodeBarKey] = useState(0);

  // Code refuse ou absent : on efface le code memorise et on reaffiche la saisie
  const handleAdminError = useCallback((err) => {
    const code = err.response?.data?.code;
    if (code !== 'admin_invalid' && code !== 'admin_not_configured') return false;
    if (code === 'admin_invalid') setAdminCode('');
    setCodeBarKey(k => k + 1);
    addToast(err.response.data.error, 'error');
    return true;
  }, [addToast]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getGapsBotStatus();
      setStatus(res.data);
    } catch { /* nouvel essai au prochain rafraichissement */ }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, configRes] = await Promise.allSettled([getGapsBotStatus(), getGapsBotConfig()]);
      if (statusRes.status === 'fulfilled') setStatus(statusRes.value.data);
      if (configRes.status === 'fulfilled') setConfig(configRes.value.data);
      else addToast('Reglages du bot indisponibles (bot injoignable ?)', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Auto-refresh toutes les 30s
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
      addToast('Reglages appliques au bot');
    } catch (err) {
      if (!handleAdminError(err)) addToast(err.response?.data?.error || 'Erreur sauvegarde des reglages', 'error');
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
      if (!handleAdminError(err)) addToast(err.response?.data?.error || 'Action refusee par le bot', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = () => runAction(checkGapsBotNow, 'Verification lancee');
  const handleTogglePause = () => (status?.bot?.paused
    ? runAction(resumeGapsBot, 'Bot relance')
    : runAction(pauseGapsBot, 'Bot mis en pause'));

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-100">Bot GAPS</h1>
        </div>
        <button
          onClick={fetchAll}
          disabled={loading}
          className="btn-ghost"
          title="Rafraichir"
        >

          <span className="hidden sm:inline">Rafraichir</span>
        </button>
      </div>

      {/* Code administrateur : requis pour toute action qui modifie le bot ou envoie un message */}
      <AdminCodeBar key={codeBarKey} />

      {/* Statut */}
      <BotStatusCard
        status={status}
        onRefresh={fetchAll}
        loading={loading}
        onCheck={handleCheck}
        onTogglePause={handleTogglePause}
        busy={busy}
      />

      {/* Configuration Discord */}
      <Section
        title="Configuration Discord"
        description="Appliquee par le bot au cycle suivant, sans redemarrage."
      >
        <DiscordConfigForm config={config} onSave={handleSaveConfig} saving={saving} />
      </Section>

      {/* Test notifications */}
      <Section
        title="Tester les notifications"
        description="Envoie un message de test avec les reglages actuels."
      >
        <TestNotifications addToast={addToast} config={config} onAdminError={handleAdminError} />
      </Section>

      {/* Message personnalise */}
      <Section
        title="Message personnalise"
        description="Redige un message que le bot envoie dans le salon et/ou en DM."
      >
        <CustomMessage addToast={addToast} config={config} onAdminError={handleAdminError} />
      </Section>

      {/* Historique */}
      <Section
        title="Activite"
        description="Notifications recemment envoyees."
      >
        <NotificationHistory />
      </Section>
    </div>
  );
}
