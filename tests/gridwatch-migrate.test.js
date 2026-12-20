const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runGridwatchMigrations } = require('../scripts/gridwatch-migrate');

function createMigrationDirectory(files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gridwatch-migrations-'));

  for (const [filename, sql] of Object.entries(files)) {
    fs.writeFileSync(path.join(directory, filename), sql);
  }

  return directory;
}

function createFakeClient({ applied = [], failWhen } = {}) {
  const queries = [];
  let released = false;

  return {
    queries,
    get released() {
      return released;
    },
    async query(text, values = []) {
      const sql = String(text).trim();
      queries.push({ sql, values });

      if (failWhen && sql.includes(failWhen)) {
        throw new Error('simulated migration failure');
      }

      if (sql === 'SELECT filename FROM schema_migrations') {
        return { rows: applied.map((filename) => ({ filename })) };
      }

      return { rows: [] };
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

async function withMigrationDirectory(files, callback) {
  const directory = createMigrationDirectory(files);

  try {
    return await callback(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('applies migration files in numerical order and releases the client', async () => {
  await withMigrationDirectory({
    '002-second.sql': 'CREATE TABLE second_marker (id INTEGER);',
    '001-first.sql': 'CREATE TABLE first_marker (id INTEGER);',
    'notes.sql': 'This file is not a migration.',
  }, async (directory) => {
    const client = createFakeClient();
    const result = await runGridwatchMigrations({
      pool: createFakePool(client),
      migrationsDirectory: directory,
      logger: null,
    });

    assert.deepEqual(result, {
      applied: ['001-first.sql', '002-second.sql'],
      skipped: [],
    });

    const migrationQueries = client.queries
      .map(({ sql }) => sql)
      .filter((sql) => sql.includes('CREATE TABLE first_marker') || sql.includes('CREATE TABLE second_marker'));

    assert.deepEqual(migrationQueries, [
      'CREATE TABLE first_marker (id INTEGER);',
      'CREATE TABLE second_marker (id INTEGER);',
    ]);
    assert.equal(client.released, true);
  });
});

test('skips filenames already recorded in schema_migrations', async () => {
  await withMigrationDirectory({
    '001-first.sql': 'CREATE TABLE first_marker (id INTEGER);',
    '002-second.sql': 'CREATE TABLE second_marker (id INTEGER);',
  }, async (directory) => {
    const client = createFakeClient({ applied: ['001-first.sql'] });
    const result = await runGridwatchMigrations({
      pool: createFakePool(client),
      migrationsDirectory: directory,
      logger: null,
    });

    assert.deepEqual(result, {
      applied: ['002-second.sql'],
      skipped: ['001-first.sql'],
    });
    assert.equal(
      client.queries.some(({ sql }) => sql.includes('CREATE TABLE first_marker')),
      false,
    );
    assert.equal(client.released, true);
  });
});

test('rolls back a failed migration and releases the client', async () => {
  await withMigrationDirectory({
    '001-failing.sql': 'CREATE TABLE failing_marker (id INTEGER);',
  }, async (directory) => {
    const client = createFakeClient({ failWhen: 'CREATE TABLE failing_marker' });

    await assert.rejects(
      runGridwatchMigrations({
        pool: createFakePool(client),
        migrationsDirectory: directory,
        logger: null,
      }),
      /simulated migration failure/,
    );

    assert.equal(
      client.queries.some(({ sql }) => sql === 'ROLLBACK'),
      true,
    );
    assert.equal(
      client.queries.some(({ sql }) => sql === 'INSERT INTO schema_migrations (filename) VALUES ($1)'),
      false,
    );
    assert.equal(client.released, true);
  });
});
