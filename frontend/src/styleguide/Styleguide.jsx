import React, { useState } from 'react';
import {
  Button, AccentCard, Encart, Tag, Etat, MonoTable, NavHaut, NavBas, Onglets, LienFleche,
  Saisie, Zone, Liste, Case, LogBar, Bandeau, Panneau,
} from '../ui';

// Page interne de démonstration du design system Axiom.
// Toutes les données affichées ici sont fictives.

const COULEURS = [
  ['void', 'Fond de page, nav'], ['carbon', 'Surface principale'], ['graphite', 'Carte surélevée'],
  ['iron', 'Filets'], ['slate', 'Bordures atténuées'], ['pewter', 'Séparateurs discrets'],
  ['steel', 'Texte tertiaire, tags'], ['ash', 'Aide'], ['fog', 'Texte secondaire'],
  ['chalk', 'Bordure claire, focus'], ['paper', 'Texte principal'], ['ember', 'Accent : 3 usages'],
];
// Classes écrites en entier : Tailwind ne détecte pas les noms construits dynamiquement
const TAILLES = [
  ['display', 32, 'text-ax-display'], ['heading-lg', 24, 'text-ax-heading-lg'], ['heading', 20, 'text-ax-heading'],
  ['heading-sm', 18, 'text-ax-heading-sm'], ['input', 16, 'text-ax-input'], ['body', 14, 'text-ax-body'],
  ['small', 13, 'text-ax-small'], ['caption', 12, 'text-ax-caption'],
];
const ESPACES = ['half', '1', '2', '3', '4', '5', '6', '8', '10', '12'];
const NAV = [
  { id: 'accueil', libelle: 'Accueil' },
  { id: 'cours', libelle: 'Cours' },
  { id: 'mails', libelle: 'Mails', compteur: 3 },
  { id: 'reglages', libelle: 'Réglages' },
];
const SEMAINE = [
  { libelle: 'L', detail: 'Lundi', valeur: 3 }, { libelle: 'M', detail: 'Mardi', valeur: 1 },
  { libelle: 'M', detail: 'Mercredi', valeur: 4 }, { libelle: 'J', detail: 'Jeudi', valeur: 0 },
  { libelle: 'V', detail: 'Vendredi', valeur: 2 }, { libelle: 'S', detail: 'Samedi', valeur: 0 },
  { libelle: 'D', detail: 'Dimanche', valeur: 1 },
];
const VOLUME = Array.from({ length: 30 }, (_, i) => ({ detail: `Jour ${i + 1}`, valeur: [4, 9, 2, 0, 6, 12, 7, 3, 1, 8][i % 10] }));
const LIGNES = [
  { id: 1, quand: '12.10 03:02', etat: 'fait', objet: 'Tri de nuit', compte: 'exemple@domaine.ch', n: 19 },
  { id: 2, quand: '11.10 03:01', etat: 'fait', objet: 'Tri de nuit', compte: 'exemple@domaine.ch', n: 7 },
  { id: 3, quand: '10.10 03:04', etat: 'urgent', objet: 'Tri de nuit (erreur)', compte: 'autre@domaine.ch', n: 0 },
];

function Section({ id, titre, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="flex flex-col gap-ax-2">
      <div className="flex flex-col gap-ax-half">
        <Tag>Composant</Tag>
        <h2 id={`${id}-titre`} className="text-ax-heading">{titre}</h2>
      </div>
      {children}
    </section>
  );
}

export default function Styleguide() {
  const [nav, setNav] = useState('accueil');
  const [onglet, setOnglet] = useState('boite');
  const [bandeau, setBandeau] = useState(true);

  return (
    <div className="ax-root ax-pad-bottom-nav">
      <div className="ax-safe-top" />
      {bandeau && (
        <Bandeau onFermer={() => setBandeau(false)}>
          Page interne : démonstration du design system Axiom, données fictives.
        </Bandeau>
      )}
      <NavHaut accueil="accueil" items={NAV} actif={nav} onChoisir={setNav}
        droite={<span className="text-ax-caption text-ax-steel">/styleguide</span>} />

      <main className="max-w-ax-layout mx-auto px-ax-gutter py-ax-5 flex flex-col gap-ax-section">
        <header className="flex flex-col gap-ax-1">
          <Tag>Design system</Tag>
          <h1 className="text-ax-heading-lg md:text-ax-display">Axiom — styleguide</h1>
          <p className="text-ax-body text-ax-fog max-w-prose">
            Une police mono, des surfaces quasi noires, un seul orange. Ember sert au bouton primaire,
            à la barre des éléments prioritaires et aux log-bars, nulle part ailleurs.
          </p>
          <div className="ax-chevrons" aria-hidden="true" />
        </header>

        <Section id="couleurs" titre="Couleurs">
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-ax-2">
            {COULEURS.map(([nom, role]) => (
              <li key={nom} className="flex flex-col gap-ax-half">
                <div className="h-ax-6 rounded-ax-sm border border-ax-iron" style={{ backgroundColor: `var(--color-${nom})` }} />
                <span className="text-ax-caption text-ax-paper">--color-{nom}</span>
                <span className="text-ax-caption text-ax-steel">{role}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="typo" titre="Typographie">
          <div className="flex flex-col gap-ax-1">
            {TAILLES.map(([nom, px, classe]) => (
              <div key={nom} className="flex items-baseline gap-ax-2 border-b border-ax-iron pb-ax-1 overflow-hidden">
                <span className="text-ax-caption text-ax-steel w-ax-12 shrink-0">{nom} {px}</span>
                <span className={`${classe} whitespace-nowrap`}>Échéance mardi → labo RegNum</span>
              </div>
            ))}
            <p className="text-ax-body"><span className="font-bold">Gras 700</span> · Normal 400 · chiffres 0123456789</p>
          </div>
        </Section>

        <Section id="espaces" titre="Espacement (base 8 px)">
          <div className="flex flex-col gap-ax-half">
            {ESPACES.map((s) => (
              <div key={s} className="flex items-center gap-ax-2">
                <span className="text-ax-caption text-ax-steel w-ax-10 shrink-0">--space-{s}</span>
                <div className="h-ax-1 bg-ax-pewter" style={{ width: `var(--space-${s})` }} />
              </div>
            ))}
          </div>
        </Section>

        <Section id="boutons" titre="Boutons">
          <div className="flex flex-wrap gap-ax-2 items-center">
            <Button variante="primaire">Enregistrer</Button>
            <Button>Actualiser depuis Gmail</Button>
            <Button taille="compact">Archiver</Button>
            <Button disabled>Indisponible</Button>
            <LienFleche href="#boutons">Voir tout</LienFleche>
          </div>
          <p className="text-ax-caption text-ax-steel">Une seule action primaire par écran : celle-ci est la seule de la page.</p>
        </Section>

        <Section id="cartes" titre="Cartes">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-ax-2">
            <AccentCard tag={<Tag>RegNum · Labo</Tag>} titre="Rapport labo 3" prioritaire
              pied={<LienFleche href="#cartes">Ouvrir</LienFleche>}>
              <Etat etat="urgent" libelle="Échéance dans moins de 48 h" /> à rendre demain 08:30
            </AccentCard>
            <AccentCard tag={<Tag>Capt · Test</Tag>} titre="Test capteurs">
              <Etat etat="rappel" /> rappel, jeudi 10:30
              <Encart className="mt-ax-1">Chapitres 1 à 3, formulaire autorisé.</Encart>
            </AccentCard>
          </div>
          <p className="text-ax-caption text-ax-steel">Barre Ember seulement si prioritaire (urgent, moins de 48 h, en retard) ; sinon Iron.</p>
        </Section>

        <Section id="etats" titre="Tags et états">
          <div className="flex flex-wrap gap-ax-3 items-center">
            <Etat etat="urgent" /> <Etat etat="nonlu" /> <Etat etat="fait" /> <Etat etat="rappel" />
            <Tag>TraiSignAp</Tag> <Tag>Cette semaine</Tag> <Tag majuscules={false}>exemple@domaine.ch</Tag>
          </div>
        </Section>

        <Section id="table" titre="Table mono">
          <MonoTable legende="Exemple de journal" lignes={LIGNES} colonnes={[
            { cle: 'quand', titre: 'Quand', type: 'heure' },
            { cle: 'etat', titre: 'État', rendu: (l) => <Etat etat={l.etat} /> },
            { cle: 'objet', titre: 'Action' },
            { cle: 'compte', titre: 'Compte' },
            { cle: 'n', titre: 'Mails', type: 'nombre' },
          ]} />
        </Section>

        <Section id="logbar" titre="Log-bars">
          <div className="flex flex-wrap gap-ax-5">
            <LogBar titre="Charge de la semaine" barres={SEMAINE} unite="échéance(s)" />
            <LogBar titre="Volume de mails, 30 jours" barres={VOLUME} afficherLibelles={false} unite="mail(s)" />
          </div>
        </Section>

        <Section id="panneau" titre="Panneau et onglets">
          <Panneau entete={<Onglets libelle="Module Mails" actif={onglet} onChoisir={setOnglet} items={[
            { id: 'boite', libelle: 'Boîte triée', compteur: 12 }, { id: 'discuter', libelle: 'Discuter' },
            { id: 'regles', libelle: 'Règles' }, { id: 'suggestions', libelle: 'Suggestions', compteur: 2 },
            { id: 'journal', libelle: 'Journal' },
          ]} />}>
            <div className="p-ax-2 text-ax-body text-ax-fog">Onglet actif : {onglet}</div>
            <div className="p-ax-2 text-ax-caption text-ax-steel">Séparateurs Iron entre les blocs.</div>
          </Panneau>
        </Section>

        <Section id="champs" titre="Champs de formulaire">
          <form className="grid grid-cols-1 md:grid-cols-2 gap-ax-2" onSubmit={(e) => e.preventDefault()}>
            <Saisie libelle="Titre" placeholder="Rapport labo 3" />
            <Liste libelle="Matière" defaultValue="RegNum">
              <option>RegNum</option><option>TraiSignAp</option><option>Capt</option>
            </Liste>
            <Saisie libelle="Échéance" type="datetime-local" aide="Heure locale (Europe/Zurich)." />
            <Saisie libelle="Valeur de la règle" defaultValue="" erreur="La valeur de la condition est vide." />
            <Zone libelle="Note" placeholder="Markdown accepté" />
            <div className="flex flex-col justify-end">
              <Case libelle="Archiver dans Gmail" />
              <Case libelle="Marquer comme lu" defaultChecked />
            </div>
          </form>
        </Section>

        <Section id="nav" titre="Navigation">
          <p className="text-ax-body text-ax-fog">
            Nav du haut : 56 px, visible dès 768 px. Nav du bas : fixe sur mobile, au-dessus de la zone sûre de l'iPhone.
            Les deux sont actives sur cette page (élément courant : <span className="text-ax-paper">{nav}</span>).
          </p>
        </Section>
      </main>

      <NavBas items={NAV} actif={nav} onChoisir={setNav} />
    </div>
  );
}
