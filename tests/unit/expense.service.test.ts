// tests/unit/expense.service.test.ts
// Exercice 3 — Doubles de test (taxonomie Meszaros)

import { describe, it, expect, vi } from 'vitest';
import { ExpenseService } from '../../src/domain/expense.service';
import type { ExpenseRepository } from '../../src/ports/expense.repository';
import type { EmailNotifier } from '../../src/ports/notifier';
import type { Clock } from '../../src/ports/clock';
import type { IdGenerator } from '../../src/ports/id-generator';
import type { Logger } from '../../src/ports/logger';
import type { Expense, CreateExpenseInput } from '../../src/domain/types';

// ─── DUMMY ──────────────────────────────────────────────────────────────────
// Un dummy est un objet passé en paramètre mais jamais utilisé.
// Le logger ne joue aucun rôle dans nos assertions : on s'en fiche de ses appels.
const dummyLogger: Logger = {
  info: () => {},
  error: () => {},
};

// ─── STUB ────────────────────────────────────────────────────────────────────
// Un stub retourne une valeur prédéfinie pour piloter le chemin d'exécution.
// On contrôle l'heure et l'identifiant pour rendre le test déterministe.
const FIXED_DATE = new Date('2024-06-01T12:00:00Z');
const FIXED_ID = 'expense-42';

const stubClock: Clock = {
  now: () => FIXED_DATE,
};

const stubIdGen: IdGenerator = {
  next: () => FIXED_ID,
};

// ─── FAKE ────────────────────────────────────────────────────────────────────
// Un fake est une implémentation fonctionnelle allégée (pas de vraie DB).
// Il stocke les expenses en mémoire et supporte les vraies méthodes de lecture.
class FakeExpenseRepository implements ExpenseRepository {
  private store = new Map<string, Expense>();

  async save(expense: Expense): Promise<void> {
    this.store.set(expense.id, expense);
  }

  async findById(id: string): Promise<Expense | null> {
    return this.store.get(id) ?? null;
  }

  async findByGroupId(groupId: string): Promise<Expense[]> {
    return [...this.store.values()].filter((e) => e.groupId === groupId);
  }

  async findInDateRange(groupId: string, from: Date, to: Date): Promise<Expense[]> {
    return [...this.store.values()].filter(
      (e) =>
        e.groupId === groupId &&
        e.paidAt >= from &&
        e.paidAt <= to,
    );
  }

  // Accès direct pour les assertions dans les tests
  getAll(): Expense[] {
    return [...this.store.values()];
  }
}

// ─── SPY ─────────────────────────────────────────────────────────────────────
// Un spy enregistre les appels sans changer le comportement réel.
// On l'utilise pour vérifier que le notifier a été appelé (ou non).
function makeSpyNotifier() {
  const calls: { groupId: string; message: string }[] = [];

  const spyNotifier: EmailNotifier = {
    async notifyGroupMembers(groupId: string, message: string): Promise<void> {
      calls.push({ groupId, message });
    },
  };

  return { spyNotifier, calls };
}

// ─── MOCK ────────────────────────────────────────────────────────────────────
// Un mock vérifie des attentes comportementales précises (appel exact).
// On utilise vi.fn() de Vitest pour créer un mock avec assertion intégrée.
function makeMockNotifier() {
  const mockNotifyGroupMembers = vi.fn<[string, string], Promise<void>>().mockResolvedValue(undefined);
  const mockNotifier: EmailNotifier = {
    notifyGroupMembers: mockNotifyGroupMembers,
  };
  return { mockNotifier, mockNotifyGroupMembers };
}

// ─── Données de test partagées ───────────────────────────────────────────────

const baseInput: CreateExpenseInput = {
  groupId: 'group-1',
  description: 'Restaurant',
  amount: 30,
  currency: 'EUR',
  paidBy: 'member-alice',
  paidAt: new Date('2024-06-01T11:00:00Z'),
  split: { mode: 'equal', beneficiaries: ['member-alice', 'member-bob', 'member-charlie'] },
};

const highAmountInput: CreateExpenseInput = {
  ...baseInput,
  description: 'Hôtel',
  amount: 150,
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('ExpenseService.create()', () => {
  it("retourne une expense avec les bonnes valeurs (id et createdAt injectés)", async () => {
    const repo = new FakeExpenseRepository(); // FAKE
    const { spyNotifier } = makeSpyNotifier(); // SPY (non testé ici)

    const service = new ExpenseService(repo, spyNotifier, stubClock, stubIdGen, dummyLogger);
    const result = await service.create(baseInput);

    expect(result).toEqual({
      ...baseInput,
      id: FIXED_ID,
      createdAt: FIXED_DATE,
    });
  });

  it("stocke l'expense dans le repository après save", async () => {
    const repo = new FakeExpenseRepository(); // FAKE
    const { spyNotifier } = makeSpyNotifier(); // SPY

    const service = new ExpenseService(repo, spyNotifier, stubClock, stubIdGen, dummyLogger);
    await service.create(baseInput);

    const stored = await repo.findById(FIXED_ID);
    expect(stored).not.toBeNull();
    expect(stored!.description).toBe('Restaurant');
    expect(stored!.amount).toBe(30);
  });

  it("appelle le notifier si amount >= 100 (vérifié avec SPY)", async () => {
    const repo = new FakeExpenseRepository(); // FAKE
    const { spyNotifier, calls } = makeSpyNotifier(); // SPY

    const service = new ExpenseService(repo, spyNotifier, stubClock, stubIdGen, dummyLogger);
    await service.create(highAmountInput);

    expect(calls).toHaveLength(1);
    expect(calls[0].groupId).toBe('group-1');
    expect(calls[0].message).toContain('Hôtel');
  });

  it("n'appelle PAS le notifier si amount < 100 (vérifié avec MOCK)", async () => {
    const repo = new FakeExpenseRepository(); // FAKE
    const { mockNotifier, mockNotifyGroupMembers } = makeMockNotifier(); // MOCK

    const service = new ExpenseService(repo, mockNotifier, stubClock, stubIdGen, dummyLogger);
    await service.create(baseInput); // 30€ < 100

    expect(mockNotifyGroupMembers).not.toHaveBeenCalled();
  });

  it("appelle le notifier exactement une fois avec les bons arguments pour amount >= 100 (MOCK)", async () => {
    const repo = new FakeExpenseRepository(); // FAKE
    const { mockNotifier, mockNotifyGroupMembers } = makeMockNotifier(); // MOCK

    const service = new ExpenseService(repo, mockNotifier, stubClock, stubIdGen, dummyLogger);
    await service.create(highAmountInput); // 150€ >= 100

    expect(mockNotifyGroupMembers).toHaveBeenCalledOnce();
    expect(mockNotifyGroupMembers).toHaveBeenCalledWith(
      'group-1',
      expect.stringContaining('Hôtel'),
    );
  });
});
