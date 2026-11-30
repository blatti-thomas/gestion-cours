# Mise à jour automatique

`scripts/maj-auto.sh` fait suivre à ton serveur les nouvelles versions publiées
sur GitHub, sans risque de casser l'app.

## Ce que fait le script

```mermaid
flowchart TD
    A[cron, toutes les 10 min] --> B{origin/main a bougé ?}
    B -- non --> Z[Rien à faire]
    B -- oui --> C{Commit déjà en échec ?}
    C -- oui --> Z
    C -- non --> D{CI GitHub du commit}
    D -- absente ou en cours --> Y[Attente du prochain passage]
    D -- rouge --> X[Commit marqué en échec]
    D -- verte --> E[Sauvegarde de la base]
    E --> F[Images actuelles étiquetées :avant-maj]
    F --> G[git merge, rebuild]
    G --> H{healthy en moins de 2 min ?}
    H -- oui --> OK[Mise à jour terminée]
    H -- non --> R[Retour au commit et aux images précédents]
    R --> N[Notification push « Mise à jour annulée »]
```

- Une seule exécution à la fois (verrou `flock`).
- Il s'arrête si des fichiers suivis par git ont été modifiés à la main sur le
  serveur : `git status` doit être propre.
- Un commit en échec n'est **pas retenté**. La version suivante poussée sur
  GitHub sera essayée normalement.
- Les données (`data/`, volumes Docker) ne sont jamais touchées par un retour
  arrière.

## Installation

Prérequis : `curl`, `flock` (paquet `util-linux`) et `cron`, présents sur la
plupart des distributions.

```bash
mkdir -p ~/gestion-cours/sauvegardes
crontab -e
```

Ajoute la ligne suivante, en adaptant le chemin :

```bash
*/10 * * * * /home/<toi>/gestion-cours/scripts/maj-auto.sh >> /home/<toi>/gestion-cours/sauvegardes/maj-auto.log 2>&1
```

L'utilisateur du cron doit pouvoir lancer `docker` (groupe `docker`).

## Réglages

Dans `.env`, facultatifs :

| Variable | Défaut | Rôle |
|---|---|---|
| `MAJ_AUTO_EXIGER_CI` | `1` | `0` : déployer sans attendre la CI GitHub (déconseillé) |
| `MAJ_AUTO_SAUVEGARDES` | `./sauvegardes` | Dossier des sauvegardes et journaux |

## Fichiers produits

Dans `sauvegardes/` :

| Fichier | Contenu |
|---|---|
| `maj-auto.log` | Journal de chaque passage (si tu rediriges la sortie du cron ici) |
| `cours-<date>.db` | Sauvegarde de la base avant chaque mise à jour (10 dernières gardées) |
| `maj-<date>.log` | Sortie du build de chaque mise à jour (10 derniers) |
| `commit-en-echec` | Commit qui a échoué, pour ne pas le retenter |

## Suspendre

Commente la ligne avec `crontab -e`. Pour forcer une nouvelle tentative d'un
commit en échec, supprime `sauvegardes/commit-en-echec`.

## Lire le journal

```bash
tail -20 sauvegardes/maj-auto.log
```

| Ligne | Sens |
|---|---|
| `Mise à jour abc1234 -> def5678` puis `OK : ...` | Réussi |
| `Pas encore de CI` / `CI en cours` | Attente, réessai au prochain passage |
| `CI en échec ... pas de déploiement` | Commit ignoré |
| `ÉCHEC : ... Retour à ...` | Rebuild ou healthcheck raté, retour fait |
| `ARRÊT : fichiers suivis modifiés` | Remets le dépôt propre (`git status`, `git stash`) |
