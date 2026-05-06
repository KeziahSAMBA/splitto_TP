// tests/e2e/pages/HomePage.ts
// Page Object — page d'accueil (liste des groupes)

import type { Page } from '@playwright/test';

export class HomePage {
  constructor(private readonly page: Page) {}

  async goto() {
    await this.page.goto('/');
  }

  async reset() {
    await this.page.request.post('/_test/reset');
  }

  /** Ouvre le dialog de création de groupe */
  async openNewGroupDialog() {
    await this.page.getByRole('button', { name: 'Nouveau groupe' }).click();
  }

  /**
   * Remplit et soumet le formulaire de création de groupe.
   * @param name Nom du groupe
   * @param members Liste de membres au format ["Nom <email>"]
   * @param currency Devise (défaut EUR)
   */
  async createGroup(name: string, members: string[], currency = 'EUR') {
    await this.openNewGroupDialog();

    await this.page.getByLabel('Nom du groupe').fill(name);
    await this.page.getByLabel('Devise').selectOption(currency);
    await this.page.getByLabel(/Membres/).fill(members.join('\n'));
    await this.page.getByRole('dialog', { name: 'Créer un groupe' })
      .getByRole('button', { name: 'Créer' })
      .click();
  }

  /** Retourne les noms des groupes affichés dans la liste */
  async getGroupNames(): Promise<string[]> {
    const items = this.page.getByRole('listitem');
    const count = await items.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      names.push((await items.nth(i).innerText()).split('—')[0].trim());
    }
    return names;
  }

  /** Clique sur un groupe par son nom */
  async openGroup(name: string) {
    await this.page.getByRole('listitem').filter({ hasText: name }).click();
  }
}
