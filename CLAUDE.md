# Gestion de cours - dépôt public

- Dépôt **public** (MIT). Aucune donnée personnelle : pas d'IP, nom d'hôte, email,
  identifiant ou chemin propre à une installation. Tout passe par `.env`.
- La config propre au serveur de Thomas vit dans le dépôt privé `gestion-cours-deploy`
  (docker-compose.override.yml, scripts de déploiement).
- Stack : frontend React/Tailwind/Vite, backend Express/SQLite, gaps-bot Python, Docker Compose.
- Données runtime dans `data/` (hors git).
