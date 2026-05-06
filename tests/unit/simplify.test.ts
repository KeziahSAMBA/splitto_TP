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
});
