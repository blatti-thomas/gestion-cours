# Réglages

Les modifications de matières, de rappels et d'apparence s'enregistrent avec
**Enregistrer**, visible dès qu'il y a un changement. Les actions sur les
calendriers et les appareils s'appliquent tout de suite.

## Matières

Ordre (monter, descendre), **Renommer** (Entrée valide, Échap annule),
**Retirer**, **Ajouter**. Menu **⋯**, **Réinitialiser les matières** :
retour à la liste par défaut (Maths, Physique, Chimie, Info, Électronique,
Anglais, Français, Histoire, Autres).

## Calendriers

Renommer, supprimer, et supprimer un import. Voir
[Calendrier](calendrier.md#gerer-les-calendriers).

## Notifications push

- **Activer** / **Désactiver** sur cet appareil.
- **Appareils inscrits** : **Tester** ou retirer chaque appareil.
- Si le navigateur ne prend pas le push en charge, une aide s'affiche
  (voir [Sur le téléphone](../installation/telephone.md)).

### Rappels

Le serveur vérifie chaque minute s'il doit envoyer un rappel.

| Rappel | Défaut | Détail |
|---|---|---|
| Cours | 5 min avant | Calendriers de type cours. Choix : 2 à 30 min |
| Pause intelligente | activée | Si le cours précédent finit moins de 30 min avant et que la pause dure 10 min ou plus, le rappel part au début de la pause |
| Devoirs | 19:00 la veille | Tous les devoirs non faits dus le lendemain, tests compris |
| Événements | 15 min avant | Calendriers autres que cours. Choix : 5 à 60 min |
| Retards | activé | À 8 h et 14 h, devoirs en retard depuis moins de 7 jours, hors tests et examens |

!!! note
    La préférence **Notes GAPS** (activation et intervalle) n'a pas d'effet
    pour l'instant : les annonces de notes et l'intervalle du bot se règlent
    dans [Bot GAPS](bot-gaps.md#configuration).

## Apparence

- Thème **Système**, **Clair** ou **Sombre** : propre à chaque appareil.
- **Nom de l'application**.
