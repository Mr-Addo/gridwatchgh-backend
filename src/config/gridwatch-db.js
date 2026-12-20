const { Pool } = require('pg');

const DEFAULT_POOL_MAX = 10;
const DEFAULT_CONNECTION_TIMEOUT_MILLIS = 5_000;
const DEFAULT_IDLE_TIMEOUT_MILLIS = 30_000;

function createGridwatchDatabase({
  connectionString = process.env.DATABASE_URL,
  PoolClass = Pool,
  logger = console,
} = {}) {
  const pool = new PoolClass({
    connectionString,
    max: DEFAULT_POOL_MAX,
    connectionTimeoutMillis: DEFAULT_CONNECTION_TIMEOUT_MILLIS,
    idleTimeoutMillis: DEFAULT_IDLE_TIMEOUT_MILLIS,
  });

  pool.on('error', () => {
    if (logger && typeof logger.error === 'function') {
      logger.error('Unexpected PostgreSQL pool error.');
    }
  });

  function gridwatchQuery(text, values = []) {
    return pool.query(text, values);
  }

  async function checkGridwatchDatabase() {
    await gridwatchQuery('SELECT 1');
    return true;
  }

  function closeGridwatchDatabase() {
    return pool.end();
  }

  return {
    pool,
    gridwatchQuery,
    checkGridwatchDatabase,
    closeGridwatchDatabase,
  };
}

const gridwatchDatabase = createGridwatchDatabase();

module.exports = {
  DEFAULT_CONNECTION_TIMEOUT_MILLIS,
  DEFAULT_IDLE_TIMEOUT_MILLIS,
  DEFAULT_POOL_MAX,
  gridwatchPool: gridwatchDatabase.pool,
  gridwatchQuery: gridwatchDatabase.gridwatchQuery,
  checkGridwatchDatabase: gridwatchDatabase.checkGridwatchDatabase,
  closeGridwatchDatabase: gridwatchDatabase.closeGridwatchDatabase,
  createGridwatchDatabase,
};
