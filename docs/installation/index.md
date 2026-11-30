# Prérequis

Ce guide t'amène d'un serveur vide à l'app installée sur ton téléphone. Compte
environ une heure la première fois.

Chaque étudiant installe **sa propre instance**. Personne d'autre que toi n'a
accès à tes identifiants GAPS ni à tes données.

## Étapes

1. [Prérequis](index.md) : serveur et Docker (cette page).
2. [Configuration](configuration.md) : récupérer le code, choisir les modules, remplir `.env`.
3. [Premier démarrage](demarrage.md) : build, mot de passe, vérification.
4. [Accès HTTPS avec Tailscale](tailscale.md) : adresse `https://` depuis le téléphone.
5. [Installer sur le téléphone](telephone.md) : PWA et notifications.

## Quel serveur ?

N'importe quelle machine Linux 64 bits avec environ 1 Go de RAM libre, allumée
en permanence :

- un vieux PC ou portable laissé allumé ;
- un Raspberry Pi 4 ou 5 ;
- un conteneur LXC ou une VM sur un Proxmox ;
- un petit VPS.

Les conteneurs sont limités à 512 Mo (app) et 256 Mo (bot GAPS) dans
`docker-compose.yml`.

## Installer Docker

Sur Debian, Ubuntu ou Raspberry Pi OS :

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # puis se déconnecter et se reconnecter
docker compose version          # doit afficher une version
```

!!! warning "Version de Docker Compose"
    Il faut Docker Compose **2.24 ou plus récent** : `docker-compose.yml`
    déclare `gaps-bot/.env` comme facultatif (`required: false`), ce que les
    versions plus anciennes refusent.

Installe aussi `git` si ce n'est pas déjà fait (`sudo apt install git`).
