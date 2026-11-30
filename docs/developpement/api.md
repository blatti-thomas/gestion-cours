# Référence de l'API

API JSON servie par le backend Express sur le port `3000`, sous `/api`.

## Authentification

- Toutes les routes `/api/*` exigent la session, **sauf** `/api/auth/*`.
- La session est un cookie `HttpOnly` posé par `POST /api/auth/connexion`,
  valable 30 jours.
- Les requêtes d'écriture (hors `GET`, `HEAD`, `OPTIONS`) qui portent un
  en-tête `Origin` doivent venir du même hôte, sinon 403 « Origine refusée ».
- Sans session : 401 `{ "error": "Connexion requise", "code": "non_connecte" }`.
- Les actions du bot GAPS marquées **admin** exigent en plus l'en-tête
  `X-Admin-Code` égal à `GESTION_ADMIN_CODE`.

`GET /health` (hors `/api`) répond `{ "status": "ok" }` sans session : c'est le
healthcheck Docker.

## Auth

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/auth/etat` | `{ connecte, configure }` |
| POST | `/api/auth/connexion` | Corps `{ "mot_de_passe": "..." }`. 401 si faux, 429 après 5 échecs en 15 min, 503 si aucun mot de passe n'est configuré |
| POST | `/api/auth/deconnexion` | Efface le cookie |

## Modules et réglages

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/modules` | `{ gaps, mails }` : modules actifs |
| GET | `/api/settings` | Tous les réglages (clé / valeur) |
| PUT | `/api/settings` | Enregistre un ou plusieurs réglages |

## Calendriers et événements

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/calendars` | Calendriers, avec leur nombre d'événements |
| POST | `/api/calendars` | Crée un calendrier |
| PUT | `/api/calendars/:id` | Modifie un calendrier |
| DELETE | `/api/calendars/:id` | Supprime un calendrier et ses imports (avec leurs événements). Les événements créés à la main restent, sans calendrier |
| GET | `/api/calendars/:id/sessions` | Sessions d'import du calendrier |
| DELETE | `/api/calendars/:id/sessions/:sessionId` | Supprime un import et tous ses événements |
| POST | `/api/calendar/import` | Import `.ics` (multipart : `ics`, `calendar_id`, `range_start`, `range_end` facultatifs) |
| GET | `/api/calendar/export` | Export `.ics` (`?calendar_id=` facultatif) |
| GET | `/api/events` | Événements (`?start=&end=` facultatifs) |
| GET | `/api/events/subjects` | Matières des cours importés (30 jours en arrière, 120 en avant) |
| POST | `/api/events` | Crée un événement |
| PUT | `/api/events/:id` | Modifie un événement |
| DELETE | `/api/events/:id` | Supprime un événement |

Sans `range_start` / `range_end`, l'import développe les événements récurrents
de 60 jours en arrière à 2 ans en avant.

## Devoirs et pense-bêtes

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/tasks` | Devoirs (`?completed=true|false`, `?subject=`) |
| POST | `/api/tasks` | Crée un devoir |
| PUT | `/api/tasks/:id` | Modifie un devoir |
| PATCH | `/api/tasks/:id/toggle` | Coche ou décoche |
| DELETE | `/api/tasks/:id` | Supprime |
| GET | `/api/notes` | Pense-bêtes |
| POST | `/api/notes` | Crée |
| PUT | `/api/notes/:id` | Modifie |
| DELETE | `/api/notes/:id` | Supprime |

## Notifications push

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/push/vapid-public-key` | Clé publique VAPID |
| POST | `/api/push/subscribe` | Enregistre l'abonnement de l'appareil |
| POST | `/api/push/unsubscribe` | Le retire |
| GET | `/api/push/subscriptions` | Appareils abonnés |
| DELETE | `/api/push/subscriptions/:id` | Retire un appareil |
| POST | `/api/push/test` | Notification de test vers tous les appareils |
| POST | `/api/push/send` | Notification libre : `{ title, body, tag?, type?, url?, actions? }` |

### Port interne 3001

Le backend écoute aussi sur le port `3001`, **non publié**, joignable
seulement sur le réseau Docker `cours-net`. Il n'expose qu'une route, sans
session : `POST /api/push/send`. `gaps-bot` et `scripts/maj-auto.sh`
l'utilisent pour envoyer leurs notifications. `PORT_INTERNE=0` le désactive.

## Notes GAPS

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/grades` | Notes lues dans le `state.json` de gaps-bot (volume partagé, lecture seule) |

## Bot GAPS

Relais vers l'API de contrôle de `gaps-bot` (port `8081`, non publié, jeton
`GAPS_BOT_CONTROL_TOKEN`).

| Méthode | Chemin | Admin | Rôle |
|---|---|---|---|
| GET | `/api/gaps-bot/status` | | État du bot |
| GET | `/api/gaps-bot/config` | | Réglages du bot |
| PUT | `/api/gaps-bot/config` | oui | Modifie les réglages |
| POST | `/api/gaps-bot/check` | oui | Force un check |
| POST | `/api/gaps-bot/message` | oui | Message libre sur Discord |
| POST | `/api/gaps-bot/pause` | oui | Met le bot en pause |
| POST | `/api/gaps-bot/resume` | oui | Reprend |
| GET | `/api/gaps-bot/discord/meta` | | Salons et rôles Discord disponibles |
| GET | `/api/gaps-bot/bot-history` | | Historique des annonces du bot |
| POST | `/api/gaps-bot/test` | oui | Notification de test (push, salon, DM) |
| GET | `/api/gaps-bot/history` | | Dernières notifications push envoyées (`?limit=`, 100 max) |

## Mails

Tout `/api/mails/*` est relayé vers l'outil de tri externe, voir
[Module Mails](../modules/mails.md).
