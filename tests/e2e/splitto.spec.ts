// tests/e2e/splitto.spec.ts
// Exercice 6 — Tests E2E Playwright (Page Object Model)

import { test, expect } from '@playwright/test';
import { HomePage } from './pages/HomePage';
import { GroupPage } from './pages/GroupPage';

// ─── Isolation totale : reset avant chaque test ──────────────────────────────
test.beforeEach(async ({ page }) => {
  await page.request.post('/_test/reset');
  await page.goto('/');
});

// ─── Scénario 1 : Créer un groupe avec 3 membres ─────────────────────────────
test('créer un groupe avec 3 membres', async ({ page }) => {
  const home = new HomePage(page);

  await home.createGroup('Vacances', [
    'Alice <alice@example.com>',
    'Bob <bob@example.com>',
    'Charlie <charlie@example.com>',
  ]);

  // Le groupe doit apparaître dans la liste
  await expect(page.getByRole('listitem').filter({ hasText: 'Vacances' })).toBeVisible();
});

// ─── Scénario 2 : Ajouter une dépense ────────────────────────────────────────
test('ajouter une dépense dans un groupe', async ({ page }) => {
  const home = new HomePage(page);
  const group = new GroupPage(page);

  await home.createGroup('Coloc', [
    'Alice <alice@example.com>',
    'Bob <bob@example.com>',
  ]);
  await home.openGroup('Coloc');

  await group.addExpense('Courses', 50, 'Alice');

  // La dépense doit apparaître dans la table
  await expect(
    page.getByRole('table', { name: 'Liste des dépenses' })
      .getByRole('cell', { name: 'Courses' }),
  ).toBeVisible();
});

// ─── Scénario 3 : Soldes mis à jour après dépense ────────────────────────────
test('les soldes sont corrects après une dépense de 30€ (Alice paie pour 3)', async ({ page }) => {
  const home = new HomePage(page);
  const group = new GroupPage(page);

  await home.createGroup('Weekend', [
    'Alice <alice@example.com>',
    'Bob <bob@example.com>',
    'Carol <carol@example.com>',
  ]);
  await home.openGroup('Weekend');

  // Alice paie 30€ pour les 3 (tous cochés par défaut = equal split)
  await group.addExpense('Restaurant', 30, 'Alice');

  // Alice est créditrice de 20€ (30 - 10 = 20)
  await expect(group.balanceCell('Alice')).toContainText('20.00');

  // Bob est débiteur de 10€
  await expect(group.balanceCell('Bob')).toContainText('-10.00');

  // Carol est débitrice de 10€
  await expect(group.balanceCell('Carol')).toContainText('-10.00');
});

// ─── Scénario 4 : Marquer un règlement comme « réglé » ───────────────────────
test('marquer un règlement comme réglé le fait disparaître', async ({ page }) => {
  const home = new HomePage(page);
  const group = new GroupPage(page);

  await home.createGroup('Trip', [
    'Alice <alice@example.com>',
    'Bob <bob@example.com>',
  ]);
  await home.openGroup('Trip');

  await group.addExpense('Hotel', 100, 'Alice');

  // Attendre que la table des règlements soit visible avec au moins 1 ligne
  await expect(group.settlementsTable()).toBeVisible();
  const beforeCount = await group.getSettlementRowCount();
  expect(beforeCount).toBeGreaterThan(0);

  // Régler le premier settlement
  await group.settleFirst();

  // La ligne doit avoir disparu
  const afterCount = await group.getSettlementRowCount();
  expect(afterCount).toBe(beforeCount - 1);
});
