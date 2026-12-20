const test = require('node:test');
const assert = require('node:assert/strict');

class FakePool {
  constructor(options) {
    this.options = options;
    this.queryCalls = [];
    this.eventHandlers = new Map();
    this.endCalls = 0;
    this.queryResult = { rows: [{ '?column?': 1 }] };
    this.queryError = undefined;
  }

  on(event, handler) {
    this.eventHandlers.set(event, handler);
  }

  query(text, values) {
    this.queryCalls.push({ text, values });

    if (this.queryError) {
      return Promise.reject(this.queryError);
    }

    return Promise.resolve(this.queryResult);
  }

  end() {
    this.endCalls += 1;
    return Promise.resolve();
  }
}

function createFakeDatabase(logger = { error() {} }) {
  const { createGridwatchDatabase } = require('../src/config/gridwatch-db');
  const database = createGridwatchDatabase({
    connectionString: 'postgresql://gridwatch_dev:placeholder@localhost:5432/gridwatchgh',
    PoolClass: FakePool,
    logger,
  });

  return { database, pool: database.pool };
}

test('creates a shared pool with bounded size and timeouts', () => {
  const { pool } = createFakeDatabase();

  assert.deepEqual(pool.options, {
    connectionString: 'postgresql://gridwatch_dev:placeholder@localhost:5432/gridwatchgh',
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  });
});

test('forwards reusable parameterized queries to the pool', async () => {
  const { database, pool } = createFakeDatabase();

  await database.gridwatchQuery(
    'SELECT $1::integer AS value',
    [1],
  );

  assert.deepEqual(pool.queryCalls, [
    {
      text: 'SELECT $1::integer AS value',
      values: [1],
    },
  ]);
});

test('checks database connectivity with SELECT 1', async () => {
  const { database, pool } = createFakeDatabase();

  assert.equal(await database.checkGridwatchDatabase(), true);
  assert.deepEqual(pool.queryCalls, [{ text: 'SELECT 1', values: [] }]);
});

test('propagates connectivity failures for the health route to handle', async () => {
  const { database, pool } = createFakeDatabase();
  pool.queryError = new Error('private database diagnostic');

  await assert.rejects(database.checkGridwatchDatabase(), /private database diagnostic/);
});

test('handles unexpected pool errors without logging diagnostics', () => {
  const messages = [];
  const { pool } = createFakeDatabase({
    error(message) {
      messages.push(message);
    },
  });

  pool.eventHandlers.get('error')(new Error('postgres://user:password@host/db'));

  assert.deepEqual(messages, ['Unexpected PostgreSQL pool error.']);
});

test('closes the shared pool gracefully', async () => {
  const { database, pool } = createFakeDatabase();

  await database.closeGridwatchDatabase();

  assert.equal(pool.endCalls, 1);
});
