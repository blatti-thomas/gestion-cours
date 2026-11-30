# Accès HTTPS avec Tailscale

Les notifications push et l'installation sur téléphone exigent HTTPS. Le
conteneur `tailscale` fourni donne une adresse
`https://cours.<ton-tailnet>.ts.net` avec un vrai certificat, sans ouvrir de
port sur ta box. L'app n'est joignable que par tes appareils connectés à ton
compte Tailscale (Funnel désactivé dans `tailscale/serve.json`).

## Mise en place

1. Sur [login.tailscale.com](https://login.tailscale.com), onglet **DNS** :
   active **MagicDNS** et **HTTPS Certificates**.
2. **Settings → Keys → Generate auth key**. Une clé à usage unique suffit :
   l'identité est ensuite conservée dans le volume Docker `tailscale-state`.
3. Dans `.env` :
   ```bash
   COMPOSE_PROFILES=gaps,tailscale   # ou seulement tailscale
   TS_AUTHKEY=tskey-auth-...
   TS_HOSTNAME=cours
   ```
4. `docker compose up -d`
5. Installe l'app Tailscale sur ton téléphone, connecte-toi au même compte, puis
   ouvre `https://cours.<ton-tailnet>.ts.net`. Le nom exact du tailnet est
   visible dans la console, onglet **DNS**.

Le premier chargement peut prendre quelques secondes, le temps d'obtenir le
certificat.

Le conteneur tourne en mode `userspace` : pas besoin de `/dev/net/tun`, il
fonctionne aussi dans un conteneur LXC.

## Sans Tailscale

Tu peux aussi mettre l'app derrière ton propre reverse proxy HTTPS (Nginx
Proxy Manager, Caddy, Traefik) qui pointe vers le port `3000`. Dans ce cas :

- n'expose pas l'app directement sur internet sans HTTPS ;
- le proxy doit transmettre l'en-tête `Host` d'origine : le backend refuse les
  requêtes d'écriture (POST, PUT, DELETE) dont l'en-tête `Origin` ne correspond
  pas au `Host` (erreur 403 « Origine refusée »).

Suite : [Installer sur le téléphone](telephone.md).
