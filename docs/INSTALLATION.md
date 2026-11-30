# Installation pas à pas

Ce guide t'amène d'un serveur vide à l'app installée sur ton téléphone.
Compte environ une heure la première fois.

Chaque étudiant installe **sa propre instance**. Personne d'autre que toi
n'a accès à tes identifiants GAPS ni à tes données.

## 0. Ce qu'il te faut

Le minimum : un serveur Linux allumé en permanence, avec Docker.

Le reste est découpé en **modules optionnels**. Active seulement ceux qui t'intéressent :

| Module | Ce qu'il apporte | Ce qu'il demande | Activation |
|---|---|---|---|
| Base (toujours là) | Calendrier, devoirs, pense-bêtes, rappels push | Rien de plus | |
| `tailscale` | HTTPS depuis le téléphone, sans ouvrir de port. Nécessaire pour la PWA et les notifications push hors réseau local | Un compte Tailscale (gratuit) | `COMPOSE_PROFILES` contient `tailscale` |
| `gaps` | Tes notes GAPS dans l'app, avec une notification à chaque nouvelle note | Tes identifiants GAPS | `COMPOSE_PROFILES` contient `gaps` |
| Discord (dans `gaps`) | Annonce aussi les notes dans un salon Discord ou en DM | Un bot Discord, voir [GAPS-DISCORD.md](GAPS-DISCORD.md) | Token et salon remplis dans `gaps-bot/.env` |
| Mails | Boîte triée par un outil externe | Un outil de tri compatible | `TRI_API_URL` et `TRI_API_JETON` remplis |
| Mise à jour auto | Le serveur suit les nouvelles versions tout seul | cron | Voir l'étape 7 |

Un module désactivé disparaît de l'app : pas d'onglet vide ni d'erreur.

### Quel serveur ?
N'importe quelle machine Linux 64 bits avec environ 1 Go de RAM libre fait l'affaire :
- un vieux PC ou portable laissé allumé ;
- un Raspberry Pi 4 ou 5 ;
- un conteneur LXC ou une VM sur un Proxmox ;
- un petit VPS.

Les conteneurs sont limités à 512 Mo (app) et 256 Mo (bot) dans `docker-compose.yml`.

### Installer Docker
Sur Debian, Ubuntu ou Raspberry Pi OS :

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # puis se déconnecter et se reconnecter
docker compose version          # doit afficher une version
```

## 1. Récupérer le code

```bash
git clone https://github.com/blatti-thomas/gestion-cours.git
cd gestion-cours
```

## 2. Configurer l'app (`.env`)

```bash
cp .env.example .env
```

Ouvre `.env`. Le fichier est découpé par module :

| Variable | Quand | Rôle |
|---|---|---|
| `COMPOSE_PROFILES` | toujours | Modules actifs, par exemple `gaps,tailscale` |
| `GESTION_MOT_DE_PASSE_HASH`, `GESTION_SESSION_SECRET` | toujours | **Laisse vide** : le script de l'étape 4 les remplit |
| `VAPID_CONTACT` | toujours | Adresse de contact pour les notifications push (`mailto:...`). Les clés push sont générées au premier démarrage |
| `GAPS_BOT_CONTROL_TOKEN` | module `gaps` | Sortie de `openssl rand -hex 32` |
| `GESTION_ADMIN_CODE` | module `gaps` | Code demandé pour piloter le bot depuis l'app (pause, check, réglages, tests) |
| `TRI_API_URL`, `TRI_API_JETON` | module Mails | Laisse vide pour le désactiver |
| `TS_AUTHKEY`, `TS_HOSTNAME` | module `tailscale` | Voir l'étape 5 |
| `GESTION_COOKIE_SECURE=0` | jamais en vrai | Seulement pour un test local en `http://` |

## 3. Module GAPS (optionnel)

```bash
cp gaps-bot/.env.example gaps-bot/.env
```

Remplis tes identifiants GAPS. Les champs Discord sont optionnels : laisse-les
vides pour recevoir les notes seulement en notification push. Le détail de chaque
valeur est dans [GAPS-DISCORD.md](GAPS-DISCORD.md).

Ajoute `gaps` à `COMPOSE_PROFILES` dans `.env`.

## 4. Premier démarrage et mot de passe

```bash
docker compose up -d --build     # 3 à 10 min la première fois (build du frontend)
./scripts/mot-de-passe.sh        # choisis le mot de passe de l'app (10 caractères min.)
docker compose up -d gestion-cours
```

Le mot de passe est haché dans le conteneur. Il n'apparaît ni à l'écran ni dans
l'historique du shell.

Vérifier que tout tourne :

```bash
docker compose ps                # gestion-cours doit être "healthy" (et gaps-bot "running" si actif)
docker compose logs -f gaps-bot  # module gaps : Ctrl+C pour quitter
```

## 5. Accès HTTPS avec Tailscale

Les notifications push et l'installation sur téléphone exigent HTTPS. Le conteneur
`tailscale` fourni donne une adresse `https://cours.<ton-tailnet>.ts.net` avec un
vrai certificat, sans ouvrir de port sur ta box.

1. Sur [login.tailscale.com](https://login.tailscale.com), onglet **DNS** :
   active **MagicDNS** et **HTTPS Certificates**.
2. **Settings → Keys → Generate auth key**. Une clé à usage unique suffit, car
   l'identité est ensuite conservée dans un volume Docker.
3. Dans `.env`, ajoute `tailscale` à `COMPOSE_PROFILES` et remplis :
   ```bash
   COMPOSE_PROFILES=gaps,tailscale   # ou seulement tailscale
   TS_AUTHKEY=tskey-auth-...
   TS_HOSTNAME=cours
   ```
4. `docker compose up -d`
5. Installe l'app Tailscale sur ton téléphone, connecte-toi au même compte, puis
   ouvre `https://cours.<ton-tailnet>.ts.net`. Le nom exact du tailnet est visible
   dans la console, onglet **DNS**.

Le premier chargement peut prendre quelques secondes, le temps d'obtenir le certificat.

L'app reste aussi joignable en `http://<ip-du-serveur>:3000` sur ton réseau local.
La connexion y échouera, car le cookie exige HTTPS. C'est voulu.

## 6. Installer l'app sur le téléphone

- **iPhone :** Safari, bouton Partager, puis **Sur l'écran d'accueil**. Les
  notifications push ne marchent qu'une fois l'app ouverte depuis l'écran d'accueil.
- **Android :** Chrome, menu ⋮, puis **Installer l'application**.

Ensuite, dans l'app, va dans **Réglages** et active les notifications.

## 7. Mettre à jour

### Automatiquement (recommandé)
`scripts/maj-auto.sh` vérifie s'il existe une nouvelle version. Si c'est le cas :
- il attend que les tests GitHub (CI) de cette version soient verts ;
- il sauvegarde la base dans `sauvegardes/` ;
- il reconstruit l'app et vérifie qu'elle démarre ;
- **en cas d'échec, il revient tout seul à la version précédente** et t'envoie une
  notification push.

Pour le lancer toutes les 10 minutes, ouvre `crontab -e` et ajoute la ligne
suivante, en adaptant le chemin :

```bash
*/10 * * * * /home/<toi>/gestion-cours/scripts/maj-auto.sh >> /home/<toi>/gestion-cours/sauvegardes/maj-auto.log 2>&1
```

Le script refuse de tourner si tu as modifié des fichiers du dépôt à la main
(`git status` doit être propre).

### À la main

```bash
cd gestion-cours
git pull
docker compose up -d --build
```

Tes données (`data/` et le volume du bot) ne sont pas touchées par une mise à jour.

## 8. Sauvegarder

Tout ce qui compte se trouve à deux endroits :
- `data/` : base SQLite, fichiers uploadés, clés push ;
- le volume Docker `gaps-bot-data` : l'état du bot, pour éviter de ré-annoncer
  toutes les notes.

Garde aussi une copie des deux fichiers `.env`, mais **jamais** dans un dépôt git
ni dans un cloud public.

```bash
docker compose stop
tar czf ~/sauvegarde-cours-$(date +%F).tgz data .env gaps-bot/.env
docker compose start
```

## 9. Dépannage

| Symptôme | Piste |
|---|---|
| `gestion-cours` reste `unhealthy` | `docker compose logs gestion-cours` |
| `gaps-bot` redémarre en boucle | Identifiants GAPS manquants ou faux : `docker compose logs gaps-bot` |
| Onglets « Notes GAPS » et « Bot GAPS » absents | `gaps` manque dans `COMPOSE_PROFILES` : ajoute-le puis `docker compose up -d` |
| La mise à jour auto ne fait rien | Regarde `sauvegardes/maj-auto.log`. CI rouge ou version déjà en échec : le script attend la suivante |
| La connexion échoue sans message clair | Tu es en `http://` : passe par l'adresse HTTPS Tailscale |
| Mot de passe oublié | Relance `./scripts/mot-de-passe.sh` puis `docker compose up -d gestion-cours` |
| Pas de notification sur iPhone | L'app doit être installée sur l'écran d'accueil et les notifications activées dans Réglages |
| L'adresse `.ts.net` ne répond pas | Tailscale actif sur le téléphone ? `docker compose logs tailscale` |
| Onglet Mails absent | Normal sans `TRI_API_URL` / `TRI_API_JETON` |
