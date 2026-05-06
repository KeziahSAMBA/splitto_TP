// tests/contract/balances.provider.pact.test.ts
// Exercice 5 — Contract testing Pact, côté Provider
//
// Lance un vrai serveur Express + une vraie DB Postgres (Testcontainers)
// et vérifie le contrat généré par le consumer.

import { describe, it, beforeAll, afterAll } from 'vitest';
import { Verifier } from '@pact-foundation/pact';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg, { type Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { createApp } from '../../src/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let container: StartedPostgreSqlContainer;
let pool: Pool;
let server: http.Server;
let providerBaseUrl: string;

beforeAll(async () => {
  // 1. Démarrer Postgres via Testcontainers
  container = await new PostgreSqlContainer('postgres:16-alpine').start();

  pool = new pg.Pool({
    host: container.getHost(),
    port: container.getFirstMappedPort(),
    database: container.getDatabase(),
    user: container.getUsername(),
    password: container.getPassword(),
  });

  // 2. Exécuter les migrations
  const migrationSql = fs.readFileSync(
    path.resolve(__dirname, '../../migrations/001-initial.sql'),
    'utf-8',
  );
  await pool.query(migrationSql);

  // 3. Démarrer le serveur Express sur un port libre
  const app = createApp(pool);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  providerBaseUrl = `http://localhost:${address.port}`;
}, 120_000);

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
  await pool.end();
  await container.stop();
});

describe('Provider Pact — splitto-api', () => {
  it('vérifie le contrat consumer', async () => {
    await new Verifier({
      provider: 'splitto-api',
      providerBaseUrl,
      pactUrls: [path.resolve(__dirname, '../../pacts/splitto-frontend-splitto-api.json')],
      logLevel: 'error',

      stateHandlers: {
        // ─── State 1 : groupe avec 3 membres et 2 dépenses ───────────────────
        'group-1 a 3 membres et 2 dépenses': async () => {
          await pool.query('TRUNCATE groups CASCADE');

          await pool.query(
            "INSERT INTO groups (id, name, currency) VALUES ('group-1', 'Vacances', 'EUR')",
          );
          await pool.query(`
            INSERT INTO members (id, group_id, name, email) VALUES
              ('member-alice', 'group-1', 'Alice', 'alice@example.com'),
              ('member-bob',   'group-1', 'Bob',   'bob@example.com'),
              ('member-carol', 'group-1', 'Carol', 'carol@example.com')
          `);
          await pool.query(`
            INSERT INTO expenses
              (id, group_id, description, amount, currency, paid_by, paid_at, split_mode, split_data, created_at)
            VALUES
              ('exp-1', 'group-1', 'Restaurant', 60, 'EUR', 'member-alice',
               '2024-06-01T12:00:00Z', 'equal',
               '{"beneficiaries":["member-alice","member-bob","member-carol"]}',
               '2024-06-01T12:00:00Z'),
              ('exp-2', 'group-1', 'Courses', 30, 'EUR', 'member-bob',
               '2024-06-02T10:00:00Z', 'equal',
               '{"beneficiaries":["member-alice","member-bob","member-carol"]}',
               '2024-06-02T10:00:00Z')
          `);
        },

        // ─── State 2 : état vide (aucun groupe) ──────────────────────────────
        'aucun groupe inexistant': async () => {
          await pool.query('TRUNCATE groups CASCADE');
        },
      },
    }).verifyProvider();
  }, 120_000);
});
