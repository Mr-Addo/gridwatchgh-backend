const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');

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
const { createGridwatchAuthMiddleware } = require('../src/middleware/gridwatch-auth-middleware');

for (const key of environmentKeys) {
  if (previousEnvironment[key] === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = previousEnvironment[key];
  }
}

function createUser(id, overrides = {}) {
  return {
    id,
    full_name: overrides.full_name || `Test User ${id}`,
    email: overrides.email || `user${id}@example.com`,
    role: overrides.role || 'user',
    city: overrides.city === undefined ? 'Accra' : overrides.city,
    neighborhood: overrides.neighborhood === undefined ? 'Madina' : overrides.neighborhood,
    preferred_backup_power_setup: overrides.preferred_backup_power_setup === undefined
      ? 'Solar inverter'
      : overrides.preferred_backup_power_setup,
    created_at: overrides.created_at || new Date('2026-12-20T10:00:00.000Z'),
    updated_at: overrides.updated_at || new Date('2026-12-20T10:00:00.000Z'),
    password_hash: 'never-return-this-hash',
  };
}

function safeIdentity(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    city: user.city,
    neighborhood: user.neighborhood,
    preferred_backup_power_setup: user.preferred_backup_power_setup,
  };
}

class ProfileDatabase {
  constructor({ identities = [], profiles = identities } = {}) {
    this.identities = new Map(identities.map((user) => [user.id, { ...user }]));
    this.profiles = new Map(profiles.map((user) => [user.id, { ...user }]));
    this.queries = [];
  }

  async query(text, values = []) {
    this.queries.push({ text, values });

    if (text.startsWith('SELECT') && text.includes('WHERE id = $1')) {
      const id = values[0];
      const source = text.includes('created_at') ? this.profiles : this.identities;
      const user = source.get(id);
      return { rows: user ? [text.includes('created_at') ? this.profileRow(user) : safeIdentity(user)] : [] };
    }

    if (text.startsWith('UPDATE users')) {
      const id = values[values.length - 1];
      const user = this.profiles.get(id);

      if (!user) {
        return { rows: [] };
      }

      const assignments = [...text.matchAll(/(full_name|city|neighborhood|preferred_backup_power_setup) = \$(\d+)/g)];
      const columnToProperty = {
        full_name: 'full_name',
        city: 'city',
        neighborhood: 'neighborhood',
        preferred_backup_power_setup: 'preferred_backup_power_setup',
      };

      for (const [, column, placeholder] of assignments) {
        user[columnToProperty[column]] = values[Number(placeholder) - 1];
      }

      user.updated_at = new Date('2026-12-20T15:00:00.000Z');
      return { rows: [this.profileRow(user)] };
    }

    throw new Error(`Unexpected profile test query: ${text}`);
  }

  profileRow(user) {
    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      city: user.city,
      neighborhood: user.neighborhood,
      preferred_backup_power_setup: user.preferred_backup_power_setup,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };
  }
}

function createProfileTestApp(database) {
  const query = database.query.bind(database);
  const profileAuthMiddleware = createGridwatchAuthMiddleware({
    query,
    jwtSecret: TEST_JWT_SECRET,
  });

  return createGridwatchApp({
    databaseCheck: async () => {},
    databaseQuery: query,
    profileAuthMiddleware,
  });
}

function createToken(userId, role = 'user', expiresIn = '1h') {
  return jwt.sign({ userId, role }, TEST_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn,
  });
}

function authenticatedRequest(app, method, path, userId = 1, role = 'user') {
  return request(app)[method](path).set('Authorization', `Bearer ${createToken(userId, role)}`);
}

test('retrieves a regular user profile with only the approved safe fields', async () => {
  const database = new ProfileDatabase({ identities: [createUser(1)] });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'get', '/api/profiles/me');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    data: {
      id: 1,
      fullName: 'Test User 1',
      email: 'user1@example.com',
      role: 'user',
      city: 'Accra',
      neighborhood: 'Madina',
      preferredBackupPowerSetup: 'Solar inverter',
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
  });
  assert.equal(Object.hasOwn(response.body.data, 'passwordHash'), false);
  assert.equal(Object.hasOwn(response.body.data, 'password_hash'), false);
  const profileSelect = database.queries.find(({ text }) => text.includes('created_at'));
  assert.doesNotMatch(profileSelect.text, /password_hash/);
});

test('allows an admin to retrieve the admin account profile', async () => {
  const database = new ProfileDatabase({
    identities: [createUser(2, { role: 'admin', email: 'admin@example.com' })],
  });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'get', '/api/profiles/me', 2, 'admin');

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, 2);
  assert.equal(response.body.data.role, 'admin');
});

test('updates all editable profile fields and returns the trigger-updated profile', async () => {
  const database = new ProfileDatabase({ identities: [createUser(1)] });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'patch', '/api/profiles/me')
    .send({
      fullName: '  Ama Mensah  ',
      city: ' Kumasi ',
      neighborhood: 'Asokwa',
      preferredBackupPowerSetup: 'Portable battery station',
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.fullName, 'Ama Mensah');
  assert.equal(response.body.data.city, 'Kumasi');
  assert.equal(response.body.data.neighborhood, 'Asokwa');
  assert.equal(response.body.data.preferredBackupPowerSetup, 'Portable battery station');
  assert.equal(response.body.data.updatedAt, '2026-12-20T15:00:00.000Z');
  assert.deepEqual(database.queries.find(({ text }) => text.startsWith('UPDATE users')).values, [
    'Ama Mensah',
    'Kumasi',
    'Asokwa',
    'Portable battery station',
    1,
  ]);
});

test('supports partial updates without overwriting omitted fields', async () => {
  const database = new ProfileDatabase({ identities: [createUser(1)] });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'patch', '/api/profiles/me')
    .send({ city: 'Tema' });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.fullName, 'Test User 1');
  assert.equal(response.body.data.city, 'Tema');
  assert.equal(response.body.data.neighborhood, 'Madina');
  assert.equal(response.body.data.preferredBackupPowerSetup, 'Solar inverter');
  assert.deepEqual(database.queries.find(({ text }) => text.startsWith('UPDATE users')).values, ['Tema', 1]);
});

test('rejects missing, malformed, and expired authentication for profile requests', async () => {
  const database = new ProfileDatabase({ identities: [createUser(1)] });
  const app = createProfileTestApp(database);
  const missing = await request(app).get('/api/profiles/me');
  const malformed = await request(app).get('/api/profiles/me').set('Authorization', 'Bearer not-a-jwt');
  const expired = await request(app)
    .get('/api/profiles/me')
    .set('Authorization', `Bearer ${createToken(1, 'user', -1)}`);

  for (const response of [missing, malformed, expired]) {
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'UNAUTHORIZED');
  }
});

test('returns not found when the authenticated identity has no profile row', async () => {
  const database = new ProfileDatabase({
    identities: [createUser(3, { email: 'missing-profile@example.com' })],
    profiles: [],
  });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'get', '/api/profiles/me', 3);

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    error: {
      code: 'NOT_FOUND',
      message: 'The requested profile was not found.',
    },
  });
});

test('rejects empty, unknown, immutable, non-string, and invalid-length updates', async () => {
  const database = new ProfileDatabase({ identities: [createUser(1)] });
  const app = createProfileTestApp(database);
  const invalidBodies = [
    {},
    { unknownField: 'value' },
    { email: 'other@example.com' },
    { role: 'admin' },
    { id: 2 },
    { password: 'new-password' },
    { passwordHash: 'new-hash' },
    { createdAt: '2026-12-20T12:00:00.000Z' },
    { city: 123 },
    { fullName: '   ' },
    { neighborhood: 'x'.repeat(121) },
    { preferredBackupPowerSetup: 'x'.repeat(161) },
  ];

  for (const body of invalidBodies) {
    const response = await authenticatedRequest(app, 'patch', '/api/profiles/me').send(body);
    assert.equal(response.status, 422);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }

  assert.equal(database.queries.some(({ text }) => text.startsWith('UPDATE users')), false);
});

test('cannot update another user through the /me endpoint', async () => {
  const database = new ProfileDatabase({
    identities: [createUser(1), createUser(2)],
  });
  const app = createProfileTestApp(database);
  const response = await authenticatedRequest(app, 'patch', '/api/profiles/me', 1)
    .send({ id: 2, city: 'Cape Coast' });

  assert.equal(response.status, 422);
  assert.equal(database.profiles.get(2).city, 'Accra');
  assert.equal(database.queries.some(({ text }) => text.startsWith('UPDATE users')), false);
});
