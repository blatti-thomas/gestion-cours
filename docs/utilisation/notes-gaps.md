# Notes GAPS

Nécessite le [module GAPS](../modules/gaps.md). Sans données, l'écran affiche
« Aucune donnée GAPS » jusqu'au premier passage du bot.

## Contenu

- Onglets par semestre, le plus récent en premier. S1 va de septembre à
  janvier, S2 de février à août ; chaque cours est rangé dans le semestre où
  il a le plus de notes.
- Résumé : **Moyenne des notes** (moyenne simple, non pondérée),
  **Notes reçues**, **Suffisantes / insuffisantes** (seuil 4),
  **Dernière synchro**.
- Par cours : moyenne et groupes avec leur poids. Par note : date, poids et
  moyenne de la classe.
- Badge **Nouveau** pour une note de moins de 48 h ; note inférieure à 4 en
  rouge.

Les moyennes de cours et de groupe sont celles de GAPS : l'app ne les
recalcule pas.

## Synchroniser

**Synchroniser** demande un check immédiat au bot. Il faut le
[code administrateur](bot-gaps.md#code-administrateur).
