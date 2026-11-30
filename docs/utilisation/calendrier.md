# Calendrier

## Vues

- **Mois**, **Semaine**, **Jour**. Sur un écran de moins de 640 px, la vue
  Semaine est masquée et la vue Jour s'ouvre par défaut.
- **Période précédente**, **Aujourd'hui**, **Période suivante** pour se
  déplacer.
- Grille horaire de 7 h à 22 h, positionnée sur 8 h à l'ouverture.
- Vue Mois : des points sur téléphone, les titres sur ordinateur
  (2 événements et 2 devoirs, puis « +N autres »).
- Vues Semaine et Jour : une rangée **Devoirs et évaluations** en haut.
- Sur grand écran, la colonne **Calendriers** affiche ou masque chaque
  calendrier d'un clic.

## Créer un événement

- **Nouvel événement**, ou clic sur un créneau libre : un événement d'1 h y
  est préparé.
- Champs : Titre, Début, Fin, Journée entière, Calendrier, Matière, Lieu,
  Description.
- Pour un événement d'une série importée, la case **Appliquer à toutes les
  occurrences de la série** applique la modification à toute la série : titre,
  matière, lieu, description, calendrier et horaire. Les heures saisies
  s'appliquent à chaque occurrence, qui garde sa date, même si les occurrences
  avaient des horaires différents. Changer le jour de l'occurrence (ex. jeudi
  vers vendredi) décale toute la série d'autant de jours.
- Clic sur un jour en vue Mois : son détail s'il contient des éléments,
  sinon une création.

## Importer un emploi du temps

Menu **⋯**, **Importer un .ics** :

1. Choisis le fichier `.ics` et le calendrier cible (**Cours** par défaut).
2. Ajuste la plage **Du** / **Au** (par défaut : 30 jours en arrière, 2 ans en
   avant).
3. **Importer**.

- Les répétitions (`RRULE`) et les jours exclus sont développés, jusqu'à 2000
  occurrences par import.
- La matière est déduite du titre : la partie avant « - ».
- Réimporter le même fichier ne crée pas de doublons.
- Chaque import est listé dans **Gérer les calendriers** et peut être
  supprimé avec tous ses événements.

## Exporter

Menu **⋯**, **Exporter tout (.ics)** : télécharge `cours.ics`.

## Gérer les calendriers

Menu **⋯**, **Gérer les calendriers** : afficher ou masquer, créer, voir et
supprimer les imports, supprimer un calendrier.

Calendriers créés au premier démarrage : **Cours** (type cours),
**Devoirs**, **Personnel**. Seul le type cours a un effet particulier : il
alimente **Cours du jour** et les rappels de cours.

!!! warning "Suppression d'un calendrier"
    Supprimer un calendrier supprime ses imports et leurs événements. Les
    événements créés à la main restent dans la base, sans calendrier. Les
    calendriers par défaut ne sont pas protégés.
