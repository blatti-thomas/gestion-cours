# Module GAPS

Activé par `gaps` dans `COMPOSE_PROFILES`.

Le conteneur `gaps-bot` se connecte à GAPS avec tes identifiants, par défaut
toutes les 30 minutes, sauf entre 23 h et 7 h (heure de Zurich). Il compare tes
notes avec le dernier état connu et annonce chaque nouvelle note :

- en notification push dans l'app ;
- et, si tu le configures, sur [Discord](discord.md).

L'app affiche aussi tes notes dans l'onglet
[Notes GAPS](../utilisation/notes-gaps.md) et l'état du bot dans
[Bot GAPS](../utilisation/bot-gaps.md).

## Où vont tes identifiants ?

- Ils restent dans `gaps-bot/.env`, sur **ton** serveur.
- Ils ne sont envoyés qu'à `gaps.heig-vd.ch`.
- Le conteneur `gestion-cours` ne les reçoit pas. Il parle au bot via un jeton
  interne (`GAPS_BOT_CONTROL_TOKEN`), sur un réseau Docker privé.

## Configuration

Dans `gaps-bot/.env` :

| Variable | Obligatoire | Valeur |
|---|---|---|
| `GAPS_BOT_GAPS_USERNAME` | oui | Ton identifiant GAPS (le même que sur le site) |
| `GAPS_BOT_GAPS_PASSWORD` | oui | Ton mot de passe GAPS |
| `GAPS_BOT_GAPS_STUDENT_ID` | non | Laisse vide : le bot le détecte sur la page GAPS |

Dans `.env` :

| Variable | Valeur |
|---|---|
| `GAPS_BOT_CONTROL_TOKEN` | `openssl rand -hex 32`. Partagé par l'app et le bot |
| `GESTION_ADMIN_CODE` | Code demandé dans l'app pour piloter le bot |

Les variables Discord sont décrites sur la page [Discord](discord.md).

### Réglages avancés

La plupart des clés de `gaps-bot/config.yaml` peuvent être remplacées par une variable
`GAPS_BOT_<SECTION>_<CLÉ>` dans `gaps-bot/.env`, par exemple :

| Variable | Défaut | Rôle |
|---|---|---|
| `GAPS_BOT_SCHEDULE_INTERVAL_SECONDS` | `1800` | Intervalle entre deux checks |
| `GAPS_BOT_SCHEDULE_QUIET_START` | `23` | Début des heures calmes (pas de check) |
| `GAPS_BOT_SCHEDULE_QUIET_END` | `7` | Fin des heures calmes |
| `GAPS_BOT_GAPS_TIMEOUT` | `45` | Délai max d'une requête GAPS, en secondes |

L'intervalle et les heures calmes se règlent aussi depuis la page
[Bot GAPS](../utilisation/bot-gaps.md) de l'app.

## Premier passage

Au premier check, le bot enregistre tes notes existantes **sans les annoncer**.
Seules les nouvelles notes sont ensuite publiées.

L'état (notes connues, historique) est stocké dans le volume Docker
`gaps-bot-data` (`/data/state.json` dans le conteneur). L'app le lit en lecture
seule pour afficher tes notes.

## Vérifier

```bash
docker compose logs -f gaps-bot
```

Attendu : `Discord: desactive` (ou le salon utilisé), puis des lignes
`Recuperation des notes pour 2026-2027...` et `Changements detectes: 0`.

Dans l'app, la page **Bot GAPS** affiche l'état et permet de forcer un check
avec `GESTION_ADMIN_CODE`.
