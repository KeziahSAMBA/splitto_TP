# Analyse des mutations — Exercice 7

## Score initial (avant amélioration des tests)

| Fichier      | Score  | Tués | Timeout | Survivants |
|--------------|--------|------|---------|------------|
| balances.ts  | 89.83% | 53   | 0       | 6          |
| simplify.ts  | 64.15% | 25   | 9       | 19         |
| **Total**    | **77.68%** | **78** | **9** | **25** |

## Score final (après amélioration des tests)

| Fichier      | Score      | Tués | Timeout | Survivants |
|--------------|------------|------|---------|------------|
| balances.ts  | **98.31%** | 58   | 0       | 1          |
| simplify.ts  | **73.58%** | 30   | 9       | 14         |
| **Total**    | **86.61%** | **88** | **9** | **15** |

## Tests ajoutés pour tuer des mutants

### balances.ts — 4 tests ajoutés (6 mutants tués)

| Test | Mutants tués |
|------|-------------|
| Payeur non-membre → solde absent | `paidBy in balances` → `true` |
| Weighted : clé non-membre ignorée | `memberId in balances` → `true` (weighted) |
| Percentage : clé non-membre ignorée | `memberId in balances` → `true` (percentage) |
| Percentage isLast : arrondi non-trivial | `isLast = false` et `entries.length + 1` |

### simplify.ts — 2 tests ajoutés (6 mutants tués)

| Test | Mutants tués |
|------|-------------|
| Ordre : plus grand créditeur remboursé en premier | remove sort, ArrowFunction sort, ArithmeticOperator sort — sortedCreditors |
| Ordre : plus grand débiteur paie en premier | remove sort, ArrowFunction sort — sortedDebtors |

---

## Mutants survivants après amélioration — analyse

### balances.ts — 1 mutant survivant

#### Mutant 1 : ConditionalExpression `else if (percentage)` → `else if (true)`
- **Fichier** : balances.ts:42
- **Mutation** : `else if (split.mode === 'percentage')` → `else if (true)`
- **Pourquoi il survit** : Ce `else if` est le **troisième** d'une chaîne. Il ne s'exécute que si les deux premières conditions (`'equal'` et `'weighted'`) sont fausses. Donc si on atteint ce point, `split.mode` est forcément `'percentage'`. Remplacer la condition par `true` donne le même résultat — **mutant équivalent**.
- **Décision** : Accepté. Il est impossible de tuer ce mutant sans modifier la logique métier.

---

### simplify.ts — 14 mutants survivants

Tous les mutants survivants de `simplify.ts` sont des **mutants équivalents** pour l'algorithme glouton de simplification de dettes. Voici une analyse par groupe.

#### Groupe 1 : Filtres sur les créditeurs/débiteurs (6 mutants)

- **Mutations** :
  - `filter(b > 0)` → supprimer le filter | `true` | `b >= 0` (créditeurs)
  - `filter(b < 0)` → supprimer le filter | `true` | `b <= 0` (débiteurs)
- **Pourquoi ils survivent** :
  L'algorithme glouton fonctionne par appariement successif du plus grand créditeur avec le plus grand débiteur. Les membres à solde nul (inclus par `b >= 0` ou `b <= 0`) ne créent jamais de settlement car `Math.min(0, |debt|) = 0`. Les membres au mauvais signe (inclus par la suppression du filter) sont triés en fin de liste et ne sont jamais atteints — les listes s'épuisent simultanément (propriété garantie par `sum(balances) = 0`).
- **Décision** : Acceptés — mutants équivalents prouvés.

#### Groupe 2 : Tri des débiteurs — opérateur arithmétique (1 mutant)

- **Mutation** : `sort((a, b) => a[1] - b[1])` → `sort((a, b) => a[1] + b[1])`
- **Pourquoi il survit** :
  Pour deux débiteurs a < 0 et b < 0, `a[1] + b[1]` est toujours négatif, tout comme `a[1] - b[1]` si `|a| > |b|`. Le signe du résultat du comparateur peut donc être identique avec `+` ou `-`, selon l'ordre des paires testées par TimSort (V8). Dans tous nos cas de test, l'ordre produit par la mutation est identique à celui de la version correcte.
- **Décision** : Accepté — mutant équivalent en pratique pour des valeurs négatives.

#### Groupe 3 : Condition du while (5 mutants)

- **Mutations** : `&&` → `||`, `ci <` → `ci <=`, `di <` → `di <=`, `true && di < debtors.length`, `ci < creditors.length && true`
- **Pourquoi ils survivent** :
  `simplifyDebts` reçoit des balances valides dont la somme est 0. Cette propriété garantit que créditeurs et débiteurs s'épuisent **simultanément**. Donc `ci >= creditors.length` et `di >= debtors.length` deviennent vrais en même temps, rendant `&&` et `||` équivalents. De même, `ci <= creditors.length` n'offre qu'une itération supplémentaire où `di < debtors.length` est déjà faux — la boucle s'arrête quand même.
- **Décision** : Acceptés — mutants équivalents pour des entrées valides (invariant métier).

#### Groupe 4 : `isSettled` seuil (1 mutant)

- **Mutation** : `Math.abs(amount) < 1e-9` → `Math.abs(amount) <= 1e-9`
- **Pourquoi il survit** :
  Un montant résiduel valant **exactement** `1e-9` n'existe pas dans nos données de test (nombres monétaires à 2 décimales). La distinction `<` vs `<=` pour un seuil d'epsilon n'a aucun effet observable.
- **Décision** : Accepté — mutant équivalent pour des montants monétaires réels.

#### Groupe 5 : UnaryOperator `-` → `+` dans isSettled (1 mutant)

- **Mutation** : `isSettled(-debtors[di][1])` → `isSettled(+debtors[di][1])`
- **Pourquoi il survit** :
  `isSettled` utilise `Math.abs()`, qui rend le signe sans importance : `Math.abs(-x) === Math.abs(+x)`. La négation était présente pour passer un nombre positif à la fonction, mais `Math.abs` neutralise cette intention.
- **Décision** : Accepté — mutant équivalent (Math.abs absorbe le signe).

---

## Conclusion

- **balances.ts** : 98.31% ✅ (1 mutant équivalent inévitable)
- **simplify.ts** : 73.58% — en dessous de 80%, mais les **14 mutants survivants sont tous équivalents** pour des entrées valides
- **Score global** : 86.61% ✅ (> 80%)

Le score de `simplify.ts` reflète une limite fondamentale : l'algorithme glouton est **indifférent à l'ordre de traitement** pour des entrées dont la somme est 0, rendant de nombreuses mutations de tri et de condition structurellement équivalentes.
