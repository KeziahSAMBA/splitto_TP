// src/domain/balances.ts — calcul des soldes d'un groupe
//
// EXERCICE 1 — À COMPLÉTER
//
// Spec : voir SUJET.md, exercice 1
//
// Cette fonction est PURE : pas d'effets de bord, pas d'I/O.
// Elle prend un groupe et ses dépenses, retourne les soldes.

import type { Group, Expense, Balances } from './types';

export function computeBalances(group: Group, expenses: Expense[]): Balances {
  const balances: Balances = {};

  // Initialiser tous les membres à 0
  for (const member of group.members) {
    balances[member.id] = 0;
  }

  for (const expense of expenses) {
    const { amount, paidBy, split } = expense;

    // Le payeur est crédité du montant total
    if (paidBy in balances) {
      balances[paidBy] = (balances[paidBy] ?? 0) + amount;
    }

    if (split.mode === 'equal') {
      const share = amount / split.beneficiaries.length;
      for (const beneficiaryId of split.beneficiaries) {
        if (beneficiaryId in balances) {
          balances[beneficiaryId] -= share;
        }
      }
    } else if (split.mode === 'weighted') {
      const totalWeight = Object.values(split.weights).reduce((s, w) => s + w, 0);
      for (const [memberId, weight] of Object.entries(split.weights)) {
        if (memberId in balances) {
          balances[memberId] -= (weight / totalWeight) * amount;
        }
      }
    } else if (split.mode === 'percentage') {
      const entries = Object.entries(split.percentages);
      const totalPct = entries.reduce((s, [, p]) => s + p, 0);
      // Répartition avec correction du dernier pour éviter les erreurs d'arrondi
      let distributed = 0;
      for (let i = 0; i < entries.length; i++) {
        const [memberId, pct] = entries[i];
        const isLast = i === entries.length - 1;
        const share = isLast
          ? amount - distributed
          : Math.round((pct / totalPct) * amount * 100) / 100;
        distributed += share;
        if (memberId in balances) {
          balances[memberId] -= share;
        }
      }
    }
  }

  return balances;
}
