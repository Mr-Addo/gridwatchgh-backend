const dotenv = require('dotenv');

dotenv.config();

const DEFAULT_PORT = 3000;
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];
const ALLOWED_NODE_ENVS = new Set(['development', 'test', 'production']);
const MIN_JWT_SECRET_LENGTH = 32;
const JWT_PLACEHOLDER_VALUES = new Set([
  'change-me',
  'change-me-in-production',
  'your-jwt-secret',
  'your-secret',
  'secret',
  'placeholder',
  'replace-me',
]);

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

function parseTrustProxyHops(value) {
  if (value === undefined || value.trim() === '') {
    return 0;
  }

  const trimmedValue = value.trim();

  if (!/^\d+$/.test(trimmedValue)) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
  }

  const hops = Number(trimmedValue);

  if (!Number.isSafeInteger(hops) || hops < 0) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
  }

  return hops;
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

function parseJwtSecret(value, nodeEnv) {
  if (value === undefined || value.trim() === '') {
    if (nodeEnv === 'test') {
      throw new Error('JWT_SECRET must be explicitly configured in the isolated test environment.');
    }

    throw new Error('JWT_SECRET must be configured outside the isolated test environment.');
  }

  const jwtSecret = value.trim();
  const normalizedSecret = jwtSecret.toLowerCase();

  const containsPlaceholderText = JWT_PLACEHOLDER_VALUES.has(normalizedSecret)
    || normalizedSecret.includes('replace-this')
    || normalizedSecret.includes('change-me')
    || normalizedSecret.includes('your-jwt')
    || normalizedSecret.includes('your-secret')
    || normalizedSecret.includes('placeholder');

  const hasEnoughCharacterVariety = new Set(jwtSecret).size >= 8;

  if (jwtSecret.length < MIN_JWT_SECRET_LENGTH || !hasEnoughCharacterVariety || containsPlaceholderText) {
    throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters, contain varied characters, and must not be a placeholder.`);
  }

  return jwtSecret;
}

function parseJwtExpiresIn(value) {
  if (value === undefined || value.trim() === '') {
    throw new Error('JWT_EXPIRES_IN must be configured.');
  }

  const expiresIn = value.trim();

  if (!/^\d+(?:ms|s|m|h|d|w|y)$/.test(expiresIn) || Number.parseInt(expiresIn, 10) < 1) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 15m, 1h, or 7d.');
  }

  return expiresIn;
}

function loadGridwatchEnv() {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  parseDatabaseUrl(process.env.DATABASE_URL, nodeEnv);
  const jwtSecret = parseJwtSecret(process.env.JWT_SECRET, nodeEnv);
  const jwtExpiresIn = parseJwtExpiresIn(process.env.JWT_EXPIRES_IN);

  const config = {
    nodeEnv,
    port: parsePort(process.env.PORT),
    trustProxyHops: parseTrustProxyHops(process.env.TRUST_PROXY_HOPS),
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS, nodeEnv),
    jwtExpiresIn,
  };

  // Keep the signing key available to the application without including it in
  // JSON configuration dumps or other enumerable configuration output.
  Object.defineProperty(config, 'jwtSecret', {
    value: jwtSecret,
    enumerable: false,
    writable: false,
  });

  return Object.freeze(config);
}

const gridwatchConfig = loadGridwatchEnv();

module.exports = {
  DEFAULT_CORS_ORIGINS,
  MIN_JWT_SECRET_LENGTH,
  gridwatchConfig,
  loadGridwatchEnv,
  parseJwtExpiresIn,
  parseJwtSecret,
  parseDatabaseUrl,
  parseTrustProxyHops,
};
