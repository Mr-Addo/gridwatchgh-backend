const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const envModulePath = path.resolve(__dirname, '../src/config/gridwatch-env.js');

function loadConfigInIsolatedProcess(overrides = {}) {
  const environment = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: '3000',
    CORS_ORIGINS: 'http://localhost:5500',
    ...overrides,
  };

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete environment[key];
    }
  }

  return spawnSync(
    process.execPath,
    [
      '-e',
      `const { gridwatchConfig } = require(${JSON.stringify(envModulePath)}); console.log(JSON.stringify(gridwatchConfig));`,
    ],
    {
      cwd: os.tmpdir(),
      env: environment,
      encoding: 'utf8',
    },
  );
}

test('invalid PORT configuration fails during environment loading', () => {
  const result = loadConfigInIsolatedProcess({ PORT: 'not-a-port' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PORT must be an integer between 1 and 65535/);
});

test('invalid NODE_ENV configuration fails during environment loading', () => {
  const result = loadConfigInIsolatedProcess({ NODE_ENV: 'staging' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /NODE_ENV must be one of development, test, or production/);
});

test('missing production CORS_ORIGINS fails during environment loading', () => {
  const result = loadConfigInIsolatedProcess({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://gridwatch_dev:fictional-password@localhost:5432/gridwatchgh',
    CORS_ORIGINS: undefined,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /CORS_ORIGINS must be explicitly configured in production/);
});

test('CORS origins are normalized for case, trailing slashes, and default ports', () => {
  const result = loadConfigInIsolatedProcess({
    CORS_ORIGINS: ' HTTPS://EXAMPLE.GH:443/, http://LOCALHOST:80/ ',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).corsOrigins, [
    'https://example.gh',
    'http://localhost',
  ]);
});

test('CORS origins reject wildcards, credentials, paths, queries, fragments, and non-HTTP protocols', () => {
  const invalidOrigins = [
    '*',
    'https://user:password@example.com',
    'https://example.com/app',
    'https://example.com?query=value',
    'https://example.com#fragment',
    'ftp://example.com',
  ];

  for (const origin of invalidOrigins) {
    const result = loadConfigInIsolatedProcess({ CORS_ORIGINS: origin });

    assert.notEqual(result.status, 0, `Expected ${origin} to be rejected.`);
  }
});

test('NODE_ENV is trimmed and normalized to lowercase', () => {
  const result = loadConfigInIsolatedProcess({ NODE_ENV: '  TEST  ' });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).nodeEnv, 'test');
});

test('DATABASE_URL may be omitted in isolated test configuration', () => {
  const result = loadConfigInIsolatedProcess({ DATABASE_URL: undefined });

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /DATABASE_URL/);
});

test('DATABASE_URL is required outside the test environment', () => {
  const result = loadConfigInIsolatedProcess({
    NODE_ENV: 'development',
    DATABASE_URL: undefined,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DATABASE_URL must be configured outside the test environment/);
});

test('DATABASE_URL accepts PostgreSQL connection URLs without exposing the value in validation errors', () => {
  const result = loadConfigInIsolatedProcess({
    DATABASE_URL: 'postgresql://gridwatch_dev:placeholder@localhost:5432/gridwatchgh',
  });

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /placeholder|gridwatch_dev/);
});

test('DATABASE_URL rejects non-PostgreSQL URLs', () => {
  const result = loadConfigInIsolatedProcess({
    DATABASE_URL: 'mysql://user:password@localhost:3306/gridwatchgh',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DATABASE_URL must be a valid PostgreSQL connection URL/);
  assert.doesNotMatch(result.stderr, /password/);
});
