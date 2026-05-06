// tests/integration/pg-expense.repository.test.ts
// Exercice 4 — Tests d'intégration avec Testcontainers + Postgres

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg, { type Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PgExpenseRepository } from '../../src/infrastructure/pg-expense.repository';
import type { Expense } from '../../src/domain/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Setup Testcontainers ─────────────────────────────────────────────────────

let container: StartedPostgreSqlContainer;
let pool: Pool;
let repo: PgExpenseRepository;

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine').start();

  pool = new pg.Pool({
    host: container.getHost(),
    port: container.getFirstMappedPort(),
    database: container.getDatabase(),
    user: container.getUsername(),
    password: container.getPassword(),
  });

  // Exécuter les migrations
  const migrationSql = fs.readFileSync(
    path.resolve(__dirname, '../../migrations/001-initial.sql'),
    'utf-8',
  );
  await pool.query(migrationSql);

  // Insérer un groupe et des membres de référence (persistants sur toute la suite)
  await pool.query(`
    INSERT INTO groups (id, name, currency) VALUES
      ('group-1', 'Vacances', 'EUR'),
      ('group-2', 'Coloc', 'EUR')
  `);
  await pool.query(`
    INSERT INTO members (id, group_id, name, email) VALUES
      ('alice', 'group-1', 'Alice', 'alice@example.com'),
      ('bob',   'group-1', 'Bob',   'bob@example.com'),
      ('carol', 'group-2', 'Carol', 'carol@example.com')
  `);

  repo = new PgExpenseRepository(pool);
}, 60_000);

afterAll(async () => {
  await pool.end();
  await container.stop();
});

beforeEach(async () => {
  await pool.query('TRUNCATE expenses CASCADE');
});

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    groupId: 'group-1',
    description: 'Restaurant',
    amount: 60,
    currency: 'EUR',
    paidBy: 'alice',
    paidAt: new Date('2024-06-15T19:00:00Z'),
    split: { mode: 'equal', beneficiaries: ['alice', 'bob'] },
    createdAt: new Date('2024-06-15T20:00:00Z'),
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('PgExpenseRepository', () => {
  // 1. save() puis findById()
  it('save() puis findById() retourne une expense identique', async () => {
    const expense = makeExpense();
    await repo.save(expense);

    const found = await repo.findById('exp-1');

    expect(found).not.toBeNull();
    expect(found!.id).toBe(expense.id);
    expect(found!.groupId).toBe(expense.groupId);
    expect(found!.description).toBe(expense.description);
    expect(found!.amount).toBe(expense.amount);
    expect(found!.currency).toBe(expense.currency);
    expect(found!.paidBy).toBe(expense.paidBy);
    expect(found!.paidAt.toISOString()).toBe(expense.paidAt.toISOString());
    expect(found!.split).toEqual(expense.split);
  });

  it('findById() retourne null si inconnu', async () => {
    const found = await repo.findById('inexistant');
    expect(found).toBeNull();
  });

  // 2. findByGroupId()
  it('findByGroupId() retourne uniquement les expenses du groupe demandé', async () => {
    const e1 = makeExpense({ id: 'exp-1', groupId: 'group-1' });
    const e2 = makeExpense({ id: 'exp-2', groupId: 'group-1', description: 'Courses', paidAt: new Date('2024-06-16T10:00:00Z') });
    const e3 = makeExpense({ id: 'exp-3', groupId: 'group-2', paidBy: 'carol', split: { mode: 'equal', beneficiaries: ['carol'] } });

    await repo.save(e1);
    await repo.save(e2);
    await repo.save(e3);

    const results = await repo.findByGroupId('group-1');

    expect(results).toHaveLength(2);
    expect(results.map((e) => e.id)).toContain('exp-1');
    expect(results.map((e) => e.id)).toContain('exp-2');
    expect(results.map((e) => e.groupId).every((g) => g === 'group-1')).toBe(true);
  });

  // 3. findInDateRange()
  it('findInDateRange() filtre correctement avec bornes inclusives', async () => {
    const e1 = makeExpense({ id: 'exp-1', paidAt: new Date('2024-06-01T00:00:00Z') });
    const e2 = makeExpense({ id: 'exp-2', paidAt: new Date('2024-06-15T12:00:00Z'), description: 'Milieu' });
    const e3 = makeExpense({ id: 'exp-3', paidAt: new Date('2024-06-30T23:59:59Z'), description: 'Fin' });
    const eOut = makeExpense({ id: 'exp-4', paidAt: new Date('2024-07-01T00:00:00Z'), description: 'Hors plage' });

    await repo.save(e1);
    await repo.save(e2);
    await repo.save(e3);
    await repo.save(eOut);

    const results = await repo.findInDateRange(
      'group-1',
      new Date('2024-06-01T00:00:00Z'),
      new Date('2024-06-30T23:59:59Z'),
    );

    expect(results).toHaveLength(3);
    expect(results.map((e) => e.id)).not.toContain('exp-4');
  });

  // 4. Contrainte UNIQUE rejette un doublon
  it('save() rejette un doublon (même group_id, paid_at, amount, paid_by)', async () => {
    const expense = makeExpense();
    await repo.save(expense);

    const duplicate = makeExpense({ id: 'exp-2', description: 'Copie' }); // même group/paid_at/amount/paid_by

    await expect(repo.save(duplicate)).rejects.toThrow();
  });

  // 5. Transaction qui échoue rollback proprement
  it('une transaction qui échoue rollback : aucune ligne sauvegardée', async () => {
    const e1 = makeExpense({ id: 'tx-1', paidAt: new Date('2024-06-10T10:00:00Z') });
    const e2Duplicate = makeExpense({ id: 'tx-2', paidAt: new Date('2024-06-10T10:00:00Z') }); // même paid_at → doublon avec e1

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO expenses (id, group_id, description, amount, currency, paid_by, paid_at, split_mode, split_data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [e1.id, e1.groupId, e1.description, e1.amount, e1.currency, e1.paidBy, e1.paidAt, 'equal', JSON.stringify({ beneficiaries: ['alice', 'bob'] }), e1.createdAt],
      );
      // Ce deuxième INSERT viole la contrainte UNIQUE → erreur
      await client.query(
        `INSERT INTO expenses (id, group_id, description, amount, currency, paid_by, paid_at, split_mode, split_data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [e2Duplicate.id, e2Duplicate.groupId, e2Duplicate.description, e2Duplicate.amount, e2Duplicate.currency, e2Duplicate.paidBy, e2Duplicate.paidAt, 'equal', JSON.stringify({ beneficiaries: ['alice', 'bob'] }), e2Duplicate.createdAt],
      );
      await client.query('COMMIT');
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }

    // Aucune ligne ne doit avoir été persistée
    const all = await repo.findByGroupId('group-1');
    expect(all).toHaveLength(0);
  });
});
