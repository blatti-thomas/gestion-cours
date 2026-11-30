# Publication (mainteneur)

Règles pour faire évoluer ce dépôt public sans casser les instances des autres.

## Ce dépôt ne contient rien de personnel
- Pas d'IP, de nom d'hôte, d'email, d'identifiant Discord ou GAPS, ni de chemin
  propre à une installation.
- Tout ce qui dépend d'une installation passe par `.env` (documenté dans
  `.env.example`) ou par un `docker-compose.override.yml` (ignoré par git).
- La config d'un serveur précis (override, scripts de déploiement) vit dans un
  dépôt **privé** séparé, jamais ici.

## Checklist avant push
1. `git diff --cached` relu : pas de secret, pas de donnée perso.
   ```bash
   git diff --cached | grep -niE 'token|password|secret|@|[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}'
   ```
   Toute ligne qui ressort doit s'expliquer.
2. La CI GitHub (`.github/workflows/ci.yml`) est verte : build des images avec
   tous les modules, syntaxe Python et shell. Les instances qui utilisent
   `scripts/maj-auto.sh` n'installent jamais un commit dont la CI est rouge.
3. Un module optionnel doit le rester : l'app démarre et s'affiche sans lui
   (`COMPOSE_PROFILES` vide, pas de Discord, pas de Mails).
4. Nouvelle variable d'environnement ? Elle est ajoutée à `.env.example` (ou à
   `gaps-bot/.env.example`), avec une valeur par défaut qui ne casse pas les
   instances existantes, et documentée dans [Variables d'environnement](variables.md).
5. Changement de schéma SQLite ? La migration est automatique au démarrage :
   une instance existante ne doit rien avoir à faire à la main.
6. Commit au format Conventional Commits, en anglais (`feat:`, `fix:`, `docs:`,
   `style:`, `refactor:`, `chore:`).

## CI

Deux workflows GitHub Actions :

| Workflow | Déclencheur | Contenu |
|---|---|---|
| `ci.yml` | push et pull request | Build des images avec tous les modules, syntaxe Python et shell |
| `docs.yml` | push sur `main` touchant `docs/`, `zensical.toml` ou le workflow ; pull request | `zensical build --strict`, puis publication sur GitHub Pages (pas sur une pull request) |

Une page de doc cassée (lien mort, page absente de `nav`) fait échouer
`docs.yml` sans bloquer les mises à jour automatiques, qui ne regardent que
`ci.yml`.

## Versions
- `main` doit toujours être déployable : les étudiants font `git pull` dessus.
- Pour une version notable, on pose un tag SemVer et on publie une release GitHub
  qui liste les changements et les actions éventuelles côté utilisateur :
  ```bash
  git tag -a v1.1.0 -m "v1.1.0"
  git push origin v1.1.0
  ```
- Un changement qui demande une action manuelle (nouvelle variable obligatoire,
  etc.) est signalé en tête de la release, sous « À faire après mise à jour ».

## Chaîne de déploiement
1. Push sur `main`.
2. La CI construit les images.
3. Sur chaque serveur équipé de `scripts/maj-auto.sh` (cron, toutes les 10 min) :
   - attente de la CI verte ;
   - sauvegarde de la base ;
   - rebuild et healthcheck ;
   - retour automatique et notification push en cas d'échec.

Un commit en échec n'est pas retenté. Pour corriger, pousse un nouveau commit.
