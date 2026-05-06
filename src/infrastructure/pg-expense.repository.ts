// src/infrastructure/pg-expense.repository.ts

import type { Pool } from 'pg';
import type { Expense, ExpenseSplit } from '../domain/types';
import type { ExpenseRepository } from '../ports/expense.repository';

function rowToExpense(row: Record<string, unknown>): Expense {
  const mode = row.split_mode as string;
  const data = row.split_data as Record<string, unknown>;

  let split: ExpenseSplit;
  if (mode === 'equal') {
    split = { mode: 'equal', beneficiaries: data.beneficiaries as string[] };
  } else if (mode === 'weighted') {
    split = { mode: 'weighted', weights: data.weights as Record<string, number> };
  } else {
    split = { mode: 'percentage', percentages: data.percentages as Record<string, number> };
  }

  return {
    id: row.id as string,
    groupId: row.group_id as string,
    description: row.description as string,
    amount: Number(row.amount),
    currency: row.currency as Expense['currency'],
    paidBy: row.paid_by as string,
    paidAt: new Date(row.paid_at as string),
    split,
    createdAt: new Date(row.created_at as string),
    ...(row.category ? { category: row.category as string } : {}),
  };
}

function splitToDb(split: ExpenseSplit): { mode: string; data: unknown } {
  if (split.mode === 'equal') {
    return { mode: 'equal', data: { beneficiaries: split.beneficiaries } };
  } else if (split.mode === 'weighted') {
    return { mode: 'weighted', data: { weights: split.weights } };
  } else {
    return { mode: 'percentage', data: { percentages: split.percentages } };
  }
}

export class PgExpenseRepository implements ExpenseRepository {
  constructor(private readonly pool: Pool) {}

  async save(expense: Expense): Promise<void> {
    const { mode, data } = splitToDb(expense.split);
    await this.pool.query(
      `INSERT INTO expenses
         (id, group_id, description, amount, currency, paid_by, paid_at, split_mode, split_data, category, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        expense.id,
        expense.groupId,
        expense.description,
        expense.amount,
        expense.currency,
        expense.paidBy,
        expense.paidAt,
        mode,
        JSON.stringify(data),
        expense.category ?? null,
        expense.createdAt,
      ],
    );
  }

  async findById(id: string): Promise<Expense | null> {
    const result = await this.pool.query(
      'SELECT * FROM expenses WHERE id = $1',
      [id],
    );
    if (result.rows.length === 0) return null;
    return rowToExpense(result.rows[0]);
  }

  async findByGroupId(groupId: string): Promise<Expense[]> {
    const result = await this.pool.query(
      'SELECT * FROM expenses WHERE group_id = $1 ORDER BY paid_at DESC',
      [groupId],
    );
    return result.rows.map(rowToExpense);
  }

  async findInDateRange(groupId: string, from: Date, to: Date): Promise<Expense[]> {
    const result = await this.pool.query(
      `SELECT * FROM expenses
       WHERE group_id = $1 AND paid_at >= $2 AND paid_at <= $3
       ORDER BY paid_at DESC`,
      [groupId, from, to],
    );
    return result.rows.map(rowToExpense);
  }
}
