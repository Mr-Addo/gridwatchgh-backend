const dotenv = require('dotenv');

dotenv.config();

const DEFAULT_PORT = 3000;
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];
const ALLOWED_NODE_ENVS = new Set(['development', 'test', 'production']);

function parsePort(value) {
  if (value === undefined || value === '') {
    return DEFAULT_PORT;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return port;
}

function parseNodeEnv(value) {
  if (value === undefined) {
    return 'development';
  }

  const nodeEnv = value.trim().toLowerCase();

  if (!ALLOWED_NODE_ENVS.has(nodeEnv)) {
    throw new Error('NODE_ENV must be one of development, test, or production.');
  }

  return nodeEnv;
}

function normalizeCorsOrigin(origin) {
  if (origin === '*') {
    throw new Error('CORS_ORIGINS must not contain wildcard origins.');
  }

  let parsedOrigin;

  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new Error('CORS_ORIGINS must contain valid absolute origins.');
  }

  if (!['http:', 'https:'].includes(parsedOrigin.protocol) ||
      parsedOrigin.pathname !== '/' ||
      parsedOrigin.search ||
      parsedOrigin.hash ||
      parsedOrigin.username ||
      parsedOrigin.password) {
    throw new Error('CORS_ORIGINS must contain HTTP(S) origins without paths, queries, fragments, or credentials.');
  }

  return parsedOrigin.origin;
}

function parseCorsOrigins(value, nodeEnv) {
  if (value === undefined) {
    if (nodeEnv === 'production') {
      throw new Error('CORS_ORIGINS must be explicitly configured in production.');
    }

    return DEFAULT_CORS_ORIGINS;
  }

  const trimmedValue = value.trim();

  if (trimmedValue === '') {
    if (nodeEnv === 'production') {
      throw new Error('CORS_ORIGINS must be explicitly configured in production.');
    }

    return DEFAULT_CORS_ORIGINS;
  }

  const origins = trimmedValue
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must contain at least one origin.');
  }

  return [...new Set(origins.map(normalizeCorsOrigin))];
}

function parseDatabaseUrl(value, nodeEnv) {
  if (value === undefined || value.trim() === '') {
    if (nodeEnv === 'test') {
      return undefined;
    }

    throw new Error('DATABASE_URL must be configured outside the test environment.');
  }

  const databaseUrl = value.trim();
  let parsedUrl;

  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol) ||
      !parsedUrl.hostname ||
      !parsedUrl.pathname ||
      parsedUrl.pathname === '/') {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  return databaseUrl;
}

function loadGridwatchEnv() {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  parseDatabaseUrl(process.env.DATABASE_URL, nodeEnv);

  return Object.freeze({
    nodeEnv,
    port: parsePort(process.env.PORT),
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS, nodeEnv),
  });
}

const gridwatchConfig = loadGridwatchEnv();

module.exports = {
  DEFAULT_CORS_ORIGINS,
  gridwatchConfig,
  loadGridwatchEnv,
  parseDatabaseUrl,
};
