# Développement local

Prérequis : Node.js 20, et Python 3 pour `gaps-bot`.

## Backend et frontend

Dans deux terminaux :

```bash
cd backend && npm install && GESTION_COOKIE_SECURE=0 node server.js
```

```bash
cd frontend && npm install && npm run dev   # http://localhost:5173
```

- `GESTION_COOKIE_SECURE=0` permet la connexion en HTTP.
- Il faut un mot de passe : définis `GESTION_MOT_DE_PASSE_HASH` et
  `GESTION_SESSION_SECRET` (32 caractères min.) dans l'environnement du
  backend. Le hash se génère sans laisser le mot de passe dans l'historique :
  ```bash
  read -rs MDP && printf '%s' "$MDP" | node backend/outils/hacher-mot-de-passe.js; unset MDP
  ```
- `SCHEDULER_DESACTIVE=1` coupe les rappels automatiques.
- La base et les fichiers vont dans `data/` à la racine du dépôt (ou
  `DATA_DIR`).

## Avec Docker

```bash
cp .env.example .env
COMPOSE_PROFILES=gaps docker compose up -d --build
```

## Documentation

La documentation est un site [Zensical](https://zensical.org) : sources dans
`docs/`, configuration dans `zensical.toml`.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install zensical
zensical serve          # http://localhost:8000, rechargement automatique
zensical build --strict # vérification, comme en CI
```

Pour ajouter une page, crée le fichier `.md` dans `docs/` et ajoute-le à `nav`
dans `zensical.toml`.

## Vérifications avant push

Elles reproduisent la [CI](publication.md#ci) :

```bash
for f in scripts/*.sh; do bash -n "$f"; done
python3 -m compileall -q gaps-bot
COMPOSE_PROFILES=gaps docker compose build
```
