# Variables d'environnement

## `.env` (racine)

Lu par Docker Compose et transmis aux conteneurs.

| Variable | Défaut | Rôle |
|---|---|---|
| `COMPOSE_PROFILES` | vide | Modules : `gaps`, `tailscale`, séparés par des virgules |
| `GESTION_MOT_DE_PASSE_HASH` | vide | Hash scrypt du mot de passe. Rempli par `scripts/mot-de-passe.sh` |
| `GESTION_SESSION_SECRET` | vide | Secret de signature des sessions, 32 caractères min. Créé par `mot-de-passe.sh` |
| `GESTION_COOKIE_SECURE` | `1` | `0` : cookie accepté en HTTP. Test local uniquement |
| `VAPID_CONTACT` | `mailto:admin@example.com` | Contact transmis aux services push |
| `GAPS_BOT_CONTROL_TOKEN` | vide | Jeton partagé app / gaps-bot |
| `GESTION_ADMIN_CODE` | vide | Code des actions admin du bot GAPS. Vide : actions refusées |
| `TRI_API_URL`, `TRI_API_JETON` | vide | Module Mails |
| `TS_AUTHKEY` | vide | Clé d'authentification Tailscale (première connexion) |
| `TS_HOSTNAME` | `cours` | Nom de la machine dans le tailnet |
| `MAJ_AUTO_EXIGER_CI` | `1` | `scripts/maj-auto.sh` : attendre la CI verte |
| `MAJ_AUTO_SAUVEGARDES` | `./sauvegardes` | `scripts/maj-auto.sh` : dossier des sauvegardes |

## Conteneur `gestion-cours`

Fixées dans `docker-compose.yml`, utiles en développement local :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `PORT_INTERNE` | `3001` | Port interne réservé à `POST /api/push/send`. `0` le désactive |
| `DATA_DIR` | `../data` | Dossier de la base et des clés push |
| `SCHEDULER_DESACTIVE` | vide | `1` : aucun rappel envoyé (copie de test) |

## `gaps-bot/.env`

| Variable | Défaut | Rôle |
|---|---|---|
| `GAPS_BOT_GAPS_USERNAME`, `GAPS_BOT_GAPS_PASSWORD` | vide | Identifiants GAPS |
| `GAPS_BOT_GAPS_STUDENT_ID` | détecté | Numéro d'étudiant GAPS |
| `GAPS_BOT_DISCORD_BOT_TOKEN`, `GAPS_BOT_DISCORD_CHANNEL_ID` | vide | Active Discord si les deux sont remplis |
| `GAPS_BOT_DISCORD_GUILD_ID` | vide | Serveur Discord des commandes slash |
| `GAPS_BOT_DISCORD_ROLE_ID` | vide | Rôle mentionné |
| `GAPS_BOT_DISCORD_DM_USER_ID` | vide | Destinataire des DM |

La plupart des clés de `gaps-bot/config.yaml` se remplacent par
`GAPS_BOT_<SECTION>_<CLÉ>`, par exemple `GAPS_BOT_SCHEDULE_INTERVAL_SECONDS`
ou `GAPS_BOT_LOGGING_LEVEL`. Voir [Module GAPS](../modules/gaps.md#reglages-avances).

`GAPS_BOT_CONTROL_TOKEN` et `GAPS_BOT_PUSH_API_URL` sont fournis par
`docker-compose.yml` : ne les mets pas dans `gaps-bot/.env`.
