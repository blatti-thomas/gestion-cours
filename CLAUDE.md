# Gestion de cours - dépôt public

- Dépôt **public** (MIT). Aucune donnée personnelle : pas d'IP, nom d'hôte, email,
  identifiant ou chemin propre à une installation. Tout passe par `.env`.
- La config propre au serveur de Thomas vit dans le dépôt privé `gestion-cours-deploy`
  (docker-compose.override.yml, scripts de déploiement).
- Stack : frontend React/Tailwind/Vite, backend Express/SQLite, gaps-bot Python, Docker Compose.
- Données runtime dans `data/` (hors git).

## Publication autonome
- Commit et push sur `main` sans go, pour ce dépôt seulement, si la vérification locale passe
  (esbuild front/back, py_compile, bash -n). Ensuite : vérifier la CI (`gh run list`) et signaler le résultat.
- Toujours un go pour : gestion-cours-deploy, action manuelle sur la prod, force-push.
