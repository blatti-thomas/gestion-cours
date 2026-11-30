# Bot GAPS

Pilotage du conteneur `gaps-bot`. Nécessite le [module GAPS](../modules/gaps.md).
L'écran s'actualise toutes les 30 secondes.

## État

| État | Signification |
|---|---|
| Actif | Session GAPS active et Discord connecté |
| Dégradé | Bot joignable, mais GAPS non authentifié ou Discord déconnecté |
| En pause | Checks automatiques suspendus |
| Injoignable | Le bot ne répond pas |

La carte **Surveillance GAPS** donne les notes en cache, les cours suivis, la
moyenne, les dernière et prochaine vérifications et la dernière erreur.

!!! note
    Sans Discord configuré, l'état reste **Dégradé** même si GAPS fonctionne.

## Code administrateur

Les actions qui modifient le bot demandent `GESTION_ADMIN_CODE` (voir
[Configuration](../installation/configuration.md)). Menu **⋯**, **Saisir le
code administrateur** : il est mémorisé sur cet appareil seulement, et
**Oublier le code administrateur** l'efface.

## Configuration

| Réglage | Défaut |
|---|---|
| Intervalle de vérification | 30 min (choix : 15 min, 30 min, 1 h, 2 h) |
| Pause nocturne | 23 h à 7 h. Heures identiques : pas de pause |
| Salon de notifications, rôle à mentionner, destinataire des DM | repris de `gaps-bot/.env` |
| Annoncer dans le salon, Envoyer le détail en DM | activés |

**Appliquer au bot** : pris en compte au cycle suivant, sans redémarrage.
Les mentions @everyone et @here sont refusées.

## Actions (menu ⋯)

- **Vérifier maintenant** : une fois par minute au plus.
- **Mettre en pause** / **Reprendre**.
- **Tester les notifications** : Push, Salon Discord, DM Discord.
- **Historique** : 20 dernières annonces Discord et notifications push.
- **Envoyer un message** (si Discord est actif) : vers le salon ou en DM ;
  titre de 256 caractères max, message de 2000. Un envoi dans le salon
  demande une double confirmation.

## Ce qui est annoncé

- Au premier passage, les notes existantes sont enregistrées sans annonce.
- Ensuite : notes nouvelles, modifiées ou supprimées.
- Le DM contient la note. Le salon ne reçoit qu'une annonce, sans ta note.
