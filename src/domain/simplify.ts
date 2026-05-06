// src/domain/simplify.ts — simplification des dettes
//
// EXERCICE 2 — À COMPLÉTER EN TDD STRICT
//
// Spec : voir SUJET.md, exercice 2
//
// Le but : transformer un dictionnaire de soldes en LISTE MINIMALE
// de règlements pour solder le groupe.

import type { Balances, Settlement } from './types';

type Entry = [id: string, balance: number];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sortedCreditors(balances: Balances): Entry[] {
  return Object.entries(balances)
    .filter(([, b]) => b > 0)
    .sort((a, b) => b[1] - a[1]);
}

function sortedDebtors(balances: Balances): Entry[] {
  return Object.entries(balances)
    .filter(([, b]) => b < 0)
    .sort((a, b) => a[1] - b[1]);
}

function isSettled(amount: number): boolean {
  return Math.abs(amount) < 1e-9;
}

export function simplifyDebts(balances: Balances): Settlement[] {
  const settlements: Settlement[] = [];
  const creditors = sortedCreditors(balances);
  const debtors = sortedDebtors(balances);

  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const [creditorId, credit] = creditors[ci];
    const [debtorId, debt] = debtors[di];
    const amount = Math.min(credit, -debt);

    settlements.push({ from: debtorId, to: creditorId, amount: round2(amount) });

    creditors[ci] = [creditorId, credit - amount];
    debtors[di] = [debtorId, debt + amount];

    if (isSettled(creditors[ci][1])) ci++;
    if (isSettled(-debtors[di][1])) di++;
  }

  return settlements;
}
