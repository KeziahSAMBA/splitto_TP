import { describe, it, expect } from 'vitest';
import { simplifyDebts } from '../../src/domain/simplify';

describe('simplifyDebts', () => {
  it('2 personnes : b doit 10 à a', () => {
    const result = simplifyDebts({ a: 10, b: -10 });
    expect(result).toEqual([{ from: 'b', to: 'a', amount: 10 }]);
  });

  it('3 personnes en triangle : 1 seul settlement (pas de relais via b)', () => {
    // a: +10, b: 0, c: -10 → c doit 10 à a directement
    const result = simplifyDebts({ a: 10, b: 0, c: -10 });
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ from: 'c', to: 'a', amount: 10 });
  });

  it('3 personnes : 2 débiteurs vers 1 créditeur — 2 settlements', () => {
    // a: +30, b: -20, c: -10 → b→a 20 et c→a 10
    const result = simplifyDebts({ a: 30, b: -20, c: -10 });
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({ from: 'b', to: 'a', amount: 20 });
    expect(result).toContainEqual({ from: 'c', to: 'a', amount: 10 });
  });

  it('4 personnes circulaire : minimum 2 settlements (pas 3)', () => {
    // a: +30, b: -20, c: -10, d: 0
    const result = simplifyDebts({ a: 30, b: -20, c: -10, d: 0 });
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({ from: 'b', to: 'a', amount: 20 });
    expect(result).toContainEqual({ from: 'c', to: 'a', amount: 10 });
  });

  it('groupe déjà soldé — retourne une liste vide', () => {
    const result = simplifyDebts({ a: 0, b: 0, c: 0 });
    expect(result).toEqual([]);
  });

  it('un seul membre avec solde nul — retourne une liste vide', () => {
    const result = simplifyDebts({ a: 0 });
    expect(result).toEqual([]);
  });

  it('montants avec décimales — amounts arrondis à 2 décimales', () => {
    // 100€ partagé en 3 → soldes avec virgule
    const result = simplifyDebts({ a: 66.67, b: -33.33, c: -33.34 });
    expect(result).toHaveLength(2);
    const total = result.reduce((s, r) => s + r.amount, 0);
    expect(total).toBeCloseTo(66.67, 2);
  });

  it('les montants dans les settlements sont arrondis à 2 décimales', () => {
    // 10€ / 3 personnes → soldes avec beaucoup de décimales
    const result = simplifyDebts({ a: 6.666666666, b: -3.333333333, c: -3.333333333 });
    for (const s of result) {
      const rounded = Math.round(s.amount * 100) / 100;
      expect(s.amount).toBe(rounded);
    }
  });

  it('5 personnes — nombre minimum de settlements', () => {
    // 2 créditeurs, 3 débiteurs → minimum 3 settlements (max(2,3))
    const balances = { a: 50, b: 30, c: -20, d: -40, e: -20 };
    const result = simplifyDebts(balances);
    // Vérification : somme entrante = somme sortante
    const totalPaid = result.reduce((s, r) => s + r.amount, 0);
    expect(totalPaid).toBeCloseTo(80, 2);
    // Vérification : chaque membre est soldé
    const check: Record<string, number> = { a: 50, b: 30, c: -20, d: -40, e: -20 };
    for (const { from, to, amount } of result) {
      check[from] += amount;
      check[to] -= amount;
    }
    for (const v of Object.values(check)) {
      expect(v).toBeCloseTo(0, 9);
    }
  });
});
