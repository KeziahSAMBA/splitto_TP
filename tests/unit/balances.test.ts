import { describe, it, expect } from 'vitest';
import { computeBalances } from '../../src/domain/balances';
import type { Group, Expense } from '../../src/domain/types';

// ─── Helpers ────────────────────────────────────────────────────────────────

function makeGroup(memberIds: string[]): Group {
  return {
    id: 'grp-1',
    name: 'Test Group',
    currency: 'EUR',
    members: memberIds.map((id) => ({ id, name: id, email: `${id}@test.com` })),
  };
}

function makeExpense(overrides: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'split'>): Expense {
  return {
    id: 'exp-1',
    groupId: 'grp-1',
    description: 'Test',
    currency: 'EUR',
    paidAt: new Date('2024-01-01'),
    createdAt: new Date('2024-01-01'),
    ...overrides,
  };
}

// ─── Tests obligatoires ───────────────────────────────────────────────────────

describe('computeBalances', () => {
  it('retourne tous les soldes à 0 pour un groupe sans dépenses', () => {
    const group = makeGroup(['alice', 'bob', 'carol']);
    const balances = computeBalances(group, []);
    expect(balances).toEqual({ alice: 0, bob: 0, carol: 0 });
  });

  it('dépense equal entre 3 personnes, payeur inclus comme bénéficiaire', () => {
    const group = makeGroup(['alice', 'bob', 'carol']);
    const expense = makeExpense({
      amount: 30,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['alice', 'bob', 'carol'] },
    });

    const balances = computeBalances(group, [expense]);

    // alice paie 30, doit 10 → net +20
    // bob et carol doivent chacun 10 → net -10
    expect(balances.alice).toBeCloseTo(20);
    expect(balances.bob).toBeCloseTo(-10);
    expect(balances.carol).toBeCloseTo(-10);
  });

  it('dépense equal entre 3 personnes, payeur PAS bénéficiaire', () => {
    const group = makeGroup(['alice', 'bob', 'carol']);
    const expense = makeExpense({
      amount: 30,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['bob', 'carol'] },
    });

    const balances = computeBalances(group, [expense]);

    // alice paie 30, pas bénéficiaire → net +30
    // bob et carol doivent chacun 15 → net -15
    expect(balances.alice).toBeCloseTo(30);
    expect(balances.bob).toBeCloseTo(-15);
    expect(balances.carol).toBeCloseTo(-15);
  });

  it('plusieurs dépenses qui se compensent partiellement', () => {
    const group = makeGroup(['alice', 'bob']);
    const exp1 = makeExpense({
      id: 'exp-1',
      amount: 40,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['alice', 'bob'] },
    });
    const exp2 = makeExpense({
      id: 'exp-2',
      amount: 20,
      paidBy: 'bob',
      split: { mode: 'equal', beneficiaries: ['alice', 'bob'] },
    });

    const balances = computeBalances(group, [exp1, exp2]);

    // alice: +40 -20 -10 = +10
    // bob: +20 -20 -10 = -10
    expect(balances.alice).toBeCloseTo(10);
    expect(balances.bob).toBeCloseTo(-10);
  });

  it('dépense weighted avec poids non-uniformes', () => {
    const group = makeGroup(['alice', 'bob', 'carol']);
    const expense = makeExpense({
      amount: 60,
      paidBy: 'alice',
      split: { mode: 'weighted', weights: { alice: 1, bob: 2, carol: 3 } },
    });

    const balances = computeBalances(group, [expense]);

    // total poids = 6, alice=10, bob=20, carol=30
    // alice: +60 -10 = +50
    // bob: -20
    // carol: -30
    expect(balances.alice).toBeCloseTo(50);
    expect(balances.bob).toBeCloseTo(-20);
    expect(balances.carol).toBeCloseTo(-30);
    // somme ≈ 0
    const sum = balances.alice + balances.bob + balances.carol;
    expect(sum).toBeCloseTo(0);
  });

  it('dépense percentage avec arrondis (100€ entre 3)', () => {
    const group = makeGroup(['alice', 'bob', 'carol']);
    const expense = makeExpense({
      amount: 100,
      paidBy: 'alice',
      split: {
        mode: 'percentage',
        percentages: { alice: 33.33, bob: 33.33, carol: 33.34 },
      },
    });

    const balances = computeBalances(group, [expense]);

    // La somme des soldes doit être ≈ 0
    const sum = balances.alice + balances.bob + balances.carol;
    expect(sum).toBeCloseTo(0, 5);

    // alice paie 100, doit ~33.33 → net ~66.67
    expect(balances.alice).toBeCloseTo(66.67, 1);
    expect(balances.bob).toBeCloseTo(-33.33, 1);
    expect(balances.carol).toBeCloseTo(-33.34, 1);
  });

  // ─── Cas limites ─────────────────────────────────────────────────────────────

  it('membre supprimé qui figure dans une vieille dépense — ignoré dans les soldes', () => {
    // Le groupe ne contient plus "dave", mais une dépense le mentionne
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 30,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['alice', 'bob', 'dave'] },
    });

    const balances = computeBalances(group, [expense]);

    // dave n'est pas dans le groupe → pas de clé dans balances
    expect('dave' in balances).toBe(false);
    // alice: +30 - 10 = +20, bob: -10
    expect(balances.alice).toBeCloseTo(20);
    expect(balances.bob).toBeCloseTo(-10);
  });

  it('dépense de 0€ — autorisée, tous les soldes restent à 0', () => {
    // Choix : une dépense de 0€ est autorisée (pas d'erreur levée)
    // Elle ne change aucun solde
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 0,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['alice', 'bob'] },
    });

    const balances = computeBalances(group, [expense]);

    expect(balances.alice).toBe(0);
    expect(balances.bob).toBe(0);
  });

  it('dépense avec un seul bénéficiaire (le payeur lui-même) — solde net 0', () => {
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 50,
      paidBy: 'alice',
      split: { mode: 'equal', beneficiaries: ['alice'] },
    });

    const balances = computeBalances(group, [expense]);

    // alice paie 50 et est seul bénéficiaire → net 0
    expect(balances.alice).toBeCloseTo(0);
    expect(balances.bob).toBe(0);
  });

  // ─── Tests additionnels pour tuer les mutants survivants ────────────────────

  it('payeur non-membre du groupe — son solde ne doit PAS apparaître dans les balances', () => {
    // Tue le mutant: `paidBy in balances` → `true` (ligne 24)
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 60,
      paidBy: 'xavier', // xavier N'EST PAS dans le groupe
      split: { mode: 'equal', beneficiaries: ['alice', 'bob'] },
    });

    const balances = computeBalances(group, [expense]);

    // xavier ne doit pas avoir de clé dans les balances
    expect('xavier' in balances).toBe(false);
    // alice et bob se partagent 60€ mais personne n'est crédité (payeur hors groupe)
    expect(balances.alice).toBeCloseTo(-30);
    expect(balances.bob).toBeCloseTo(-30);
  });

  it('weighted : clé de poids pour un non-membre ignorée', () => {
    // Tue le mutant: `memberId in balances` → `true` pour la branche weighted (ligne 38)
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 60,
      paidBy: 'alice',
      split: { mode: 'weighted', weights: { alice: 1, bob: 1, xavier: 2 } },
    });

    const balances = computeBalances(group, [expense]);

    // xavier n'est pas dans le groupe → sa part (30€) est ignorée dans les balances
    expect('xavier' in balances).toBe(false);
    // alice: +60 - 15 = +45 (seuls alice et bob sont dans le groupe)
    expect(balances.alice).toBeCloseTo(45);
    expect(balances.bob).toBeCloseTo(-15);
  });

  it('percentage : clé de pourcentage pour un non-membre ignorée', () => {
    // Tue le mutant: `memberId in balances` → `true` pour la branche percentage (ligne 54)
    const group = makeGroup(['alice', 'bob']);
    const expense = makeExpense({
      amount: 100,
      paidBy: 'alice',
      split: { mode: 'percentage', percentages: { alice: 50, bob: 25, xavier: 25 } },
    });

    const balances = computeBalances(group, [expense]);

    expect('xavier' in balances).toBe(false);
    // alice: +100 - 50 = +50
    expect(balances.alice).toBeCloseTo(50);
    // bob: -25
    expect(balances.bob).toBeCloseTo(-25);
  });

  it('percentage isLast : le dernier bénéficiaire absorbe les centimes (arrondi non-trivial)', () => {
    // Tue les mutants: `isLast = false` (ligne 49) et `entries.length + 1` (ligne 49)
    // Avec 33.333% chacun, la somme des arrondis vaut 99.99 si isLast est ignoré
    const group = makeGroup(['alice', 'bob', 'carol']);
    const expense = makeExpense({
      amount: 100,
      paidBy: 'alice',
      split: {
        mode: 'percentage',
        percentages: { alice: 33.333, bob: 33.333, carol: 33.334 },
      },
    });

    const balances = computeBalances(group, [expense]);

    // La somme des soldes DOIT être exactement 0 (au centime près)
    const sum = balances.alice + balances.bob + balances.carol;
    expect(sum).toBeCloseTo(0, 2);

    // alice paie 100€, déduit ~33.33 → net ~66.67
    expect(balances.alice).toBeCloseTo(66.67, 1);
    // Le dernier bénéficiaire (carol) reçoit le reste : 100 - 33.33 - 33.33 = 33.34
    expect(balances.carol).toBeCloseTo(-33.34, 1);
  });

  it('très grand nombre de membres (10)', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `m${i}`);
    const group = makeGroup(ids);
    const expense = makeExpense({
      amount: 100,
      paidBy: 'm0',
      split: { mode: 'equal', beneficiaries: ids },
    });

    const balances = computeBalances(group, [expense]);

    // m0: +100 -10 = +90
    expect(balances['m0']).toBeCloseTo(90);
    // les autres: -10 chacun
    for (let i = 1; i < 10; i++) {
      expect(balances[`m${i}`]).toBeCloseTo(-10);
    }
    // somme ≈ 0
    const sum = Object.values(balances).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(0);
  });
});
