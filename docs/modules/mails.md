# Module Mails

Actif quand `TRI_API_URL` **et** `TRI_API_JETON` sont remplis dans `.env`.
Sinon, l'onglet **Mails** et la section Mails de **Aujourd'hui** disparaissent.

!!! info "Module pour utilisateurs avancés"
    Ce dépôt ne fournit **pas** l'outil de tri. Le module Mails est une
    interface vers un outil externe (comptes Gmail, règles de tri, suggestions,
    discussion avec un LLM) qui expose une API JSON. Sans un tel outil, laisse
    ces deux variables vides.

## Fonctionnement

Le backend relaie tout ce qui arrive sur `/api/mails/*` vers `TRI_API_URL` :

- `GET /api/mails/boite` devient `GET <TRI_API_URL>/boite`, et ainsi de suite ;
- chaque requête porte l'en-tête `X-Tri-Jeton: <TRI_API_JETON>` ;
- le jeton reste sur le serveur : le navigateur ne parle qu'au backend, protégé
  par la session ;
- les réponses en flux (NDJSON) sont transmises au fil de l'eau, sans tampon ;
- délai maximum : 5 minutes par requête, puis erreur 504.

| Erreur | Cause |
|---|---|
| 503 `mails_non_configure` | Variables absentes |
| 502 « L'outil de tri est injoignable » | `TRI_API_URL` faux, ou outil arrêté |
| 504 « L'outil de tri n'a pas répondu à temps » | Réponse de plus de 5 min |

## API attendue de l'outil

Chemins appelés par le frontend (relatifs à `TRI_API_URL`) :

| Méthode | Chemin | Usage |
|---|---|---|
| GET | `/resume` | Résumé affiché sur **Aujourd'hui** |
| GET | `/boite` | Liste des mails (paramètres de filtre en query) |
| POST | `/etat` | Actualiser l'état Gmail |
| GET | `/mails/{id}` | Détail d'un mail (`?images=1` pour charger les images) |
| POST | `/actions` | Actions groupées (`ids`, `action`, `etiquette`...), par lots de 100 |
| GET | `/etiquettes` | Libellés Gmail (`?compte=` répétable) |
| GET, POST | `/import` | État et lancement de l'import des anciens mails |
| GET, POST | `/regles` | Liste et création des règles |
| PUT, DELETE | `/regles/{id}` | Modifier, supprimer une règle |
| POST | `/regles/{id}/{op}` | Opération sur une règle |
| GET | `/regles/apercu` | Aperçu des mails touchés par une règle |
| GET | `/suggestions` | Suggestions de règles |
| POST | `/suggestions/{id}/{op}` | Accepter ou refuser une suggestion |
| GET | `/journal` | Journal des actions |
| GET, DELETE | `/discussion` | Historique de la discussion, effacement |
| POST | `/discussion` | Question, réponse en flux NDJSON |

Le format exact des réponses est celui attendu par les composants
`frontend/src/components/Mails/`.
