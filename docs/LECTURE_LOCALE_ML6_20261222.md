<!-- current-native-20261222:begin -->
> **Lecture courante (22 décembre 2026)** : voir [Fédération actuelle ML6](CURRENT_NATIVE_ML6.md). Le démarrage normal utilise le registre Manager courant et les 127 Kristals ; les procédures C1 historiques ci-dessous restent des archives du profil séparé. Aucune nouvelle qualification ni publication.
<!-- current-native-20261222:end -->

# Lecture locale ML6 — 22 décembre 2026

## Deux périmètres, une fédération actuelle

Manager est propriétaire du registre de routage courant de 45 dépôts (127 Kristals).
La génération Light navigation du 22 décembre est le lecteur courant privé,
scellé, des 127 membres × 6 locales (77 graphes, 50 vues natives).
Konstellation complet C1 conserve le profil historique explicite de 20 jeux
de données et ses fonctionnalités natives. Le profil historique ne définit pas
la fédération actuelle. Le lien « Fédération actuelle (127 Kristals) · Light »
est une navigation de premier niveau vers le lecteur courant déjà vérifié,
pas une fusion de graphes, une conversion, une jointure lexicale ni une autorisation.
Aucun nouveau référentiel de Kristals n'est créé. `kristal-public` n'est pas requis par
cette reprise et n'est pas supprimé.

Le lanceur vérifie le registre courant via `kristal_manager.current_federation.verify`,
les 127 liaisons du catalogue Light et le sceau de génération. Les profils C1
ne sont pas régénérés. Le chemin du profil historique est explicite. Le registre
et les ressources restent privés et les deux serveurs sont en loopback.

## Contrat C1

Integration Pack `tools/c1_private_reader_config.py` attend un handoff C2
avec reçus de production privée, observations C1 complètes pour six langues,
digests natifs (graph, registry, crosswalk, catalog), et preuve R7.
`server/integrations/kristal-v11.mjs` limite chaque profil natif à 20 datasets,
vérifie le pin Framework et le fichier d'observations. Les rapports Light R6/R9/R3
ne sont pas ce handoff ; ils ne sont pas convertis en observations V6 ou R7.
La lecture Full native des 127 n'est donc pas activée. Elle requerrait une
production propriétaire admissible par le contrat et un choix de périmètre
approprié ; pas de suppression de la limite ni de substitution de preuves.

## Langue et navigation

La langue de l'interface (fr/en/es/it/fi/de) est séparée des libellés
sémantiques. Les chaînes ajoutées sont exclusivement des chaînes d'interface.
La sélection de langue inscrit `ui` dans l'URL et, pour un centre C1 non MESH,
mémorise temporairement l'identité locale et le digest de graphe. À la reprise,
l'API bootstrap ordinaire, authentifiée, fournit le nouveau contexte :
la position est rétablie seulement si le dataset, la langue, le digest et
l'identité autorisée correspondent. Aucun ancien curseur/contexte n'est réutilisé.
Les liens KU3 externes conservent leur vérification propriétaire existante.
La reprise conserve le centre, pas tous les filtres ni l'historique.

Les graphes, aperçus, le fil de navigation, les listes et résultats de recherche
C1 rendent le marqueur de repli anglais en italique. Pas de détection de langue
par la forme du mot. « Organopónicos » et « guerrilla gardening » sont des
observations directes V6 fr dans le diagnostic fourni ; ils ne sont ni
reclassés ni corrigés par IA. Un défaut réel du dictionnaire relève de diK
et d'une preuve propriétaire, pas d'une substitution dans l'interface.

Le correctif cible les chaînes privées C1 observées et le graphe ; il ne
constitue pas un audit exhaustif des autres composants historiques, du mode
MESH, des 14 langues ou de l'éditorial. Les textes sources ne sont pas traduits.
Les anciens gates, pins, statuts, limitations et preuves restent inchangés.
Pas de publication, activation, acquisition, traduction ou admission.

## Reprise

Utiliser le script `DEMARRER-LECTURE-LOCALE.ps1` installé dans `scripts/`.
Fermer uniquement les deux consoles de service précédentes (Ctrl+C) avant une
nouvelle reprise. Les ports occupés entraînent un refus, sans arrêt de processus
inconnu. Ne pas lancer npm install : les dépendances existantes sont réutilisées.
Le lanceur conserve les profils privés hors Git et ouvre les deux lecteurs.
