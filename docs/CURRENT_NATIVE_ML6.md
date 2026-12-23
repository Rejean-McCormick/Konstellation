# Fédération actuelle — Konstellation (Full), lecture ML6

**Portée opérationnelle : 127 Kristals / 45 dépôts, six langues.** Le
démarrage normal n'utilise plus les 20 jeux historiques de C1. La source
d'identité est le registre courant de Kristal Manager, non kristal-public.
Les 45 clones sont dans `C:\mycode\Kristal\Kristal-GitHub`.
La lecture actuelle est privée, volontaire, en loopback ; ni qualification
sémantique indépendante ni publication ne sont impliquées.

## Contrats et responsabilités

- Manager vérifie l'appartenance, les commits et les identités d'état via
  `kristal_manager.current_federation.verify`. Un changement de commit
  exige une nouvelle capture et les ressources de lecture correspondantes.
- Konstellation lit les graphes natifs v11 déclarés dans
  `canon/state.index.json` par objets Git au commit lié. L'application
  n'importe pas leur canon dans un second référentiel et ne fabrique pas
  de profil de lecture C1. Le même moteur de navigation, les filtres, les
  preuves d'assertions et les voisins paginés sont réutilisés.
- Les 50 autres formes du catalogue ne sont pas assimilées par défaut à
  des graphes. Le lecteur réutilise les observations exactes de Manager
  scellées dans la génération Light Final R3, dont les chemins et les
  empreintes sont vérifiés sur les blobs Git. Il rend les artefacts
  enregistrés navigables, leurs valeurs natives, les observations
  propriétaires disponibles et les documents sources. Les contrats non
  reconnus restent signalés comme tels. Aucun lien sémantique n'est tiré
  d'un chemin de fichier ou d'un extrait.
- Les ressources diK/ML6 existantes (dont les preuves R6) sont utilisées
  directement depuis la génération locale Light vérifiée. Les mêmes
  modules `multilingual-read`, `r6-reader`, `r6-policy`,
  `semantic-display` et `ui-languages` sont chargés par Full après
  validation de leurs empreintes. Ce n'est pas une traduction des textes :
  la projection linguistique résout une identité dans la langue demandée
  selon les observations et les preuves existantes. Le repli anglais est
  marqué [EN]. Une observation directe portant une forme étrangère ne doit
  pas être reclassée selon son orthographe. Les valeurs structurées et les
  représentations ne deviennent pas des noms. Les textes sources restent
  accessibles dans leur forme originale ; pas de faux libellé.
- Skope et Kristalizer restent des outils propriétaires de production /
  proposition, pas des traducteurs de textes et pas des routines du
  lecteur. Pas de nouvelle acquisition, de mutation diK, de réadmission de
  candidat, de conversion en V11, de Gateway ou de réécriture de canon.
- L'ancien profil C1 privé (20 jeux au maximum) et son contrat Framework
  demeurent inchangés. Les routes de ce profil, dont MESH paginé, les
  références inter-Kristals C1 et les fiches C1, ne sont pas présentées
  comme des capacités validées du nouveau lecteur. Elles restent
  disponibles dans leur mode historique explicite. Les endpoints
  externes SA/Kompiler et public sont refusés dans la lecture actuelle.

## Navigation

Le sélecteur en haut contient les 127 titres de domaine dans la langue
d'interface. Sur un graphe, l'entrée est une notion réellement connectée
en privilégiant le titre du domaine, puis les connexions documentées.
L'Astrolabe, la constellation, les filtres de relation et direction, la
pagination des voisins, la liste, le tableau et l'inspecteur sont ceux de
Konstellation. La langue est inscrite dans l'URL ; le centre est repris
seulement si la même identité et le même digest de graphe sont vérifiés.
Les valeurs hors précision ou d'un type non pris en charge par l'ancien
moteur restent accessibles dans le blob brut ; le compteur de relations
non projetées en indique le nombre. Les sources originales ne sont pas
modifiées et le lecteur ne prétend pas que toutes les assertions sont
vraies. Les autres formes ouvrent la lecture native, pas un graphe fictif.

## Mise en place et redémarrage

Le pack de consolidation vérifie le registre Manager, les 1121 ressources
de la génération Light Navigation, les chemins Git et les preuves. Il
construit un manifeste privé hors Git (références et empreintes, pas un
nouveau corpus), audite les 762 périmètres de langue avec le moteur Full
et teste les scripts avant de construire l'interface Astro avec les
dépendances installées. Les logs et sauvegardes sont gardés dans une
nouvelle génération `%LOCALAPPDATA%\Konstellation\current-native\`.
Seulement après succès, `SELECTED.json` désigne ce manifeste et le
rapport d'audit par empreinte. Ce pointeur est local, jamais commité.

Fermer les consoles de service précédentes avec Ctrl+C. Lancer :

```powershell
& 'C:\mycode\Konstellation\Konstellation\scripts\DEMARRER-LECTURE-LOCALE.ps1'
```

Options : `-Locale es`, `-FullOnly`, `-NoOpen`, `-FullPort 4321`,
`-LightPort 65356`. Les ports occupés sont refusés, aucun processus
inconnu n'est arrêté. Le lanceur vérifie de nouveau le registre et le
rapport, puis teste le catalogue et les parcours Governance/Accounting
dans chacune des six langues. Light reste le candidat préexistant.

Le rapport `AUDIT.json` décrit les comptes réellement observés par
langue (graphes, formes natives, libellés sélectionnés et manquants,
replis anglais, assertions non projetées, artefacts lus). Une couverture
de 762 périmètres ne signifie pas 100 % de libellés disponibles dans diK.
Revue navigateur et qualification indépendante restent distinctes.
Ne jamais publier le manifeste, les ressources privées ou les captures.

## Mode C1 historique

Conserver les anciens profils s'ils sont nécessaires à un diagnostic.
Pour les utiliser, fermer le serveur courant, retirer les variables
`KONSTELLATION_CURRENT_CONFIG` et `KONSTELLATION_CURRENT_SHA`, définir
explicitement `KONSTELLATION_V11_CONFIG` sur le profil historique,
`KONSTELLATION_C1_EXPLORER=true`, profil local et host 127.0.0.1,
puis `npm.cmd start` dans Full. Aucune tentative de réutilisation d'un
profil historique comme catalogue courant n'est permise.

<!-- current-local-launchers-20261222:begin -->

## Etat operationnel courant - 22 decembre 2026

La federation courante est coordonnee par Kristal Manager.
45 depots GitHub et 127 Kristals sont raccordes.
L'audit local des 762 perimetres ML6 est reussi.
88 558 assertions de graphes sont preservees, sans omission.
180 artefacts natifs ont ete verifies.

### Demarrage quotidien

- Full : Konstellation.cmd, a la racine du depot.
- Light : LANCER_LIGHT_LOCAL.cmd, a la racine du depot.
- Les deux : scripts/DEMARRER-LECTURE-LOCALE.ps1 dans Full.

Full : http://127.0.0.1:4321/
Light : http://127.0.0.1:65356/

Les lanceurs utilisent la generation locale selectionnee et verifiee.
Aucune reconstruction ou acquisition automatique au demarrage.
Les anciens lanceurs de construction et profils C1 restent historiques.

### Limites

La couverture des six langues ne signifie pas que tous les
libelles semantiques existent dans chacune des langues.
Les projections reutilisent les ressources diK existantes.
Aucune traduction automatique de documents.

Trois Kristals restent sans artefact raccorde par le lecteur natif :
koa-ecosystem, policeops et power-dynamics.

La qualification semantique independante et la publication ne sont
pas impliquees par le succes de l'audit local.

<!-- current-local-launchers-20261222:end -->
