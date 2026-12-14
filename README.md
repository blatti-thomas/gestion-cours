# Gestion de cours

Application web auto-hébergée pour étudiants HEIG-VD :
- calendrier, devoirs, pense-bêtes et rappels push ;
- modules optionnels : notes GAPS (push, et Discord si tu veux), accès HTTPS
  avec Tailscale, boîte mails triée, mise à jour automatique.

Elle s'installe comme une app sur iPhone et Android.

Chaque étudiant héberge **sa propre instance** : tes identifiants GAPS restent sur
ton serveur et ne partent que vers GAPS.

## Démarrage rapide

Prérequis : un serveur Linux avec Docker.

```bash
git clone https://github.com/blatti-thomas/gestion-cours.git
cd gestion-cours
cp .env.example .env                    # choisir les modules (COMPOSE_PROFILES)
cp gaps-bot/.env.example gaps-bot/.env  # module gaps : identifiants GAPS
docker compose up -d --build
./scripts/mot-de-passe.sh && docker compose up -d gestion-cours
```

Ensuite, active l'accès HTTPS avec Tailscale et installe l'app sur ton téléphone.
Le détail de chaque module est dans le guide d'installation.

## Guides
Documentation complète : **https://blatti-thomas.github.io/gestion-cours/**
(sources dans `docs/`).

- [Installation pas à pas](https://blatti-thomas.github.io/gestion-cours/installation/) :
  serveur, Docker, Tailscale, téléphone.
- [Modules](https://blatti-thomas.github.io/gestion-cours/modules/) : GAPS,
  Discord, Mails, mise à jour automatique.
- [Exploitation](https://blatti-thomas.github.io/gestion-cours/exploitation/mise-a-jour/) :
  mise à jour, sauvegarde, dépannage.
- [Publication](https://blatti-thomas.github.io/gestion-cours/developpement/publication/) :
  règles pour contribuer à ce dépôt.

## Widget de téléphone

Avec `WIDGET_ENABLED=1` dans `.env`, `GET /api/widget` renvoie en JSON les 5 prochains cours et les 8 prochaines échéances ouvertes, avec les compteurs à 7 jours et en retard. `WIDGET_BASE_URL` fixe l'adresse utilisée dans les liens.

La route n'a **pas d'authentification** : un widget ne peut garder aucun secret. Ne l'activer que si le serveur n'est joignable que depuis un réseau privé (LAN, VPN).

## Mise à jour
Automatique avec `scripts/maj-auto.sh` dans cron : n'installe que les versions
dont la CI est verte, et revient en arrière tout seul en cas d'échec (voir le
guide). À la main : `git pull && docker compose up -d --build`.

## Sécurité
- Ne committe jamais les fichiers `.env` ni le dossier `data/`.
- N'expose pas l'app directement sur internet : passe par Tailscale ou par un
  reverse proxy HTTPS.

## Stack
- Frontend : React, Tailwind CSS, shadcn/ui, Vite (PWA)
- Backend : Node.js, Express, SQLite
- gaps-bot : Python (scraping GAPS, bot Discord)
- Docker Compose

## Développement local
```bash
cd backend && npm install && GESTION_COOKIE_SECURE=0 node server.js
cd frontend && npm install && npm run dev   # http://localhost:5173
```

## Licence
MIT
