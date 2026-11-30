# Premier démarrage

## Build et mot de passe

```bash
docker compose up -d --build     # 3 à 10 min la première fois (build du frontend)
./scripts/mot-de-passe.sh        # choisis le mot de passe de l'app (10 caractères min.)
docker compose up -d gestion-cours
```

`mot-de-passe.sh` :

- demande le mot de passe deux fois, sans l'afficher ;
- le hache (scrypt) dans le conteneur `gestion-cours` ;
- écrit `GESTION_MOT_DE_PASSE_HASH` dans `.env`, et crée `GESTION_SESSION_SECRET`
  s'il manque ;
- garde une copie de l'ancien `.env` (`.env.avant-mot-de-passe-<date>`).

Le mot de passe n'apparaît ni à l'écran, ni dans l'historique du shell, ni dans
les journaux. Tant qu'il n'est pas défini, l'API refuse toutes les requêtes.

## Vérifier

```bash
docker compose ps                # gestion-cours doit être "healthy"
docker compose logs gestion-cours | grep Modules
```

La ligne `[Modules]` indique les modules vus par l'app, par exemple
`GAPS actif, Mails désactivé`.

Avec le module `gaps` :

```bash
docker compose logs -f gaps-bot  # Ctrl+C pour quitter
```

Le journal affiche `Discord: desactive` (ou le salon utilisé), puis le premier
check GAPS.

## La connexion

- Une session dure **30 jours** (cookie `HttpOnly`, `Secure`, `SameSite=Strict`).
- Après **5 essais ratés en 15 minutes** depuis la même adresse, la connexion
  est bloquée jusqu'à la fin de la fenêtre.
- Le cookie exige HTTPS : en `http://<ip>:3000`, la connexion échoue. C'est
  voulu, passe par [Tailscale](tailscale.md) ou un reverse proxy HTTPS.

!!! tip "Test local en HTTP"
    Pour un test sur ta machine uniquement, `GESTION_COOKIE_SECURE=0` dans
    `.env` lève l'exigence HTTPS. Ne le laisse jamais sur un serveur.

Suite : [Accès HTTPS avec Tailscale](tailscale.md).
