# Architecture

## Vue d'ensemble

```mermaid
flowchart LR
    Tel[Téléphone / navigateur] -- HTTPS --> TS[tailscale<br/>profil tailscale]
    TS -- HTTP :3000 --> App
    subgraph Docker [réseau cours-net]
        App[gestion-cours<br/>Express + frontend React]
        Bot[gaps-bot<br/>Python, profil gaps]
    end
    App -- "API de contrôle :8081<br/>jeton GAPS_BOT_CONTROL_TOKEN" --> Bot
    Bot -- "push :3001<br/>POST /api/push/send" --> App
    Bot -- identifiants --> GAPS[gaps.heig-vd.ch]
    Bot -. optionnel .-> Discord
    App -. module Mails .-> Tri[Outil de tri externe]
    App -- Web Push --> Push[Services push<br/>Apple, Google, Mozilla]
    Bot -- écrit --> Vol[(volume<br/>gaps-bot-data)]
    Vol -- lecture seule --> App
    App --- Data[(data/<br/>cours.db,<br/>vapid-keys.json)]
```

## Conteneurs

| Conteneur | Image | Rôle |
|---|---|---|
| `gestion-cours` | `Dockerfile` (Node 20 Alpine, build en deux étapes) | Sert le frontend compilé et l'API, envoie les notifications push, planifie les rappels |
| `gaps-bot` | `gaps-bot/Dockerfile` (Python) | Scrape GAPS, détecte les nouvelles notes, notifie, bot Discord optionnel |
| `gestion-cours-tailscale` | `tailscale/tailscale:stable` | Expose l'app en HTTPS dans ton tailnet (`tailscale/serve.json`) |

## Backend (`backend/`)

- `server.js` : Express, authentification, montage des routes, port interne
  `3001`, service du frontend compilé (`frontend/dist`).
- `auth.js` : session par cookie signé, limitation des essais, contrôle de
  l'origine.
- `db.js` : SQLite (`better-sqlite3`, mode WAL). Tables créées et migrées au
  démarrage (`ALTER TABLE` si une colonne manque).
- `scheduler.js` : chaque minute, envoie les rappels de cours, devoirs,
  événements et tâches en retard, selon les préférences enregistrées.
- `routes/` : une route par domaine, voir la [référence de l'API](api.md).

Tables : `calendars`, `import_sessions`, `events`, `tasks`, `notes`,
`settings`, `push_subscriptions`, `notification_log`.

## Frontend (`frontend/`)

- React 18, Vite, Tailwind CSS, composants shadcn/ui (`src/components/ui/`).
- `src/routes.js` : vues, modules, et `vueActive()` qui masque les vues des
  modules désactivés.
- `src/components/Shell.jsx` : navigation principale.
- `src/store/useStore.js` : état global (Zustand).
- `src/utils/api.js` : tous les appels à l'API.
- `public/manifest.json` et `public/sw.js` : PWA et réception des
  notifications push.

## gaps-bot (`gaps-bot/`)

- `main.py` : boucle de vérification, heures calmes, pause, API de contrôle.
- `core/scraper.py` : connexion et lecture des notes sur GAPS.
- `core/differ.py` : comparaison avec l'état précédent.
- `core/state.py` : `state.json` dans le volume `gaps-bot-data`.
- `core/push_notifier.py`, `core/notifier.py`, `core/discord_bot.py` :
  notifications push et Discord.
- `core/control_api.py` : API aiohttp sur le port `8081` (statut, réglages,
  check, test, message, pause, historique).
- `config.py` + `config.yaml` : configuration, surchargée par les variables
  `GAPS_BOT_*`.

## Sécurité

- Un seul mot de passe, haché en scrypt. Session de 30 jours, cookie
  `HttpOnly`, `Secure`, `SameSite=Strict`.
- Les identifiants GAPS ne sont présents que dans `gaps-bot`.
- Les ports `3001` et `8081` ne sont pas publiés hors du réseau Docker.
- Les actions sensibles sur le bot exigent `GESTION_ADMIN_CODE`.
