// tests/contract/balances.consumer.pact.test.ts
// Exercice 5 — Contract testing Pact, côté Consumer
//
// Consumer : splitto-frontend
// Provider : splitto-api
// Interaction testée : GET /api/groups/:id/balances

import { describe, it, beforeAll, afterAll } from 'vitest';
import { PactV3, MatchersV3, SpecificationVersion } from '@pact-foundation/pact';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { like, eachLike, number, string } = MatchersV3;

// Client HTTP minimal simulant le frontend
async function fetchBalances(baseUrl: string, groupId: string) {
  const res = await fetch(`${baseUrl}/api/groups/${groupId}/balances`);
  return { status: res.status, body: res.ok ? await res.json() : null };
}

const provider = new PactV3({
  consumer: 'splitto-frontend',
  provider: 'splitto-api',
  dir: path.resolve(__dirname, '../../pacts'),
  spec: SpecificationVersion.SPECIFICATION_VERSION_V3,
  logLevel: 'error',
});

describe('Consumer Pact — GET /api/groups/:id/balances', () => {
  // ─── Interaction 1 : groupe existant avec des dépenses ──────────────────────
  it('retourne 200 avec balances et settlements quand le groupe a des dépenses', async () => {
    await provider
      .addInteraction({
        states: [{ description: 'group-1 a 3 membres et 2 dépenses' }],
        uponReceiving: 'une requête GET sur les balances du groupe group-1',
        withRequest: {
          method: 'GET',
          path: '/api/groups/group-1/balances',
        },
        willRespondWith: {
          status: 200,
          body: {
            groupId: string('group-1'),
            balances: like({
              'member-alice': number(20),
            }),
            settlements: eachLike({
              from: string('member-bob'),
              to: string('member-alice'),
              amount: number(10),
            }),
          },
        },
      })
      .executeTest(async (mockServer) => {
        const result = await fetchBalances(mockServer.url, 'group-1');

        if (result.status !== 200) throw new Error(`Expected 200, got ${result.status}`);
        if (!result.body.groupId) throw new Error('Missing groupId in body');
        if (typeof result.body.balances !== 'object') throw new Error('Missing balances');
        if (!Array.isArray(result.body.settlements)) throw new Error('Missing settlements');
      });
  });

  // ─── Interaction 2 : groupe inexistant → 404 ────────────────────────────────
  it("retourne 404 quand le groupe n'existe pas", async () => {
    await provider
      .addInteraction({
        states: [{ description: 'aucun groupe inexistant' }],
        uponReceiving: "une requête GET sur les balances d'un groupe inexistant",
        withRequest: {
          method: 'GET',
          path: '/api/groups/inexistant/balances',
        },
        willRespondWith: {
          status: 404,
        },
      })
      .executeTest(async (mockServer) => {
        const result = await fetchBalances(mockServer.url, 'inexistant');
        if (result.status !== 404) throw new Error(`Expected 404, got ${result.status}`);
      });
  });
});
