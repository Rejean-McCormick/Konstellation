# Navigation adaptative

## 1. Idée centrale

Konstellation n'associe pas une interface à un domaine. Il reconnaît des **affordances structurelles** et compose des recettes de navigation réutilisables.

```text
structure visible
  -> affordances
  -> recettes applicables
  -> NavigationPlan
  -> projection
  -> renderer
```

## Navigation au clavier

Dans l’explorateur ou le lecteur V11, utilisez les titres et les commandes pour passer de la recherche à la fiche sélectionnée. Les annonces indiquent le chargement, le nombre de résultats et la sélection. Les relations peuvent aussi se lire dans les vues textuelles disponibles.

Au début de la page, appuyez sur Tab pour atteindre **Aller au contenu principal** (**Skip to main content** en anglais), puis sur Tab pour **Explorer la page** (**Explore page** en anglais). Ouvrez l’explorateur avec Entrée et cherchez un nom ou choisissez une catégorie. Sélectionnez un résultat pour y placer le focus. Une seconde pression sur Entrée active la commande. Échap ferme l’explorateur et ramène au bouton d’ouverture.

**Essai local du 31 décembre 2026.** L’explorateur a passé les quatre vérifications sur un paquet de démonstration. Le lecteur V11 a fait l’objet d’un essai distinct avec des réponses simulées. Les vérifications ont porté sur l’ouverture, le champ de recherche, le retour du focus et le raccourci vers le contenu principal. Les essais avec un lecteur d’écran et une plage braille restent à faire.

## 2. Vocabulaire d'affordances

Le vocabulaire cible comprend au minimum :

- `network`
- `temporal`
- `hierarchy`
- `dependency`
- `sequence`
- `stateMachine`
- `conditionalTransition`
- `causal`
- `signedCausal`
- `cycle`
- `spatial`
- `multiScale`
- `multiplex`
- `proof`
- `argumentation`
- `multidimensional`
- `quantitative`
- `evidential`
- `provenance`
- `versioned`
- `eventStream`
- `resourceAllocation`
- `classification`
- `conflict`
- `succession`
- `lineage`
- `actionability`
- `stateful`

Un score d'affordance mesure **la pertinence navigationnelle**, pas la vérité, la qualité ou l'importance scientifique.

## 3. Sources de signal

Ordre de préférence :

1. structure canonique explicite du Kristal ;
2. `navigationHints` validés ;
3. schémas de types/relations ;
4. topologie observée ;
5. heuristiques lexicales en fallback.

Les hints doivent renforcer une structure cohérente, pas inventer une structure absente.

## 4. Profils multi-portée

Konstellation peut calculer :

- profil global du pack ;
- profil par type d'entité ;
- profil d'un result set ;
- profil du focus courant.

Le planner combine ces profils plutôt que de choisir une UI une fois pour toutes à l'ouverture.

## 5. Recettes

Recettes génériques principales :

| Recette | Affordances principales | Intention |
|---|---|---|
| `catalogue` | universelle | Parcourir la sélection |
| `constellation` | network | Explorer le voisinage |
| `timeline` | temporal | Explorer dans le temps |
| `hierarchy` | hierarchy | Parcourir une structure parent/enfant |
| `dependencies` | dependency | Comprendre prérequis et dérivations |
| `path` | sequence/stateMachine/conditionalTransition | Suivre un parcours |
| `feedback` | causal + cycle | Comprendre une boucle |
| `proofs` | proof | Explorer preuve/réfutation/dépendances |
| `arguments` | argumentation | Comparer positions et arguments |
| `dimensions` | multidimensional | Comparer des profils |
| `states` | stateful/eventStream | Explorer états et changements |
| `evolution` | lineage/succession/versioned | Suivre une lignée ou révision |
| `divergences` | conflict | Examiner les conflits explicites |
| `traceability` | evidential/provenance | Suivre évidence et provenance |
| `action-context` | actionability | Comprendre conditions de décision/action |
| `table` | universelle | Comparer de façon tabulaire |

La cible 1.0 ajoute explicitement les recettes `multiscale` et `spatial` lorsque les renderers correspondants sont disponibles.

## 6. Planner

Conceptuellement :

```text
score(recipe) =
  applicabilité(structure)
  + force(affordances)
  + préférence Lens/hints
  + pertinence focus
  - coût projection
  - redondance avec recettes déjà proposées
```

Une recette requise est rejetée si ses affordances minimales sont sous le seuil d'applicabilité.

## 7. NavigationPlan

Le plan doit contenir :

- version du schéma ;
- mode ;
- `derived: true` ;
- sémantique explicite `navigation-affordances-not-kristal-authority` ;
- type et Lens ;
- recette primaire ;
- vues alternatives ;
- actions contextuelles ;
- profil d'affordances ;
- raisons et relations structurantes.

## 8. Intentions UX

L'UI ne doit pas obligatoirement exposer les noms techniques des renderers. Elle peut parler en intentions :

- « Suivre la trajectoire »
- « Voir les prérequis »
- « Comprendre la preuve »
- « Changer d'échelle »
- « Examiner les divergences »

Le `recipeId` reste stable sous ces labels contextuels.
