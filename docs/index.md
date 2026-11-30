# Gestion de cours

Application web auto-hébergée pour étudiants HEIG-VD : calendrier des cours,
devoirs, pense-bêtes, notes GAPS et rappels en notification push sur le
téléphone. Elle tourne dans Docker sur ton propre serveur, avec un seul mot de
passe.

<div class="grid cards" markdown>

- **[Installer](installation/index.md)**

    Prérequis, configuration, premier démarrage, accès depuis le téléphone.

- **[Modules](modules/index.md)**

    GAPS, Discord, Mails, Tailscale, mise à jour automatique : active seulement
    ce dont tu as besoin.

- **[Utiliser](utilisation/index.md)**

    Chaque écran de l'application expliqué.

- **[Exploiter](exploitation/mise-a-jour.md)**

    Mises à jour, sauvegardes, dépannage.

</div>

## Fonctions

| Fonction | Module |
|---|---|
| Calendrier, import et export `.ics`, séries récurrentes | de base |
| Devoirs, tests et labos avec échéances et priorités | de base |
| Pense-bêtes en Markdown | de base |
| Rappels push : cours, devoirs, événements, retards | de base |
| Notes GAPS et annonce des nouvelles notes | [GAPS](modules/gaps.md) |
| Annonces et commandes sur Discord | [Discord](modules/discord.md) |
| Boîte mail triée par un outil externe | [Mails](modules/mails.md) |
| Accès HTTPS privé sans ouvrir de port | [Tailscale](installation/tailscale.md) |

## En bref

```bash
git clone https://github.com/blatti-thomas/gestion-cours.git
cd gestion-cours
cp .env.example .env                    # choisir les modules (COMPOSE_PROFILES)
cp gaps-bot/.env.example gaps-bot/.env  # module gaps : identifiants GAPS
docker compose up -d --build
./scripts/mot-de-passe.sh && docker compose up -d gestion-cours
```

Le détail est dans [Installation](installation/index.md).
