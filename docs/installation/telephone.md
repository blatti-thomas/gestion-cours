# Sur le téléphone

L'application est une PWA : une fois ajoutée à l'écran d'accueil, elle s'ouvre
en plein écran comme une app et peut recevoir des notifications push.

!!! warning "HTTPS obligatoire"
    Les notifications push et l'installation ne fonctionnent qu'en HTTPS.
    [Tailscale](tailscale.md) le fournit sans configuration.

## Installer

=== "iPhone (Safari)"

    1. Ouvre l'adresse de l'app dans **Safari**.
    2. Bouton **Partager**, puis **Sur l'écran d'accueil**.
    3. Ouvre l'app **depuis l'icône** : les notifications ne marchent que dans
       l'app installée, avec iOS 16.4 ou plus récent.

=== "Android (Chrome)"

    1. Ouvre l'adresse de l'app dans **Chrome**.
    2. Menu **⋮**, puis **Installer l'application** (ou **Ajouter à l'écran
       d'accueil**).

## Activer les notifications

1. Connecte-toi, puis va dans **Réglages**, section **Notifications push**.
2. **Activer**, puis accepte la demande du système.
3. **Tester** sur l'appareil : une notification « Les notifications push
   fonctionnent ! » doit arriver.

Chaque appareil s'inscrit séparément. La liste **Appareils inscrits** permet
d'en retirer un.

## Hors ligne

Sans connexion au serveur, l'app affiche une page **Serveur injoignable** et
réessaie toutes les 5 secondes. Les données ne sont pas consultables hors
ligne. Avec Tailscale, vérifie que l'app Tailscale est active sur le téléphone.
