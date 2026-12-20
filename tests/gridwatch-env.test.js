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
    TRUST_PROXY_HOPS: '0',
    JWT_SECRET: 'fictional-isolated-test-secret-at-least-32-chars',
    JWT_EXPIRES_IN: '1h',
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

test('TRUST_PROXY_HOPS defaults to zero and accepts an explicit safe hop count', () => {
  const defaultResult = loadConfigInIsolatedProcess({ TRUST_PROXY_HOPS: undefined });
  const configuredResult = loadConfigInIsolatedProcess({ TRUST_PROXY_HOPS: '2' });

  assert.equal(defaultResult.status, 0, defaultResult.stderr);
  assert.equal(JSON.parse(defaultResult.stdout).trustProxyHops, 0);
  assert.equal(configuredResult.status, 0, configuredResult.stderr);
  assert.equal(JSON.parse(configuredResult.stdout).trustProxyHops, 2);
});

test('TRUST_PROXY_HOPS rejects negative, fractional, non-numeric, and unsafe values', () => {
  for (const TRUST_PROXY_HOPS of ['-1', '1.5', '1e2', 'not-a-number', '9007199254740992']) {
    const result = loadConfigInIsolatedProcess({ TRUST_PROXY_HOPS });

    assert.notEqual(result.status, 0, `Expected ${TRUST_PROXY_HOPS} to be rejected.`);
    assert.match(result.stderr, /TRUST_PROXY_HOPS must be a non-negative integer/);
  }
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

test('isolated tests must provide an explicit JWT secret', () => {
  const result = loadConfigInIsolatedProcess({ JWT_SECRET: undefined });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET must be explicitly configured in the isolated test environment/);
});

test('production rejects weak and placeholder JWT secrets', () => {
  for (const JWT_SECRET of [
    'short-secret',
    'replace-this-with-a-random-secret-at-least-32-characters',
    'a'.repeat(64),
  ]) {
    const result = loadConfigInIsolatedProcess({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://gridwatch_dev:fictional-password@localhost:5432/gridwatchgh',
      CORS_ORIGINS: 'https://gridwatch.example',
      JWT_SECRET,
    });

    assert.notEqual(result.status, 0, `Expected JWT secret ${JWT_SECRET} to be rejected.`);
    assert.match(result.stderr, /JWT_SECRET must be at least 32 characters/);
  }
});

test('JWT expiration configuration must be a positive supported duration', () => {
  for (const JWT_EXPIRES_IN of [undefined, 'not-a-duration', '0h']) {
    const result = loadConfigInIsolatedProcess({ JWT_EXPIRES_IN });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /JWT_EXPIRES_IN must be (configured|a positive duration)/);
  }
});

test('JWT secret is available to the app but omitted from enumerable configuration output', () => {
  const result = loadConfigInIsolatedProcess();

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /fictional-isolated-test-secret/);
  assert.equal(JSON.parse(result.stdout).jwtExpiresIn, '1h');
});
