import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDays, differenceInMinutes, eachDayOfInterval, endOfDay, endOfWeek, format, isSameDay, max as maxDate,
  min as minDate, parseISO, startOfDay, startOfWeek,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  AlertCircle, AlertTriangle, CalendarDays, CalendarPlus, CheckCircle2, ChevronRight, ClipboardList, Clock, MapPin, Plus,
} from 'lucide-react';
import { getCalendars, getEvents, getTasks, getMailsResume } from '../../utils/api';
import useStore from '../../store/useStore';
import { getTaskType, isReminderType } from '../Tasks/Tasks';
import Modal from '../Modal';
import Page, { Section, Vide } from '../app/Page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// Tableau de bord « aujourd'hui » : cours du jour, échéances à 7 jours, mails,
// tri de nuit et synchros, charge de la semaine. Données réelles uniquement.

const H48 = 48 * 60;
const heure = (iso) => format(parseISO(iso), 'HH:mm');
const jourHeure = (iso) => format(parseISO(iso), 'EEE d MMM, HH:mm', { locale: fr });
const depuis = (iso) => {
  if (!iso) return 'jamais';
  const d = parseISO(iso);
  return isSameDay(d, new Date()) ? `auj. ${format(d, 'HH:mm')}` : format(d, 'd MMM HH:mm', { locale: fr });
};

// Une échéance est prioritaire si elle est en retard (choses à rendre) ou tombe dans moins de 48 h.
function statutEcheance(tache, maintenant) {
  const rappel = isReminderType(tache.task_type);
  const minutes = differenceInMinutes(parseISO(tache.due_date), maintenant);
  if (!rappel && minutes < 0) return { prioritaire: true, libelle: 'En retard' };
  if (minutes >= 0 && minutes < H48) return { prioritaire: true, libelle: 'Moins de 48 h' };
  return { prioritaire: false, libelle: rappel ? 'Rappel' : '' };
}

function LienVoir({ onClick, libelle }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} aria-label={libelle} className="text-primary -mr-2">
      Tout voir<ChevronRight />
    </Button>
  );
}

function Alerte({ children }) {
  return (
    <div role="status" className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
      <AlertTriangle aria-hidden="true" className="size-4 mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Liste({ children }) {
  return <ul className="rounded-xl border bg-card divide-y overflow-hidden">{children}</ul>;
}

// Barres verticales simples (une par jour de la semaine)
function Barres({ titre, barres, unite }) {
  const plafond = Math.max(1, ...barres.map((b) => b.valeur));
  const resume = barres.map((b) => `${b.detail} ${b.valeur} ${unite}`).join(', ');
  return (
    <figure className="flex-1 min-w-0 flex flex-col gap-2">
      <figcaption className="text-xs font-medium text-muted-foreground">{titre}</figcaption>
      <div role="img" aria-label={`${titre} : ${resume}`} className="grid grid-cols-7 gap-1.5">
        {barres.map((b, i) => (
          <div key={i} className="flex flex-col items-center gap-1" title={`${b.detail} : ${b.valeur} ${unite}`}>
            <div className="h-14 w-full flex items-end justify-center">
              <div className={cn('w-full max-w-4 rounded-t', b.valeur > 0 ? 'bg-primary' : 'bg-border')}
                style={{ height: b.valeur > 0 ? `${Math.max(8, (b.valeur / plafond) * 100)}%` : '2px' }} />
            </div>
            <span aria-hidden="true" className={cn('text-[11px] leading-none', b.aujourdhui ? 'font-semibold text-primary' : 'text-muted-foreground')}>{b.libelle}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

export default function Aujourdhui() {
  const { setActiveView, demanderCreation, modules } = useStore();
  const mailsActifs = modules?.mails !== false;
  const [donnees, setDonnees] = useState(null);
  const [mails, setMails] = useState({ etat: 'chargement' });
  const [choix, setChoix] = useState(false);

  const charger = useCallback(async () => {
    const maintenant = new Date();
    const debut = minDate([startOfDay(maintenant), startOfWeek(maintenant, { weekStartsOn: 1 })]);
    const fin = maxDate([endOfDay(addDays(maintenant, 7)), endOfWeek(maintenant, { weekStartsOn: 1 })]);
    const [cals, evts, taches] = await Promise.allSettled([
      getCalendars(), getEvents({ start: debut.toISOString(), end: fin.toISOString() }), getTasks({ completed: false }),
    ]);
    setDonnees({
      maintenant,
      calendriers: cals.status === 'fulfilled' ? cals.value.data : [],
      evenements: evts.status === 'fulfilled' ? evts.value.data : [],
      taches: taches.status === 'fulfilled' ? taches.value.data : [],
      erreur: [cals, evts, taches].some((r) => r.status === 'rejected'),
    });
    if (!mailsActifs) { setMails({ etat: 'desactive' }); return; }
    getMailsResume()
      .then((r) => setMails({ etat: 'ok', ...r.data }))
      .catch((err) => setMails({ etat: 'erreur', message: err.response?.data?.error || "L'outil de tri est injoignable." }));
  }, [mailsActifs]);

  useEffect(() => { charger(); }, [charger]);

  const vue = useMemo(() => {
    if (!donnees) return null;
    const { maintenant, calendriers, evenements, taches } = donnees;
    const typeCal = Object.fromEntries(calendriers.map((c) => [c.id, c.type]));
    const fin7 = endOfDay(addDays(maintenant, 7));
    const debutJour = startOfDay(maintenant);

    const coursDuJour = evenements
      .filter((e) => typeCal[e.calendar_id] === 'cours' && isSameDay(parseISO(e.start_date), maintenant))
      .sort((a, b) => a.start_date.localeCompare(b.start_date));

    const avecDate = taches.filter((t) => t.due_date);
    const echeances = avecDate
      .filter((t) => {
        const d = parseISO(t.due_date);
        if (d > fin7) return false;
        return isReminderType(t.task_type) ? d >= debutJour : true; // un test passé n'est plus « à faire »
      })
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .map((t) => ({ ...t, statut: statutEcheance(t, maintenant) }));

    // Compteurs (mêmes définitions que l'ancien tableau de bord)
    const compteurs = [
      { libelle: 'Devoirs à faire', valeur: taches.filter((t) => !t.task_type || t.task_type === 'devoir').length, vue: 'tasks' },
      { libelle: 'Tests (7 j)', valeur: avecDate.filter((t) => isReminderType(t.task_type) && parseISO(t.due_date) >= debutJour && parseISO(t.due_date) <= fin7).length, vue: 'tasks' },
      { libelle: 'Événements (7 j)', valeur: evenements.filter((e) => parseISO(e.start_date) >= maintenant && parseISO(e.start_date) <= fin7).length, vue: 'calendar' },
      { libelle: 'Urgences (48 h)', valeur: avecDate.filter((t) => differenceInMinutes(parseISO(t.due_date), maintenant) < H48).length, vue: 'tasks', alerte: true },
    ];

    // Charge de la semaine : échéances ouvertes et heures de cours par jour, du lundi au dimanche
    const semaine = eachDayOfInterval({ start: startOfWeek(maintenant, { weekStartsOn: 1 }), end: endOfWeek(maintenant, { weekStartsOn: 1 }) })
      .map((j) => ({
        libelle: format(j, 'EEEEE', { locale: fr }).toUpperCase(),
        detail: format(j, 'EEEE d MMMM', { locale: fr }),
        aujourdhui: isSameDay(j, maintenant),
        valeur: avecDate.filter((t) => isSameDay(parseISO(t.due_date), j)).length,
        heures: Math.round(evenements
          .filter((e) => typeCal[e.calendar_id] === 'cours' && !e.all_day && isSameDay(parseISO(e.start_date), j))
          .reduce((s, e) => s + differenceInMinutes(parseISO(e.end_date), parseISO(e.start_date)), 0) / 6) / 10,
      }));

    return { coursDuJour, echeances, compteurs, semaine };
  }, [donnees]);

  const action = { libelle: 'Ajouter', icone: Plus, onClick: () => setChoix(true) };
  const creer = (cible) => { setChoix(false); demanderCreation(cible); };

  const fenetreChoix = (
    <Modal open={choix} onClose={() => setChoix(false)} size="sm" title="Ajouter">
      <div className="flex flex-col gap-2">
        <Button variant="outline" className="h-14 justify-start gap-3 text-base" onClick={() => creer('tasks')}>
          <ClipboardList />Un devoir ou une évaluation
        </Button>
        <Button variant="outline" className="h-14 justify-start gap-3 text-base" onClick={() => creer('calendar')}>
          <CalendarPlus />Un événement
        </Button>
      </div>
    </Modal>
  );

  if (!vue) {
    return (
      <Page titre="Aujourd'hui" large action={action}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        <Skeleton className="h-40 rounded-xl" />
        {fenetreChoix}
      </Page>
    );
  }

  const { maintenant } = donnees;
  const totalUrgent = mails.etat === 'ok' ? mails.comptes.reduce((s, c) => s + c.urgent, 0) : 0;
  const totalNonLus = mails.etat === 'ok' ? mails.comptes.reduce((s, c) => s + c.non_lus, 0) : 0;
  const synchrosEnRetard = mails.etat === 'ok' ? mails.synchros.filter((s) => s.en_retard) : [];
  const triEnErreur = mails.etat === 'ok' && Boolean(mails.derniere_execution?.en_erreur);

  return (
    <Page titre={format(maintenant, 'EEEE d MMMM', { locale: fr })} sousTitre="Aujourd'hui" large action={action}>
      <div className="flex flex-col gap-8">
        {(synchrosEnRetard.length > 0 || triEnErreur || donnees.erreur) && (
          <div className="flex flex-col gap-2">
            {donnees.erreur && <Alerte>Une partie des données n'a pas pu être chargée.</Alerte>}
            {(synchrosEnRetard.length > 0 || triEnErreur) && (
              <Alerte>
                {triEnErreur && 'Le dernier tri de nuit a échoué. '}
                {synchrosEnRetard.length > 0 && `Synchro msgvault en retard : ${synchrosEnRetard.map((s) => s.email).join(', ')}.`}
              </Alerte>
            )}
          </div>
        )}

        <ul className="grid grid-cols-2 md:grid-cols-4 gap-3" aria-label="Compteurs">
          {vue.compteurs.map((c) => (
            <li key={c.libelle}>
              <button type="button" onClick={() => setActiveView(c.vue)}
                className="w-full text-left rounded-xl border bg-card shadow-xs p-4 flex flex-col gap-1 hover:bg-accent transition-colors">
                <span className={cn('text-2xl font-semibold tabular-nums', c.alerte && c.valeur > 0 && 'text-warning')}>{c.valeur}</span>
                <span className="text-sm text-muted-foreground">{c.libelle}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="flex flex-col gap-8 min-w-0">
            <Section titre="Cours du jour" lien={<LienVoir libelle="Ouvrir le calendrier" onClick={() => setActiveView('calendar')} />}>
              {vue.coursDuJour.length === 0 ? <Vide icone={CalendarDays}>Aucun cours aujourd'hui.</Vide> : (
                <Liste>
                  {vue.coursDuJour.map((e) => {
                    const enCours = parseISO(e.start_date) <= maintenant && parseISO(e.end_date) > maintenant;
                    return (
                      <li key={e.id} className="flex items-center gap-4 px-4 py-3">
                        <div className="w-12 shrink-0 text-sm tabular-nums">
                          <p className="font-semibold">{heure(e.start_date)}</p>
                          <p className="text-muted-foreground">{heure(e.end_date)}</p>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{e.subject || e.title}</p>
                          {e.location && (
                            <p className="text-sm text-muted-foreground flex items-center gap-1 truncate">
                              <MapPin aria-hidden="true" className="size-3.5 shrink-0" />{e.location}
                            </p>
                          )}
                        </div>
                        {enCours && <Badge className="bg-primary-soft text-primary-soft-foreground border-transparent">En cours</Badge>}
                      </li>
                    );
                  })}
                </Liste>
              )}
            </Section>

            <Section titre="Échéances à 7 jours" lien={<LienVoir libelle="Ouvrir les devoirs" onClick={() => setActiveView('tasks')} />}>
              {vue.echeances.length === 0 ? <Vide icone={CheckCircle2}>Rien à rendre ni à réviser cette semaine.</Vide> : (
                <Liste>
                  {vue.echeances.map((t) => (
                    <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                      <span className={cn('mt-0.5 shrink-0', t.statut.prioritaire ? 'text-warning' : 'text-muted-foreground')}>
                        {t.statut.prioritaire ? <AlertCircle aria-hidden="true" className="size-4" />
                          : isReminderType(t.task_type) ? <Clock aria-hidden="true" className="size-4" />
                          : <ClipboardList aria-hidden="true" className="size-4" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-muted-foreground">
                          {t.subject && <span className="font-semibold text-foreground/80">{t.subject} · </span>}
                          {getTaskType(t.task_type).label}
                        </p>
                        <p className="font-medium break-words">{t.title}</p>
                        <p className={cn('text-sm', t.statut.prioritaire ? 'text-warning-foreground' : 'text-muted-foreground')}>
                          {jourHeure(t.due_date)}{t.statut.libelle && ` · ${t.statut.libelle.toLowerCase()}`}
                        </p>
                      </div>
                    </li>
                  ))}
                </Liste>
              )}
            </Section>
          </div>

          <div className="flex flex-col gap-8 min-w-0">
            <Section titre="Charge de la semaine">
              <div className="rounded-xl border bg-card p-4 flex gap-6">
                <Barres titre="Heures de cours" barres={vue.semaine.map((j) => ({ ...j, valeur: j.heures }))} unite="h" />
                <Barres titre="Échéances" barres={vue.semaine} unite="échéance(s)" />
              </div>
            </Section>

            {mailsActifs && <Section titre="Mails" lien={<LienVoir libelle="Ouvrir la boîte triée" onClick={() => setActiveView('mails')} />}>
              {mails.etat === 'chargement' && <Skeleton className="h-24 rounded-xl" />}
              {mails.etat === 'erreur' && <Alerte>{mails.message}</Alerte>}
              {mails.etat === 'ok' && (
                <div className="rounded-xl border bg-card overflow-hidden">
                  <div className="p-4 flex flex-col gap-1">
                    <p className="flex items-center gap-2 flex-wrap">
                      {totalUrgent > 0
                        ? <span className="font-semibold text-warning">{totalUrgent} urgent(s)</span>
                        : <span className="font-medium">Aucun mail urgent</span>}
                      <span className="text-muted-foreground">· {totalNonLus} non lu(s)</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Urgents des {mails.fenetres.urgent_jours} derniers jours, non lus des {mails.fenetres.non_lus_jours} derniers jours, hors mails archivés.
                    </p>
                  </div>
                  <ul className="divide-y border-t" aria-label="Mails par compte">
                    {mails.comptes.map((c) => (
                      <li key={c.email} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="flex-1 min-w-0 truncate">{c.email}</span>
                        {c.urgent > 0 && <Badge className="bg-warning-soft text-warning-foreground border-transparent tabular-nums">{c.urgent} urgent(s)</Badge>}
                        <span className={cn('tabular-nums', c.non_lus ? '' : 'text-muted-foreground')}>{c.non_lus} non lu(s)</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>}

            {mails.etat === 'ok' && (
              <Section titre="Tri de nuit et synchros">
                <div className="rounded-xl border bg-card overflow-hidden">
                  <div className="p-4 flex flex-col gap-1 text-sm">
                    {mails.derniere_execution ? (
                      <p className="flex items-start gap-2">
                        {mails.derniere_execution.en_erreur
                          ? <AlertCircle aria-label="Échec" className="size-4 mt-0.5 shrink-0 text-destructive" />
                          : <CheckCircle2 aria-label="Réussi" className="size-4 mt-0.5 shrink-0 text-success" />}
                        <span>
                          Tri de nuit {depuis(mails.derniere_execution.fin || mails.derniere_execution.debut)}
                          {!mails.derniere_execution.en_erreur && ` · ${mails.derniere_execution.nb_mails} mail(s), ${mails.derniere_execution.nb_regles} action(s) de règles`}
                        </span>
                      </p>
                    ) : <p>Aucun tri de nuit enregistré.</p>}
                    <p className="text-xs text-muted-foreground">État Gmail relu {depuis(mails.etat_gmail)} · {mails.suggestions_en_attente} suggestion(s) en attente</p>
                  </div>
                  {mails.erreur_synchro ? (
                    <div className="border-t p-4 text-sm text-warning-foreground">État des synchros indisponible : {mails.erreur_synchro}</div>
                  ) : (
                    <ul className="divide-y border-t" aria-label="Synchros msgvault">
                      {mails.synchros.map((s) => (
                        <li key={s.email} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                          <span className="flex-1 min-w-0 truncate">{s.email}</span>
                          <span className="text-muted-foreground tabular-nums">{depuis(s.derniere_synchro)}</span>
                          {s.en_retard
                            ? <Badge className="bg-warning-soft text-warning-foreground border-transparent">En retard</Badge>
                            : <Badge variant="secondary">À jour</Badge>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Section>
            )}
          </div>
        </div>
      </div>
      {fenetreChoix}
    </Page>
  );
}
