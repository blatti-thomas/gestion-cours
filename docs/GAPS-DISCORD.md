# Bot GAPS et Discord

Module optionnel, activé par `gaps` dans `COMPOSE_PROFILES`.

`gaps-bot` se connecte à GAPS avec tes identifiants, toutes les 30 minutes
(pas entre 23 h et 7 h). Il compare tes notes avec le dernier état connu et
annonce chaque nouvelle note :
- en notification push dans l'app ;
- et, si tu le configures, dans un salon Discord et/ou en message privé.

## Où vont tes identifiants ?
- Ils restent dans `gaps-bot/.env`, sur **ton** serveur.
- Ils ne sont envoyés qu'à `gaps.heig-vd.ch`.
- Le conteneur `gestion-cours` ne les reçoit pas. Il parle au bot via un jeton
  interne (`GAPS_BOT_CONTROL_TOKEN`), sur un réseau Docker privé.

## Variables de `gaps-bot/.env`

| Variable | Obligatoire | Valeur |
|---|---|---|
| `GAPS_BOT_GAPS_USERNAME` | oui | Ton identifiant GAPS (le même que pour te connecter au site) |
| `GAPS_BOT_GAPS_PASSWORD` | oui | Ton mot de passe GAPS |
| `GAPS_BOT_GAPS_STUDENT_ID` | non | Laisse vide : le bot le détecte tout seul sur la page GAPS |
| `GAPS_BOT_DISCORD_BOT_TOKEN` | non | Token du bot (étape 1 ci-dessous) |
| `GAPS_BOT_DISCORD_CHANNEL_ID` | non | ID du salon où publier (requis avec le token) |
| `GAPS_BOT_DISCORD_GUILD_ID` | non | ID de ton serveur Discord. Accélère l'apparition des commandes `/status`, `/check`, `/help` |
| `GAPS_BOT_DISCORD_ROLE_ID` | non | ID d'un rôle à mentionner à chaque nouvelle note |
| `GAPS_BOT_DISCORD_DM_USER_ID` | non | Ton ID utilisateur, pour recevoir aussi les notes en message privé |

Sans token ni salon, Discord est simplement désactivé : le bot vérifie GAPS et
envoie les notes en notification push. La page **Bot GAPS** masque alors tout ce
qui concerne Discord.

## Discord (optionnel)

### 1. Créer le bot Discord

1. Va sur [discord.com/developers/applications](https://discord.com/developers/applications),
   puis **New Application** et donne-lui un nom, par exemple « Notes GAPS ».
2. Onglet **Bot**, puis **Reset Token** : copie le token dans
   `GAPS_BOT_DISCORD_BOT_TOKEN`. Ne le partage jamais. S'il fuit, refais
   **Reset Token**.
3. Aucun « Privileged Gateway Intent » n'est nécessaire, laisse-les désactivés.
4. Onglet **OAuth2 → URL Generator** :
   - Scopes : `bot` et `applications.commands` ;
   - Bot Permissions : `View Channels`, `Send Messages`, `Embed Links`.
5. Ouvre l'URL générée et ajoute le bot à **ton** serveur Discord. Crée-en un
   vide si besoin : bouton **+** dans Discord.

### 2. Récupérer les IDs

1. Dans Discord : **Paramètres utilisateur → Avancés → Mode développeur** (activer).
2. Clic droit sur :
   - le salon, puis **Copier l'identifiant du salon** : `CHANNEL_ID` ;
   - l'icône de ton serveur, puis **Copier l'identifiant du serveur** : `GUILD_ID` ;
   - un rôle (Paramètres du serveur, onglet Rôles), puis **Copier l'identifiant** :
     `ROLE_ID` ;
   - ton propre nom, puis **Copier l'identifiant utilisateur** : `DM_USER_ID`.

Pour mentionner un rôle, active « Autoriser tout le monde à @mentionner ce rôle »
dans ses réglages, ou donne au bot la permission `Mention Everyone`.

## Vérifier

```bash
docker compose up -d gaps-bot
docker compose logs -f gaps-bot
```

Le journal affiche `Discord: desactive` ou le salon utilisé. Avec Discord, le bot
doit apparaître en ligne et `/status` doit répondre. La page
**GAPS** de l'app affiche aussi son état et permet de forcer un check (avec
`GESTION_ADMIN_CODE`).

Au premier passage, le bot enregistre tes notes existantes sans les annoncer.
Seules les nouvelles notes sont ensuite publiées.
