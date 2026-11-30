# Discord

Optionnel, à l'intérieur du [module GAPS](gaps.md). Sans token ni salon,
Discord est simplement désactivé : le bot vérifie GAPS et envoie les notes en
notification push. La page **Bot GAPS** masque alors tout ce qui concerne
Discord.

## Variables de `gaps-bot/.env`

| Variable | Obligatoire | Valeur |
|---|---|---|
| `GAPS_BOT_DISCORD_BOT_TOKEN` | pour activer Discord | Token du bot (étape 1) |
| `GAPS_BOT_DISCORD_CHANNEL_ID` | avec le token | ID du salon où publier |
| `GAPS_BOT_DISCORD_GUILD_ID` | non | ID de ton serveur Discord. Accélère l'apparition des commandes slash |
| `GAPS_BOT_DISCORD_ROLE_ID` | non | ID d'un rôle à mentionner à chaque nouvelle note |
| `GAPS_BOT_DISCORD_DM_USER_ID` | non | Ton ID utilisateur, pour recevoir aussi les notes en message privé |

Discord n'est actif que si le token **et** le salon sont remplis.

## 1. Créer le bot

1. Va sur
   [discord.com/developers/applications](https://discord.com/developers/applications),
   puis **New Application**, et donne-lui un nom, par exemple « Notes GAPS ».
2. Onglet **Bot**, puis **Reset Token** : copie le token dans
   `GAPS_BOT_DISCORD_BOT_TOKEN`.
3. Aucun « Privileged Gateway Intent » n'est nécessaire, laisse-les désactivés.
4. Onglet **OAuth2 → URL Generator** :
    - Scopes : `bot` et `applications.commands` ;
    - Bot Permissions : `View Channels`, `Send Messages`, `Embed Links`.
5. Ouvre l'URL générée et ajoute le bot à **ton** serveur Discord. Crée-en un
   vide si besoin : bouton **+** dans Discord.

!!! danger "Le token est un mot de passe"
    Ne le partage jamais. S'il fuit, refais **Reset Token** et mets le nouveau
    dans `gaps-bot/.env`.

## 2. Récupérer les IDs

1. Dans Discord : **Paramètres utilisateur → Avancés → Mode développeur**.
2. Clic droit sur :
    - le salon, puis **Copier l'identifiant du salon** : `CHANNEL_ID` ;
    - l'icône de ton serveur, puis **Copier l'identifiant du serveur** : `GUILD_ID` ;
    - un rôle (Paramètres du serveur, onglet Rôles), puis **Copier l'identifiant** : `ROLE_ID` ;
    - ton propre nom, puis **Copier l'identifiant utilisateur** : `DM_USER_ID`.

Pour mentionner un rôle, active « Autoriser tout le monde à @mentionner ce
rôle » dans ses réglages, ou donne au bot la permission `Mention Everyone`.

## 3. Appliquer

```bash
docker compose up -d gaps-bot
docker compose logs -f gaps-bot
```

Le bot doit apparaître en ligne sur ton serveur Discord.

## Commandes slash

| Commande | Effet |
|---|---|
| `/status` | Statut du bot : uptime, notes suivies, notifications envoyées, dernière et prochaine vérification |
| `/check` | Force une vérification immédiate des notes |
| `/help` | Aide du bot |

Avec `GAPS_BOT_DISCORD_GUILD_ID`, les commandes apparaissent tout de suite sur
ton serveur ; sans, Discord peut mettre un moment à les afficher.

## Réglages depuis l'app

Avec Discord actif, la page [Bot GAPS](../utilisation/bot-gaps.md) permet de
changer le salon, le rôle mentionné, l'envoi en DM, et d'envoyer un message de
test ou un message libre.
