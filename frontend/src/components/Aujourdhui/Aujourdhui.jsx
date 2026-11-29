import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDays, differenceInMinutes, eachDayOfInterval, endOfDay, endOfWeek, format, isSameDay, max as maxDate,
  min as minDate, parseISO, startOfDay, startOfWeek,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { getCalendars, getEvents, getTasks, getMailsResume } from '../../utils/api';
import useStore from '../../store/useStore';
import { getTaskType, isReminderType } from '../Tasks/Tasks';
import { AccentCard, Bandeau, Encart, Etat, LogBar, Matiere, MonoTable, Tag } from '../../ui';

// Tableau de bord « aujourd'hui » : cours du jour, échéances à 7 jours, mails,
// tri de nuit et synchros, charge de la semaine. Données réelles uniquement.

const H48 = 48 * 60;
const heure = (iso) => format(parseISO(iso), 'HH:mm');
const jourHeure = (iso) => format(parseISO(iso), 'EEE d MMM HH:mm', { locale: fr });
const depuis = (iso) => {
  if (!iso) return '—';
  const d = parseISO(iso);
  return isSameDay(d, new Date()) ? `auj. ${format(d, 'HH:mm')}` : format(d, 'd MMM HH:mm', { locale: fr });
};

// Titre de section : quand la section mène à une page, le titre lui-même est le lien
// (souligné, flèche), au lieu d'un lien séparé à l'autre bout de la ligne.
function Section({ id, titre, onLien, libelleLien, children, className = '' }) {
  return (
    <section aria-labelledby={`${id}-titre`} className={`flex flex-col gap-ax-2 min-w-0 ${className}`}>
      <h2 id={`${id}-titre`} className="text-ax-heading-sm">
        {onLien ? (
          <a href="#" onClick={(e) => { e.preventDefault(); onLien(); }} title={libelleLien}
            className="text-ax-paper underline underline-offset-4 decoration-ax-steel hover:decoration-ax-paper transition-colors duration-ax-fast">
            {titre}<span aria-hidden="true"> →</span>
          </a>
        ) : titre}
      </h2>
      {children}
    </section>
  );
}

function Vide({ children }) {
  return <p className="text-ax-body text-ax-steel">{children}</p>;
}

// Une échéance est prioritaire (barre Ember) si elle est en retard (choses à rendre)
// ou tombe dans moins de 48 h.
function statutEcheance(tache, maintenant) {
  const rappel = isReminderType(tache.task_type);
  const minutes = differenceInMinutes(parseISO(tache.due_date), maintenant);
  if (!rappel && minutes < 0) return { prioritaire: true, etat: 'urgent', libelle: 'En retard' };
  if (minutes >= 0 && minutes < H48) return { prioritaire: true, etat: rappel ? 'rappel' : 'urgent', libelle: 'Moins de 48 h' };
  return { prioritaire: false, etat: rappel ? 'rappel' : null, libelle: rappel ? 'Rappel' : '' };
}

export default function Aujourdhui() {
  const { setActiveView } = useStore();
  const [donnees, setDonnees] = useState(null);
  const [mails, setMails] = useState({ etat: 'chargement' });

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
    getMailsResume()
      .then((r) => setMails({ etat: 'ok', ...r.data }))
      .catch((err) => setMails({ etat: 'erreur', message: err.response?.data?.error || "L'outil de tri est injoignable." }));
  }, []);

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

    // Compteurs repris de l'ancien tableau de bord (mêmes définitions)
    const compteurs = [
      { libelle: 'Devoirs à faire', valeur: taches.filter((t) => !t.task_type || t.task_type === 'devoir').length, vue: 'tasks' },
      { libelle: 'Tests (7 j)', valeur: avecDate.filter((t) => isReminderType(t.task_type) && parseISO(t.due_date) >= debutJour && parseISO(t.due_date) <= fin7).length, vue: 'tasks' },
      { libelle: 'Événements (7 j)', valeur: evenements.filter((e) => parseISO(e.start_date) >= maintenant && parseISO(e.start_date) <= fin7).length, vue: 'calendar' },
      { libelle: 'Urgences (48 h)', valeur: avecDate.filter((t) => differenceInMinutes(parseISO(t.due_date), maintenant) < H48).length, vue: 'tasks' },
    ];

    // Charge de la semaine : échéances ouvertes par jour, du lundi au dimanche
    const semaine = eachDayOfInterval({ start: startOfWeek(maintenant, { weekStartsOn: 1 }), end: endOfWeek(maintenant, { weekStartsOn: 1 }) })
      .map((j) => ({
        libelle: format(j, 'EEEEE', { locale: fr }).toUpperCase(),
        detail: format(j, 'EEEE d MMMM', { locale: fr }),
        valeur: avecDate.filter((t) => isSameDay(parseISO(t.due_date), j)).length,
        heures: Math.round(evenements
          .filter((e) => typeCal[e.calendar_id] === 'cours' && !e.all_day && isSameDay(parseISO(e.start_date), j))
          .reduce((s, e) => s + differenceInMinutes(parseISO(e.end_date), parseISO(e.start_date)), 0) / 6) / 10,
      }));

    return { coursDuJour, echeances, compteurs, semaine };
  }, [donnees]);

  if (!vue) {
    return <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-5 text-ax-body text-ax-steel">Chargement…</div>;
  }

  const { maintenant } = donnees;
  const totalUrgent = mails.etat === 'ok' ? mails.comptes.reduce((s, c) => s + c.urgent, 0) : 0;
  const totalNonLus = mails.etat === 'ok' ? mails.comptes.reduce((s, c) => s + c.non_lus, 0) : 0;
  const synchrosEnRetard = mails.etat === 'ok' ? mails.synchros.filter((s) => s.en_retard) : [];
  const triEnErreur = mails.etat === 'ok' && Boolean(mails.derniere_execution?.en_erreur);

  return (
    <div className="flex flex-col">
      {(synchrosEnRetard.length > 0 || triEnErreur) && (
        <Bandeau>
          <span aria-hidden="true" className="text-ax-alerte">[!] </span>
          {triEnErreur && 'Le dernier tri de nuit a échoué. '}
          {synchrosEnRetard.length > 0 && `Synchro msgvault en retard : ${synchrosEnRetard.map((s) => s.email).join(', ')}.`}
        </Bandeau>
      )}

      <div className="max-w-ax-layout w-full mx-auto px-ax-gutter py-ax-4 md:py-ax-5 flex flex-col gap-ax-section">
        <header className="flex flex-col gap-ax-half">
          <Tag>Aujourd'hui</Tag>
          <h1 className="text-ax-heading-lg md:text-ax-display first-letter:uppercase">
            {format(maintenant, 'EEEE d MMMM yyyy', { locale: fr })}
          </h1>
          {donnees.erreur && <p className="text-ax-body text-ax-paper"><span aria-hidden="true" className="text-ax-alerte">[!] </span>Une partie des données n'a pas pu être chargée.</p>}
        </header>

        <ul className="grid grid-cols-2 md:grid-cols-4 gap-ax-2" aria-label="Compteurs">
          {vue.compteurs.map((c) => (
            <li key={c.libelle}>
              <button type="button" onClick={() => setActiveView(c.vue)}
                className="w-full text-left bg-ax-carbon border border-ax-iron rounded-ax-sm p-ax-2 flex flex-col gap-ax-half hover:border-ax-slate transition-colors duration-ax-fast">
                <span className="text-ax-heading-lg font-bold">{c.valeur}</span>
                <span className="text-ax-caption uppercase text-ax-steel">{c.libelle}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-ax-section lg:gap-ax-4">
          <div className="flex flex-col gap-ax-section min-w-0">
            <Section id="cours-jour" titre="Cours du jour" libelleLien="Ouvrir le calendrier" onLien={() => setActiveView('calendar')}>
              {vue.coursDuJour.length === 0 ? <Vide>Aucun cours aujourd'hui.</Vide> : (
                <MonoTable legende="Cours du jour" lignes={vue.coursDuJour} colonnes={[
                  { cle: 'h', titre: 'Heure', type: 'heure', rendu: (e) => `${heure(e.start_date)}–${heure(e.end_date)}` },
                  { cle: 'title', titre: 'Cours', rendu: (e) => (
                    <span>
                      {e.subject || e.title}
                      {parseISO(e.start_date) <= maintenant && parseISO(e.end_date) > maintenant && <span className="text-ax-fog"> · en cours</span>}
                    </span>
                  ) },
                  { cle: 'location', titre: 'Salle', rendu: (e) => <span className="text-ax-fog">{e.location || '—'}</span> },
                ]} />
              )}
            </Section>

            <Section id="echeances" titre="Échéances à 7 jours" libelleLien="Ouvrir les devoirs" onLien={() => setActiveView('tasks')}>
              {vue.echeances.length === 0 ? <Vide>Rien à rendre ni à réviser cette semaine.</Vide> : (
                <ul className="flex flex-col gap-ax-1">
                  {vue.echeances.map((t) => (
                    <li key={t.id}>
                      <AccentCard as="div" prioritaire={t.statut.prioritaire} className="md:p-ax-card-compact"
                        tag={<Matiere matiere={t.subject} type={getTaskType(t.task_type).label} />}>
                        <div className="flex flex-wrap items-baseline gap-x-ax-2 gap-y-ax-half">
                          <span className="text-ax-body text-ax-paper">{t.title}</span>
                          <span className="text-ax-caption text-ax-steel whitespace-nowrap">
                            {t.statut.etat && <Etat etat={t.statut.etat} libelle={t.statut.libelle} />} {jourHeure(t.due_date)}
                          </span>
                        </div>
                      </AccentCard>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <div className="flex flex-col gap-ax-section min-w-0">
            <Section id="charge" titre="Charge de la semaine">
              <div className="flex flex-wrap gap-ax-5">
                <LogBar titre="Heures de cours" barres={vue.semaine.map((j) => ({ ...j, valeur: j.heures }))} unite="h" />
                <LogBar titre="Échéances" barres={vue.semaine} unite="échéance(s)" />
              </div>
            </Section>

            <Section id="mails" titre="Mails" libelleLien="Ouvrir la boîte triée" onLien={() => setActiveView('mails')}>
              {mails.etat === 'chargement' && <Vide>Lecture de l'outil de tri…</Vide>}
              {mails.etat === 'erreur' && <Encart><span aria-hidden="true" className="text-ax-alerte">[!] </span>{mails.message}</Encart>}
              {mails.etat === 'ok' && (
                <>
                  <AccentCard as="div" prioritaire={totalUrgent > 0} className="md:p-ax-card-compact">
                    <p className="text-ax-body text-ax-paper">
                      {totalUrgent > 0 ? <><Etat etat="urgent" /> {totalUrgent} urgent(s)</> : 'Aucun mail urgent'}
                      <span className="text-ax-fog"> · <Etat etat="nonlu" /> {totalNonLus} non lu(s)</span>
                    </p>
                    <p className="text-ax-caption text-ax-steel">
                      Urgents des {mails.fenetres.urgent_jours} derniers jours, non lus des {mails.fenetres.non_lus_jours} derniers jours, hors mails archivés.
                    </p>
                  </AccentCard>
                  <MonoTable legende="Mails par compte" lignes={mails.comptes} cleLigne="email" colonnes={[
                    { cle: 'email', titre: 'Compte' },
                    { cle: 'urgent', titre: '[!]', type: 'nombre', rendu: (c) => (c.urgent ? <span className="font-bold text-ax-alerte">{c.urgent}</span> : <span className="text-ax-steel">0</span>) },
                    { cle: 'non_lus', titre: '[•]', type: 'nombre', rendu: (c) => (c.non_lus ? c.non_lus : <span className="text-ax-steel">0</span>) },
                  ]} />
                </>
              )}
            </Section>

            {mails.etat === 'ok' && (
              <Section id="tri" titre="Tri de nuit et synchros">
                <Encart>
                  {mails.derniere_execution ? (
                    <p>
                      <Etat etat={mails.derniere_execution.en_erreur ? 'urgent' : 'fait'} libelle={mails.derniere_execution.en_erreur ? 'Échec' : 'Réussi'} />{' '}
                      Tri de nuit {depuis(mails.derniere_execution.fin || mails.derniere_execution.debut)}
                      {!mails.derniere_execution.en_erreur && ` · ${mails.derniere_execution.nb_mails} mail(s), ${mails.derniere_execution.nb_regles} action(s) de règles`}
                    </p>
                  ) : <p>Aucun tri de nuit enregistré.</p>}
                  <p className="text-ax-caption text-ax-steel">État Gmail relu {depuis(mails.etat_gmail)} · {mails.suggestions_en_attente} suggestion(s) en attente</p>
                </Encart>
                {mails.erreur_synchro ? (
                  <Encart><span aria-hidden="true" className="text-ax-alerte">[!] </span>État des synchros indisponible : {mails.erreur_synchro}</Encart>
                ) : (
                  <MonoTable legende="Synchros msgvault" lignes={mails.synchros} cleLigne="email" colonnes={[
                    { cle: 'email', titre: 'Compte msgvault' },
                    { cle: 'derniere_synchro', titre: 'Dernière synchro', type: 'heure', rendu: (s) => depuis(s.derniere_synchro) },
                    { cle: 'etat', titre: 'État', rendu: (s) => <Etat etat={s.en_retard ? 'urgent' : 'fait'} libelle={s.en_retard ? 'En retard' : 'À jour'} /> },
                  ]} />
                )}
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
