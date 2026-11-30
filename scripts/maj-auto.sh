#!/usr/bin/env bash
# Mise à jour automatique (optionnelle) depuis GitHub, prévue pour cron :
#   */10 * * * * /chemin/vers/gestion-cours/scripts/maj-auto.sh >> /var/log/gestion-cours-maj.log 2>&1
#
# À chaque passage :
#   1. rien à faire si origin/main n'a pas bougé ;
#   2. attend que la CI GitHub du nouveau commit soit verte (MAJ_AUTO_EXIGER_CI=0 pour s'en passer) ;
#   3. sauvegarde la base SQLite et étiquette les images actuelles ;
#   4. rebuild, attend le healthcheck ;
#   5. en cas d'échec : retour automatique au commit et aux images précédents,
#      notification push, et ce commit n'est plus retenté.
# Les données (data/, volumes) ne sont jamais modifiées par un retour arrière.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."

# Réglages MAJ_AUTO_* lus dans .env (cron ne les a pas dans son environnement)
if [ -f .env ]; then
  while IFS='=' read -r cle valeur; do
    case "$cle" in MAJ_AUTO_EXIGER_CI|MAJ_AUTO_SAUVEGARDES) [ -z "${!cle:-}" ] && export "$cle=$valeur" ;; esac
  done < <(grep -E '^MAJ_AUTO_[A-Z_]+=' .env || true)
fi
SAUVEGARDES="${MAJ_AUTO_SAUVEGARDES:-$PWD/sauvegardes}"
EXIGER_CI="${MAJ_AUTO_EXIGER_CI:-1}"
ECHEC="$SAUVEGARDES/commit-en-echec"
log() { echo "[$(date '+%F %T')] $*"; }

# Une seule exécution à la fois
exec 9> /tmp/gestion-cours-maj-auto.lock
flock -n 9 || exit 0

notifier() {
  docker exec gestion-cours node -e "fetch('http://localhost:3001/api/push/send',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:process.argv[1],body:process.argv[2],type:'general'})}).catch(()=>{})" \
    "$1" "$2" > /dev/null 2>&1 || true
}

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  log "ARRÊT : fichiers suivis modifiés à la main sur le serveur."; git status --short --untracked-files=no; exit 1
fi

git fetch -q origin main
AVANT=$(git rev-parse HEAD)
CIBLE=$(git rev-parse origin/main)
[ "$AVANT" = "$CIBLE" ] && exit 0
[ -f "$ECHEC" ] && [ "$(cat "$ECHEC")" = "$CIBLE" ] && exit 0   # déjà tenté, en échec

# CI GitHub du commit visé (dépôt public : API sans jeton)
if [ "$EXIGER_CI" = "1" ]; then
  DEPOT=$(git remote get-url origin | sed -E 's#^(git@github\.com:|https://github\.com/)##; s#\.git$##')
  REPONSE=$(curl -fsS "https://api.github.com/repos/$DEPOT/actions/runs?head_sha=$CIBLE&per_page=20") || {
    log "API GitHub injoignable, nouvel essai au prochain passage."; exit 0; }
  STATUTS=$(printf '%s' "$REPONSE" | grep -oE '"status": *"[a-z_]+"' | sed -E 's/.*"([a-z_]+)"$/\1/' | sort -u)
  CONCLUSIONS=$(printf '%s' "$REPONSE" | grep -oE '"conclusion": *("[a-z_]+"|null)' | sed -E 's/.*: *"?([a-z_]+)"?$/\1/' | sort -u)
  if [ -z "$STATUTS" ]; then log "Pas encore de CI pour ${CIBLE:0:7}, attente."; exit 0; fi
  if [ "$STATUTS" != "completed" ]; then log "CI en cours pour ${CIBLE:0:7}, attente."; exit 0; fi
  if [ "$CONCLUSIONS" != "success" ]; then
    log "CI en échec pour ${CIBLE:0:7} ($CONCLUSIONS) : pas de déploiement."
    echo "$CIBLE" > "$ECHEC"; exit 0
  fi
fi

D=$(date +%Y%m%d-%H%M%S)
mkdir -p "$SAUVEGARDES" data/tmp && chmod 700 "$SAUVEGARDES"
log "Mise à jour ${AVANT:0:7} -> ${CIBLE:0:7}"

# Sauvegarde de la base (API de sauvegarde SQLite, sûre pendant que l'app tourne)
if docker exec -w /app/backend gestion-cours node -e "require('better-sqlite3')('/data/cours.db').backup('/data/tmp/sauvegarde-maj.db').then(()=>{})" 2>/dev/null; then
  mv data/tmp/sauvegarde-maj.db "$SAUVEGARDES/cours-$D.db"
  ls -1t "$SAUVEGARDES"/cours-*.db | tail -n +11 | xargs -r rm -f   # garde les 10 dernières
else
  log "Base non sauvegardée (conteneur arrêté ?), mise à jour poursuivie."
fi

# Images actuelles gardées sous l'étiquette :avant-maj pour un retour sans rebuild
PROJET=$(docker compose config 2>/dev/null | sed -n 's/^name: //p' | head -1)
SERVICES=$(docker compose config --services)
for s in $SERVICES; do
  docker image inspect "$PROJET-$s:latest" > /dev/null 2>&1 && docker tag "$PROJET-$s:latest" "$PROJET-$s:avant-maj"
done

retour() {
  log "ÉCHEC : $1. Retour à ${AVANT:0:7}."
  git reset -q --hard "$AVANT"
  for s in $SERVICES; do
    docker image inspect "$PROJET-$s:avant-maj" > /dev/null 2>&1 && docker tag "$PROJET-$s:avant-maj" "$PROJET-$s:latest"
  done
  docker compose up -d --no-build > /dev/null 2>&1 || true
  echo "$CIBLE" > "$ECHEC"
  notifier "Mise à jour annulée" "La version ${CIBLE:0:7} a échoué ($1). Retour automatique à ${AVANT:0:7}."
  exit 1
}

git merge -q --ff-only origin/main
J="$SAUVEGARDES/maj-$D.log"
docker compose --progress plain up -d --build > "$J" 2>&1 || { tail -30 "$J"; retour "build ou démarrage"; }
ls -1t "$SAUVEGARDES"/maj-*.log | tail -n +11 | xargs -r rm -f

for _ in $(seq 1 40); do
  st=$(docker inspect -f '{{.State.Health.Status}}' gestion-cours 2>/dev/null || echo absent)
  if [ "$st" = healthy ]; then
    log "OK : $(git log --oneline -1)"
    rm -f "$ECHEC"
    exit 0
  fi
  sleep 3
done
docker logs --tail 30 gestion-cours 2>&1 || true
retour "healthcheck ($st)"
