const test = require('node:test');
const assert = require('node:assert/strict');

const {
  SEED_LOCK_KEY,
  seedGridwatchTips,
} = require('../scripts/gridwatch-seed');

function createFakeSeedClient({ failOnInsert = false } = {}) {
  const queries = [];
  const existing = new Set();
  let released = false;

  return {
    queries,
    get released() {
      return released;
    },
    async query(text, values = []) {
      const sql = String(text).trim();
      queries.push({ sql, values });

      if (failOnInsert && sql.startsWith('INSERT INTO safety_tips')) {
        throw new Error('simulated seed failure');
      }

      if (sql.startsWith('INSERT INTO safety_tips')) {
        const key = `${values[0]}|${values[2]}`;

        if (existing.has(key)) {
          return { rowCount: 0 };
        }

        existing.add(key);
        return { rowCount: 1 };
      }

      return { rowCount: 0 };
    },
    release() {
      released = true;
    },
  };
}

function createFakePool(client) {
  return {
    async connect() {
      return client;
    },
  };
}

test('seeding is repeatable, parameterized, locked, and cleans up the client', async () => {
  const client = createFakeSeedClient();
  const pool = createFakePool(client);
  const guides = [
    {
      title: 'Test safety guide',
      content: 'Test safety content.',
      category: 'SAFETY',
    },
  ];
  const publishedAt = new Date('2026-12-20T12:00:00.000Z');

  const firstRun = await seedGridwatchTips({
    pool,
    guides,
    now: publishedAt,
    logger: null,
  });
  const secondRun = await seedGridwatchTips({
    pool,
    guides,
    now: publishedAt,
    logger: null,
  });

  assert.deepEqual(firstRun, { inserted: 1, skipped: 0 });
  assert.deepEqual(secondRun, { inserted: 0, skipped: 1 });

  const lockQueries = client.queries.filter(({ sql }) => sql.includes('pg_advisory_xact_lock'));
  assert.equal(lockQueries.length, 2);
  assert.deepEqual(lockQueries[0].values, [SEED_LOCK_KEY]);

  const insertQuery = client.queries.find(({ sql }) => sql.startsWith('INSERT INTO safety_tips'));
  assert.deepEqual(insertQuery.values, [
    'Test safety guide',
    'Test safety content.',
    'SAFETY',
    false,
    true,
    publishedAt,
  ]);
  assert.ok(client.queries.findIndex(({ sql }) => sql.includes('pg_advisory_xact_lock'))
    < client.queries.findIndex(({ sql }) => sql.startsWith('INSERT INTO safety_tips')));
  assert.equal(client.released, true);
});

test('rolls back a failed seed and releases the client', async () => {
  const client = createFakeSeedClient({ failOnInsert: true });

  await assert.rejects(
    seedGridwatchTips({
      pool: createFakePool(client),
      guides: [{
        title: 'Failing guide',
        content: 'Failing content.',
        category: 'SAFETY',
      }],
      logger: null,
    }),
    /simulated seed failure/,
  );

  assert.equal(
    client.queries.some(({ sql }) => sql === 'ROLLBACK'),
    true,
  );
  assert.equal(
    client.queries.some(({ sql }) => sql === 'COMMIT'),
    false,
  );
  assert.equal(client.released, true);
});
