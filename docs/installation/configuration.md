# Configuration

## Récupérer le code

```bash
git clone https://github.com/blatti-thomas/gestion-cours.git
cd gestion-cours
```

## Choisir les modules

La base (calendrier, devoirs, pense-bêtes, fichiers, rappels push) est toujours
là. Le reste est optionnel, voir [Modules](../modules/index.md). Décide
maintenant lesquels tu veux : la plupart des étudiants prennent `gaps` et
`tailscale`.

## Remplir `.env`

```bash
cp .env.example .env
```

Ouvre `.env`. Le fichier est découpé par module :

| Variable | Quand | Rôle |
|---|---|---|
| `COMPOSE_PROFILES` | toujours | Modules actifs, séparés par des virgules sans espace, par exemple `gaps,tailscale` |
| `GESTION_MOT_DE_PASSE_HASH`, `GESTION_SESSION_SECRET` | toujours | **Laisse vide** : le script de l'étape suivante les remplit |
| `VAPID_CONTACT` | toujours | Adresse de contact pour les notifications push (`mailto:...`). Les clés push sont générées au premier démarrage |
| `GAPS_BOT_CONTROL_TOKEN` | module `gaps` | Sortie de `openssl rand -hex 32` |
| `GESTION_ADMIN_CODE` | module `gaps` | Code demandé pour piloter le bot depuis l'app (pause, check, réglages, tests) |
| `TRI_API_URL`, `TRI_API_JETON` | module Mails | Laisse vide pour le désactiver |
| `TS_AUTHKEY`, `TS_HOSTNAME` | module `tailscale` | Voir [Tailscale](tailscale.md) |

La liste complète, avec les variables avancées, est dans
[Variables d'environnement](../developpement/variables.md).

!!! danger "Ne committe jamais `.env`"
    Il contient le hash de ton mot de passe et tes jetons. Il est déjà ignoré
    par git : ne force pas son ajout.

## Module GAPS

Si tu as mis `gaps` dans `COMPOSE_PROFILES` :

```bash
cp gaps-bot/.env.example gaps-bot/.env
```

Remplis `GAPS_BOT_GAPS_USERNAME` et `GAPS_BOT_GAPS_PASSWORD`. Les champs
Discord sont optionnels : vides, les notes arrivent seulement en notification
push. Détails dans [Module GAPS](../modules/gaps.md) et
[Discord](../modules/discord.md).

Génère aussi le jeton partagé entre l'app et le bot, et colle-le dans `.env` :

```bash
openssl rand -hex 32
```

Suite : [Premier démarrage](demarrage.md).
