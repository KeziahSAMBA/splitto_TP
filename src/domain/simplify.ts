// src/domain/simplify.ts — simplification des dettes
//
// EXERCICE 2 — À COMPLÉTER EN TDD STRICT
//
// Spec : voir SUJET.md, exercice 2
//
// Le but : transformer un dictionnaire de soldes en LISTE MINIMALE
// de règlements pour solder le groupe.

import type { Balances, Settlement } from './types';

export function simplifyDebts(balances: Balances): Settlement[] {
  const settlements: Settlement[] = [];
  const creditors = Object.entries(balances)
    .filter(([, b]) => b > 0)
    .sort((a, b) => b[1] - a[1]);
  const debtors = Object.entries(balances)
    .filter(([, b]) => b < 0)
    .sort((a, b) => a[1] - b[1]);

  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const [creditorId, credit] = creditors[ci];
    const [debtorId, debt] = debtors[di];
    const amount = Math.min(credit, -debt);

    settlements.push({ from: debtorId, to: creditorId, amount });

    creditors[ci] = [creditorId, credit - amount];
    debtors[di] = [debtorId, debt + amount];

    if (creditors[ci][1] < 1e-9) ci++;
    if (-debtors[di][1] < 1e-9) di++;
  }

  return settlements;
}
