// tests/e2e/pages/GroupPage.ts
// Page Object — page de détail d'un groupe (dépenses, soldes, règlements)

import type { Page } from '@playwright/test';

export class GroupPage {
  constructor(private readonly page: Page) {}

  /** Ouvre le dialog d'ajout de dépense */
  async openNewExpenseDialog() {
    await this.page.getByRole('button', { name: 'Ajouter une dépense' }).click();
  }

  /**
   * Remplit et soumet le formulaire de dépense.
   * @param description
   * @param amount
   * @param paidByName Nom du membre payeur (texte de l'option select)
   */
  async addExpense(description: string, amount: number, paidByName: string) {
    await this.openNewExpenseDialog();

    const dialog = this.page.getByRole('dialog', { name: 'Ajouter une dépense' });
    await dialog.getByLabel('Description').fill(description);
    await dialog.getByLabel('Montant').fill(String(amount));
    await dialog.getByLabel('Payé par').selectOption({ label: paidByName });
    await dialog.getByRole('button', { name: 'Ajouter' }).click();
  }

  /** Textes des descriptions dans la table des dépenses */
  async getExpenseDescriptions(): Promise<string[]> {
    const table = this.page.getByRole('table', { name: 'Liste des dépenses' });
    const cells = table.getByRole('row').filter({ hasNotText: 'Description' }).getByRole('cell').nth(0);
    // collect all
    const rows = table.getByRole('row');
    const count = await rows.count();
    const descriptions: string[] = [];
    for (let i = 1; i < count; i++) { // skip header
      const cell = rows.nth(i).getByRole('cell').nth(0);
      descriptions.push(await cell.innerText());
    }
    return descriptions;
  }

  /** Locator sur la cellule de solde d'un membre (pour auto-wait Playwright) */
  balanceCell(memberName: string) {
    const table = this.page.getByRole('table', { name: 'Soldes des membres' });
    return table.getByRole('row').filter({ hasText: memberName }).getByRole('cell').nth(1);
  }

  /** Locator sur la table des règlements */
  settlementsTable() {
    return this.page.getByRole('table', { name: 'Règlements' });
  }

  /** Clique sur "Régler" pour le premier règlement visible */
  async settleFirst() {
    await this.settlementsTable()
      .getByRole('button', { name: 'Régler' })
      .first()
      .click();
  }

  /** Nombre de lignes dans la table des règlements (sans header) */
  async getSettlementRowCount(): Promise<number> {
    const rows = this.settlementsTable().getByRole('row');
    const count = await rows.count();
    return Math.max(0, count - 1); // sans le header
  }
}
