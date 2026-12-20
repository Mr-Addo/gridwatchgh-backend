const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { rateLimit } = require('express-rate-limit');

const environmentKeys = [
  'NODE_ENV',
  'PORT',
  'CORS_ORIGINS',
  'TRUST_PROXY_HOPS',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
];
const previousEnvironment = Object.fromEntries(
  environmentKeys.map((key) => [key, process.env[key]]),
);
const TEST_JWT_SECRET = 'fictional-isolated-test-secret-at-least-32-chars';

process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.CORS_ORIGINS = 'http://localhost:5500';
process.env.TRUST_PROXY_HOPS = '0';
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.JWT_EXPIRES_IN = '1h';

const { createGridwatchApp } = require('../src/gridwatch-app');
const {
  createGridwatchAuthMiddleware,
  parseBearerToken,
} = require('../src/middleware/gridwatch-auth-middleware');
const {
  DUMMY_BCRYPT_HASH,
  createGridwatchAuthService,
} = require('../src/services/gridwatch-auth-service');
const { validateLoginInput } = require('../src/validators/gridwatch-auth-validator');
const { gridwatchErrorHandler } = require('../src/middleware/gridwatch-errors');

// Do not replace this with a fake implementation. A native dependency failure
// must fail the authentication tests transparently.
const bcryptDependency = require('bcrypt');

for (const key of environmentKeys) {
  if (previousEnvironment[key] === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = previousEnvironment[key];
  }
}

function safeUser(id, overrides = {}) {
  return {
    id,
    full_name: overrides.full_name || `Test User ${id}`,
    email: overrides.email || `user${id}@example.com`,
    role: overrides.role || 'user',
    city: overrides.city === undefined ? null : overrides.city,
    neighborhood: overrides.neighborhood === undefined ? null : overrides.neighborhood,
    preferred_backup_power_setup: overrides.preferred_backup_power_setup === undefined
      ? null
      : overrides.preferred_backup_power_setup,
  };
}

const testBcrypt = bcryptDependency;

class InMemoryUserDatabase {
  constructor(initialUsers = []) {
    this.users = new Map(initialUsers.map((user) => [user.email, { ...user }]));
    this.nextId = initialUsers.reduce((highest, user) => Math.max(highest, user.id), 0) + 1;
    this.queries = [];
  }

  async query(text, values = []) {
    this.queries.push({ text, values });

    if (text.includes('INSERT INTO users')) {
      const [fullName, email, passwordHash, city, neighborhood, backupSetup] = values;
      if (this.users.has(email)) {
        const error = new Error('duplicate email');
        error.code = '23505';
        throw error;
      }

      const user = safeUser(this.nextId, {
        full_name: fullName,
        email,
        city,
        neighborhood,
        preferred_backup_power_setup: backupSetup,
      });
      this.nextId += 1;
      this.users.set(email, { ...user, password_hash: passwordHash });
      return { rows: [user] };
    }

    if (text.includes('WHERE email = $1')) {
      const user = this.users.get(values[0]);
      return { rows: user ? [{ ...user }] : [] };
    }

    if (text.includes('WHERE id = $1')) {
      const user = [...this.users.values()].find((candidate) => candidate.id === values[0]);
      return { rows: user ? [safeUser(user.id, user)] : [] };
    }

    throw new Error(`Unexpected test query: ${text}`);
  }
}

function createAuthTestApp(database, options = {}) {
  const authService = options.authService || createGridwatchAuthService({
    query: database.query.bind(database),
    bcryptModule: testBcrypt,
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresIn: '1h',
  });

  return createGridwatchApp({
    databaseCheck: async () => {},
    databaseQuery: database.query.bind(database),
    authService,
    ...options,
  });
}

function createProtectedTestApp(database) {
  const app = express();
  const authMiddleware = createGridwatchAuthMiddleware({
    query: database.query.bind(database),
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresIn: '1h',
  });

  app.get('/protected', authMiddleware.authenticateGridwatchUser, (req, res) => {
    res.status(200).json({ data: { id: req.gridwatchUser.id, role: req.gridwatchUser.role } });
  });
  app.get(
    '/admin',
    authMiddleware.authenticateGridwatchUser,
    authMiddleware.requireGridwatchRole('admin'),
    (req, res) => res.status(200).json({ data: { ok: true } }),
  );
  app.use(gridwatchErrorHandler);
  return app;
}

function createLowRateLimiter() {
  return rateLimit({
    windowMs: 60_000,
    limit: 1,
    standardHeaders: false,
    legacyHeaders: false,
    handler(req, res) {
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication requests. Please try again later.',
        },
      });
    },
  });
}

test('registers a user, normalizes email, hashes the password, and returns only safe fields', async () => {
  const database = new InMemoryUserDatabase();
  const app = createAuthTestApp(database);
  const response = await request(app).post('/api/auth/register').send({
    fullName: '  Ama Mensah  ',
    email: '  AMA@Example.COM ',
    password: 'StrongPassword123!',
    city: '  Accra ',
    neighborhood: ' Madina ',
    preferredBackupPowerSetup: ' Solar inverter ',
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.user.email, 'ama@example.com');
  assert.equal(response.body.data.user.fullName, 'Ama Mensah');
  assert.equal(response.body.data.user.role, 'user');
  assert.equal(response.body.data.user.city, 'Accra');
  assert.equal(response.body.data.user.neighborhood, 'Madina');
  assert.equal(response.body.data.user.preferredBackupPowerSetup, 'Solar inverter');
  assert.equal(typeof response.body.data.token, 'string');
  assert.equal(Object.hasOwn(response.body.data.user, 'passwordHash'), false);

  const storedUser = database.users.get('ama@example.com');
  assert.notEqual(storedUser.password_hash, 'StrongPassword123!');
  assert.equal(await testBcrypt.compare('StrongPassword123!', storedUser.password_hash), true);
  assert.equal(database.queries[0].values[1], 'ama@example.com');
  assert.equal(database.queries[0].values[3], 'Accra');
});

test('loads the native bcrypt dependency used by authentication', () => {
  assert.equal(typeof bcryptDependency.hash, 'function');
  assert.equal(typeof bcryptDependency.compare, 'function');
});

test('logs in regular and admin accounts with the same safe response shape', async () => {
  const [userHash, adminHash] = await Promise.all([
    testBcrypt.hash('UserPassword123!', 12),
    testBcrypt.hash('AdminPassword123!', 12),
  ]);
  const database = new InMemoryUserDatabase([
    { ...safeUser(1, { email: 'user@example.com', role: 'user' }), password_hash: userHash },
    { ...safeUser(2, { email: 'admin@example.com', role: 'admin' }), password_hash: adminHash },
  ]);
  const app = createAuthTestApp(database);

  for (const [email, password, role] of [
    ['user@example.com', 'UserPassword123!', 'user'],
    ['admin@example.com', 'AdminPassword123!', 'admin'],
  ]) {
    const response = await request(app).post('/api/auth/login').send({ email, password });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.user.role, role);
    assert.equal(Object.hasOwn(response.body.data.user, 'passwordHash'), false);
    assert.equal(Object.hasOwn(response.body.data.user, 'password_hash'), false);
    assert.equal(typeof response.body.data.token, 'string');
  }
});

test('rejects missing, invalid, oversized, and unknown registration input', async () => {
  const app = createAuthTestApp(new InMemoryUserDatabase());
  const invalidBodies = [
    {},
    { fullName: 'Ama', email: 'not-an-email', password: 'StrongPassword123!' },
    { fullName: 'Ama', email: 'ama@example.com', password: 'short' },
    { fullName: 'Ama', email: 'ama@example.com', password: '😀'.repeat(30) },
    {
      fullName: 'Ama',
      email: 'ama@example.com',
      password: 'StrongPassword123!',
      role: 'admin',
    },
    {
      fullName: 'Ama',
      email: 'ama@example.com',
      password: 'StrongPassword123!',
      passwordHash: 'already-hashed',
    },
  ];

  for (const body of invalidBodies) {
    const response = await request(app).post('/api/auth/register').send(body);
    assert.equal(response.status, 422);
    assert.deepEqual(response.body.error.code, 'VALIDATION_ERROR');
  }
});

test('returns a conflict for duplicate emails, including a database uniqueness race', async () => {
  const database = new InMemoryUserDatabase();
  const app = createAuthTestApp(database);
  const body = { fullName: 'Ama Mensah', email: 'ama@example.com', password: 'StrongPassword123!' };

  assert.equal((await request(app).post('/api/auth/register').send(body)).status, 201);
  const duplicate = await request(app).post('/api/auth/register').send({
    ...body,
    email: ' AMA@EXAMPLE.COM ',
  });

  assert.equal(duplicate.status, 409);
  assert.deepEqual(duplicate.body, {
    error: {
      code: 'CONFLICT',
      message: 'An account with that email already exists.',
    },
  });
});

test('uses the same safe unauthorized response for unknown and incorrect credentials', async () => {
  const passwordHash = await testBcrypt.hash('StrongPassword123!', 12);
  const database = new InMemoryUserDatabase([
    { ...safeUser(1, { email: 'known@example.com' }), password_hash: passwordHash },
  ]);
  const app = createAuthTestApp(database);
  const responses = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'known@example.com', password: 'wrong-password' }),
    request(app).post('/api/auth/login').send({ email: 'unknown@example.com', password: 'wrong-password' }),
  ]);

  assert.deepEqual(responses[0].body, responses[1].body);
  assert.equal(responses[0].status, 401);
  assert.deepEqual(responses[0].body, {
    error: {
      code: 'UNAUTHORIZED',
      message: 'The email or password is incorrect.',
    },
  });
});

test('compares unknown emails against the fixed cost-12 dummy bcrypt hash', async () => {
  const compareCalls = [];
  const bcryptSpy = {
    hash: bcryptDependency.hash.bind(bcryptDependency),
    async compare(...args) {
      compareCalls.push(args);
      return false;
    },
  };
  const database = {
    async query() {
      return { rows: [] };
    },
  };
  const authService = createGridwatchAuthService({
    query: database.query.bind(database),
    bcryptModule: bcryptSpy,
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresIn: '1h',
  });

  await assert.rejects(
    authService.login({ email: 'unknown@example.com', password: 'wrong-password' }),
    (error) => error.status === 401 && error.publicCode === 'UNAUTHORIZED',
  );

  assert.deepEqual(compareCalls, [['wrong-password', DUMMY_BCRYPT_HASH]]);
  assert.equal(DUMMY_BCRYPT_HASH.length, 60);
  assert.match(DUMMY_BCRYPT_HASH, /^\$2b\$12\$/);
});

test('rejects oversized ASCII and multibyte login passwords before authentication', async () => {
  const database = new InMemoryUserDatabase([
    {
      ...safeUser(1, { email: 'known@example.com' }),
      password_hash: await testBcrypt.hash('StrongPassword123!', 12),
    },
  ]);
  const app = createAuthTestApp(database);

  for (const password of ['a'.repeat(73), '😀'.repeat(19)]) {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'known@example.com', password });

    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }
});

test('validates the login bcrypt byte limit for ASCII and multibyte passwords', () => {
  for (const password of ['a'.repeat(73), '😀'.repeat(19)]) {
    assert.throws(
      () => validateLoginInput({ email: 'known@example.com', password }),
      (error) => error.status === 422 && error.publicCode === 'VALIDATION_ERROR',
    );
  }
});

test('requires a bearer token and rejects malformed, expired, invalid-signature, and unexpected-algorithm tokens', async () => {
  const database = new InMemoryUserDatabase([
    safeUser(1, { email: 'user@example.com' }),
  ]);
  const app = createProtectedTestApp(database);
  const validToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
  const expiredToken = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: -1,
  });
  const invalidSignature = jwt.sign({ userId: 1, role: 'user' }, 'another-secret-that-is-long-enough-123', {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
  const unexpectedAlgorithm = jwt.sign({ userId: 1, role: 'user' }, TEST_JWT_SECRET, {
    algorithm: 'HS512',
    expiresIn: '1h',
  });

  for (const authorization of [
    undefined,
    'Bearer',
    'Bearer not-a-jwt',
    `Bearer ${expiredToken}`,
    `Bearer ${invalidSignature}`,
    `Bearer ${unexpectedAlgorithm}`,
  ]) {
    const requestBuilder = request(app).get('/protected');
    if (authorization) {
      requestBuilder.set('Authorization', authorization);
    }
    const response = await requestBuilder;
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'UNAUTHORIZED');
  }

  const validResponse = await request(app)
    .get('/protected')
    .set('Authorization', `Bearer ${validToken}`);
  assert.equal(validResponse.status, 200);
});

test('loads current database identity and role instead of trusting the JWT role claim', async () => {
  const database = new InMemoryUserDatabase([
    safeUser(1, { email: 'user@example.com', role: 'user' }),
    safeUser(2, { email: 'admin@example.com', role: 'admin' }),
  ]);
  const app = createProtectedTestApp(database);
  const userTokenClaimedAsAdmin = jwt.sign({ userId: 1, role: 'admin' }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
  const adminToken = jwt.sign({ userId: 2, role: 'admin' }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });

  const claimedAdminResponse = await request(app)
    .get('/admin')
    .set('Authorization', `Bearer ${userTokenClaimedAsAdmin}`);
  assert.equal(claimedAdminResponse.status, 403);

  const validAdminResponse = await request(app)
    .get('/admin')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(validAdminResponse.status, 200);

  database.users.get('admin@example.com').role = 'user';
  const changedRoleResponse = await request(app)
    .get('/admin')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(changedRoleResponse.status, 403);
});

test('accepts Bearer authentication case-insensitively with separating whitespace', () => {
  assert.equal(parseBearerToken('bEaReR\tvalid-token'), 'valid-token');
  assert.equal(parseBearerToken('Bearer  valid-token'), 'valid-token');
  assert.equal(parseBearerToken('Basic valid-token'), null);
  assert.equal(parseBearerToken('Bearer'), null);
});

test('configures Express trust proxy from the explicit hop count', () => {
  const defaultApp = createAuthTestApp(new InMemoryUserDatabase());
  const configuredApp = createAuthTestApp(new InMemoryUserDatabase(), { trustProxyHops: 2 });

  assert.equal(defaultApp.get('trust proxy'), 0);
  assert.equal(configuredApp.get('trust proxy'), 2);
  assert.throws(
    () => createAuthTestApp(new InMemoryUserDatabase(), { trustProxyHops: true }),
    /trustProxyHops must be a non-negative integer/,
  );
});

test('does not trust spoofed forwarded IP headers with the default proxy setting', async () => {
  const app = express();
  app.set('trust proxy', 0);
  app.get('/limited', createLowRateLimiter(), (req, res) => res.status(200).send('ok'));

  const first = await request(app).get('/limited').set('X-Forwarded-For', '198.51.100.1');
  const second = await request(app).get('/limited').set('X-Forwarded-For', '198.51.100.2');

  assert.equal(first.status, 200);
  assert.equal(second.status, 429);
});

test('uses explicitly trusted proxy hops for rate-limit client identity', async () => {
  const app = express();
  app.set('trust proxy', 1);
  app.get('/limited', createLowRateLimiter(), (req, res) => res.status(200).send('ok'));

  const first = await request(app).get('/limited').set('X-Forwarded-For', '198.51.100.1');
  const second = await request(app).get('/limited').set('X-Forwarded-For', '198.51.100.2');
  const repeat = await request(app).get('/limited').set('X-Forwarded-For', '198.51.100.2');

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(repeat.status, 429);
});

test('returns the standard rate-limit error envelope for registration and login limits', async () => {
  const database = new InMemoryUserDatabase([
    { ...safeUser(1, { email: 'user@example.com' }), password_hash: 'not-used' },
  ]);
  const app = createAuthTestApp(database, {
    registrationLimiter: createLowRateLimiter(),
    loginLimiter: createLowRateLimiter(),
  });

  const registerBody = { fullName: 'Rate User', email: 'rate@example.com', password: 'StrongPassword123!' };
  assert.equal((await request(app).post('/api/auth/register').send(registerBody)).status, 201);
  const limitedRegister = await request(app).post('/api/auth/register').send({
    ...registerBody,
    email: 'rate-two@example.com',
  });
  assert.equal(limitedRegister.status, 429);
  assert.deepEqual(limitedRegister.body, {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication requests. Please try again later.',
    },
  });

  assert.equal((await request(app).post('/api/auth/login').send({
    email: 'user@example.com',
    password: 'anything',
  })).status, 401);
  const limitedLogin = await request(app).post('/api/auth/login').send({
    email: 'user@example.com',
    password: 'anything',
  });
  assert.equal(limitedLogin.status, 429);
  assert.equal(limitedLogin.body.error.code, 'RATE_LIMITED');
});
