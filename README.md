# Gestion de cours

Application web auto-hébergée pour étudiants HEIG-VD : calendrier, devoirs, notes,
fichiers, et un bot qui récupère automatiquement les notes GAPS et les annonce
sur Discord et en notification push.

## Stack
- Frontend : React 18, Tailwind CSS, Vite (installable comme app web sur iPhone et Android)
- Backend : Node.js, Express, SQLite
- gaps-bot : Python (scraping GAPS, bot Discord)
- Docker Compose

## Installation
Prérequis : un serveur avec Docker et Docker Compose, et un accès HTTPS
(par exemple Tailscale, voir plus bas).

```bash
git clone https://github.com/blatti-thomas/gestion-cours.git
cd gestion-cours
cp .env.example .env                    # puis remplir GAPS_BOT_CONTROL_TOKEN
cp gaps-bot/.env.example gaps-bot/.env  # identifiants GAPS et Discord
docker compose up -d --build
./scripts/mot-de-passe.sh               # définit le mot de passe de l'app
docker compose up -d gestion-cours
```

L'app écoute sur le port 3000.

## Accès depuis le téléphone (Tailscale)
Le plus simple et le plus fiable : le conteneur `tailscale` inclus donne une adresse
`https://cours.<ton-tailnet>.ts.net` avec un vrai certificat, joignable partout
où Tailscale est actif sur le téléphone.

1. Console Tailscale → **DNS** : activer **MagicDNS** et **HTTPS Certificates**.
2. **Settings → Keys** : générer une auth key.
3. Dans `.env` : `COMPOSE_PROFILES=tailscale`, `TS_AUTHKEY=...`, `TS_HOSTNAME=cours`.
4. `docker compose up -d`, puis ouvrir `https://cours.<ton-tailnet>.ts.net`.
5. iPhone : Safari → Partager → **Sur l'écran d'accueil**. Android : menu → **Installer l'application**.

Le premier chargement peut prendre quelques secondes, le temps d'obtenir le certificat.

## Mise à jour
```bash
git pull
docker compose up -d --build
```

## Sécurité
- Chaque étudiant héberge **sa propre instance** : tes identifiants GAPS restent
  dans `gaps-bot/.env` sur ton serveur et ne sont jamais envoyés ailleurs que sur GAPS.
- Ne committe jamais les fichiers `.env` ni le dossier `data/`.
- N'expose pas l'app directement sur internet : passe par un VPN (Tailscale) ou un
  reverse proxy HTTPS.

## Développement local
```bash
cd backend && npm install && node server.js
cd frontend && npm install && npm run dev   # http://localhost:5173
```

## Licence
MIT
