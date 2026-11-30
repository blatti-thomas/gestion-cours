# Modules

L'app de base fonctionne seule. Chaque module s'ajoute indépendamment.

| Module | Ce qu'il apporte | Ce qu'il demande | Activation |
|---|---|---|---|
| Base (toujours là) | Calendrier, devoirs, pense-bêtes, fichiers, rappels push | Rien de plus | |
| [`tailscale`](../installation/tailscale.md) | HTTPS depuis le téléphone, sans ouvrir de port | Un compte Tailscale (gratuit) | `tailscale` dans `COMPOSE_PROFILES` |
| [`gaps`](gaps.md) | Tes notes GAPS dans l'app, notification à chaque nouvelle note | Tes identifiants GAPS | `gaps` dans `COMPOSE_PROFILES` |
| [Discord](discord.md) (dans `gaps`) | Annonce aussi les notes dans un salon Discord ou en DM | Un bot Discord | Token et salon remplis dans `gaps-bot/.env` |
| [Mails](mails.md) | Boîte mails triée | Un outil de tri compatible | `TRI_API_URL` et `TRI_API_JETON` remplis |
| [Mise à jour auto](mise-a-jour-auto.md) | Le serveur suit les nouvelles versions tout seul | cron | Ligne cron |

## Comment l'app sait ce qui est actif

Au démarrage, le backend calcule les modules actifs et les expose sur
`GET /api/modules` :

- `gaps` : `COMPOSE_PROFILES` contient `gaps` ;
- `mails` : `TRI_API_URL` et `TRI_API_JETON` sont tous deux remplis.

Le frontend masque ce qui est désactivé : onglets **Notes GAPS** et
**Bot GAPS**, onglet **Mails**, section Mails de la page **Aujourd'hui**,
préférence « Notes GAPS » des notifications. Pas d'onglet vide ni d'erreur. Si
tu ouvres l'adresse d'un module désactivé, l'app te renvoie sur
**Aujourd'hui**.

## Activer ou désactiver un module

1. Modifie `.env` (et `gaps-bot/.env` pour GAPS).
2. Applique :
   ```bash
   docker compose up -d
   ```
3. Pour un module retiré de `COMPOSE_PROFILES`, arrête et supprime aussi son
   conteneur, sinon il continue de tourner :
   ```bash
   docker compose rm -sf gaps-bot     # ou tailscale
   ```

Les données du module (volume `gaps-bot-data`, identité Tailscale) sont
conservées : le réactiver plus tard reprend là où il en était.
