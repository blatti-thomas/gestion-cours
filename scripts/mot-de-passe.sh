#!/bin/bash
# Définit le mot de passe unique de l'application (cours + mails) et, s'il manque,
# le secret de session. À lancer sur le serveur, depuis le dossier du projet :
#   ./scripts/mot-de-passe.sh                (conteneur gestion-cours)
# Le mot de passe est saisi sans écho, haché (scrypt) dans le conteneur indiqué,
# et n'apparaît ni à l'écran, ni dans l'historique, ni dans les journaux.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
CONTENEUR="${1:-gestion-cours}"

[ -f .env ] || { umask 077; : > .env; }
read -r -s -p "Nouveau mot de passe (10 caractères minimum) : " MDP; echo
read -r -s -p "Confirmation : " MDP2; echo
[ "$MDP" = "$MDP2" ] || { echo "Les deux saisies diffèrent, rien n'a changé."; exit 1; }
HASH=$(printf '%s' "$MDP" | docker exec -i "$CONTENEUR" node backend/outils/hacher-mot-de-passe.js)
unset MDP MDP2

cp -p .env ".env.avant-mot-de-passe-$(date +%Y%m%d-%H%M%S)"
TMP=$(mktemp); chmod 600 "$TMP"
grep -v -E '^GESTION_MOT_DE_PASSE_HASH=' .env > "$TMP" || true
echo "GESTION_MOT_DE_PASSE_HASH=$HASH" >> "$TMP"
if ! grep -q '^GESTION_SESSION_SECRET=' "$TMP"; then
  echo "GESTION_SESSION_SECRET=$(head -c 48 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n')" >> "$TMP"
fi
cat "$TMP" > .env
rm -f "$TMP"
echo "Mot de passe enregistré dans $(pwd)/.env."
echo "Pour l'appliquer : docker compose up -d $CONTENEUR"
