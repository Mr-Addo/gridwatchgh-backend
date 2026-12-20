const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MIGRATIONS_DIRECTORY = path.join(__dirname, '..', 'db', 'migrations');
const MIGRATION_LOCK_KEY = 'gridwatchgh-schema-migrations';

function getMigrationFiles(migrationsDirectory = DEFAULT_MIGRATIONS_DIRECTORY) {
  const files = fs.readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^\d+[-_].+\.sql$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => {
      const leftNumber = Number(left.match(/^\d+/)[0]);
      const rightNumber = Number(right.match(/^\d+/)[0]);

      return leftNumber - rightNumber || left.localeCompare(right);
    });

  const migrationNumbers = new Set();

  for (const file of files) {
    const number = Number(file.match(/^\d+/)[0]);

    if (migrationNumbers.has(number)) {
      throw new Error(`Duplicate migration number found for ${number}.`);
    }

    migrationNumbers.add(number);
  }

  return files.map((filename) => ({
    filename,
    filePath: path.join(migrationsDirectory, filename),
  }));
}

async function runTransaction(client, work) {
  await client.query('BEGIN');

  try {
    const result = await work();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function runGridwatchMigrations({
  pool,
  migrationsDirectory = DEFAULT_MIGRATIONS_DIRECTORY,
  logger = console,
} = {}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A PostgreSQL pool with connect() is required.');
  }

  const migrations = getMigrationFiles(migrationsDirectory);
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query(
      'SELECT pg_advisory_lock(hashtext($1))',
      [MIGRATION_LOCK_KEY],
    );
    lockAcquired = true;

    await runTransaction(client, async () => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          filename TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);
    });

    const appliedResult = await client.query(
      'SELECT filename FROM schema_migrations',
    );
    const appliedFilenames = new Set(
      appliedResult.rows.map((row) => row.filename),
    );
    const applied = [];
    const skipped = [];

    for (const migration of migrations) {
      if (appliedFilenames.has(migration.filename)) {
        skipped.push(migration.filename);
        continue;
      }

      const sql = fs.readFileSync(migration.filePath, 'utf8');

      await runTransaction(client, async () => {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1)',
          [migration.filename],
        );
      });

      applied.push(migration.filename);
      if (logger && typeof logger.log === 'function') {
        logger.log(`Applied migration ${migration.filename}.`);
      }
    }

    return { applied, skipped };
  } finally {
    if (lockAcquired) {
      await client.query(
        'SELECT pg_advisory_unlock(hashtext($1))',
        [MIGRATION_LOCK_KEY],
      ).catch(() => {});
    }

    client.release();
  }
}

async function main() {
  // Loading the existing environment module loads .env and validates
  // DATABASE_URL without exposing its value.
  require('../src/config/gridwatch-env');
  const { gridwatchPool, closeGridwatchDatabase } = require('../src/config/gridwatch-db');

  try {
    const result = await runGridwatchMigrations({ pool: gridwatchPool });
    console.log(
      `Migrations complete: ${result.applied.length} applied, ${result.skipped.length} already applied.`,
    );
  } catch {
    console.error('Database migration failed. The failed migration was rolled back; prior successful migrations remain applied.');
    process.exitCode = 1;
  } finally {
    await closeGridwatchDatabase();
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  DEFAULT_MIGRATIONS_DIRECTORY,
  MIGRATION_LOCK_KEY,
  getMigrationFiles,
  runGridwatchMigrations,
};
