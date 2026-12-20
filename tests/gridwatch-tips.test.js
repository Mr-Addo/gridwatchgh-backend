const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createGridwatchApp } = require('../src/gridwatch-app');
const { createGridwatchTipRepository } = require('../src/repositories/gridwatch-tip-repository');
const { createGridwatchTipService } = require('../src/services/gridwatch-tip-service');
const {
  normalizeCategory,
  validateBookmarkListQuery,
  validateTipId,
  validateTipListQuery,
} = require('../src/validators/gridwatch-tip-validator');

const TEST_USER = {
  id: 7,
  full_name: 'Ama Mensah',
  email: 'ama@example.com',
  role: 'user',
};

function createTipAuthMiddleware(user = TEST_USER) {
  return {
    authenticateGridwatchUser(req, res, next) {
      if (req.get('authorization') !== 'Bearer tips-test-token') {
        const error = new Error('Authentication is required.');
        error.status = 401;
        error.publicCode = 'UNAUTHORIZED';
        error.publicMessage = 'Authentication is required.';
        return next(error);
      }

      req.gridwatchUser = user;
      return next();
    },
  };
}

function createTipTestApp(tipService, user) {
  return createGridwatchApp({
    databaseCheck: async () => {},
    tipService,
    tipAuthMiddleware: createTipAuthMiddleware(user),
  });
}

class TransactionClient {
  constructor(responses = []) {
    this.responses = [...responses];
    this.queries = [];
    this.released = false;
  }

  async query(text, values = []) {
    this.queries.push({ text, values });

    if (text.startsWith('BEGIN') || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [] };
    }

    if (this.responses.length === 0) {
      throw new Error(`Unexpected query: ${text}`);
    }

    return this.responses.shift();
  }

  release() {
    this.released = true;
  }
}

function createPool(client) {
  return { connect: async () => client };
}

function tipRow(overrides = {}) {
  return {
    id: 4,
    title: 'Use surge protection',
    content: 'Protect sensitive devices during unstable power.',
    category: 'SAFETY',
    is_official: false,
    published_at: new Date('2026-12-20T10:00:00.000Z'),
    ...overrides,
  };
}

test('normalizes open-ended categories and validates tip query parameters', () => {
  assert.equal(normalizeCategory('  future_advisory  '), 'FUTURE_ADVISORY');
  assert.deepEqual(validateTipListQuery({
    category: ' safety ',
    search: '  Generator_%  ',
    page: '2',
    limit: '10',
  }), {
    category: 'SAFETY',
    search: 'Generator_%',
    page: 2,
    limit: 10,
  });
  assert.deepEqual(validateBookmarkListQuery({}), { page: 1, limit: 20 });
  assert.equal(validateTipId('2147483647'), 2147483647);

  for (const invalidQuery of [
    { category: '   ' },
    { search: '' },
    { page: '0' },
    { limit: '101' },
    { category: ['SAFETY', 'BACKUP_POWER'] },
    { unsupported: 'value' },
    { page: '1', limit: '20', search: 'a', category: 'SAFETY', duplicate: 'x' },
  ]) {
    assert.throws(() => validateTipListQuery(invalidQuery), { status: 400 });
  }
});

test('routes public tips and protected bookmarks with the approved envelopes', async () => {
  const calls = [];
  const tipService = {
    async getTips(filters) {
      calls.push(['tips', filters]);
      return {
        items: [
          {
            id: 1,
            title: 'General guide',
            content: 'Content',
            category: 'SAFETY',
            isOfficial: false,
            publishedAt: '2026-12-20T10:00:00.000Z',
          },
          {
            id: 2,
            title: 'Official advisory',
            content: 'Advisory',
            category: 'SAFETY',
            isOfficial: true,
            publishedAt: '2026-12-20T11:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 20, totalItems: 2, totalPages: 1 },
      };
    },
    async getBookmarks(userId, filters) {
      calls.push(['bookmarks', userId, filters]);
      return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } };
    },
    async createBookmark() { return {}; },
    async removeBookmark() {},
  };
  const app = createTipTestApp(tipService);

  const publicResponse = await request(app).get('/api/tips?category=safety&search=Power');
  assert.equal(publicResponse.status, 200);
  assert.deepEqual(publicResponse.body.data.items.map((item) => item.isOfficial), [false, true]);
  assert.deepEqual(calls[0], ['tips', {
    category: 'SAFETY',
    search: 'Power',
    page: 1,
    limit: 20,
  }]);

  const bookmarksResponse = await request(app)
    .get('/api/tips/bookmarks')
    .set('Authorization', 'Bearer tips-test-token');
  assert.equal(bookmarksResponse.status, 200);
  assert.deepEqual(calls[1], ['bookmarks', 7, { page: 1, limit: 20 }]);
  assert.equal((await request(app).get('/api/tips/bookmarks')).status, 401);
});

test('bookmark action routes use the verified user and return an empty 204 response', async () => {
  const calls = [];
  const tipService = {
    async getTips() { return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } }; },
    async getBookmarks() { return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } }; },
    async createBookmark(userId, tipId) {
      calls.push(['create', userId, tipId]);
      return { tipId, bookmarked: true, isOfficial: false, bookmarkedAt: '2026-12-20T12:00:00.000Z' };
    },
    async removeBookmark(userId, tipId) {
      calls.push(['remove', userId, tipId]);
    },
  };
  const app = createTipTestApp(tipService);

  const created = await request(app)
    .post('/api/tips/9/bookmark')
    .set('Authorization', 'Bearer tips-test-token');
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.data, {
    tipId: 9,
    bookmarked: true,
    isOfficial: false,
    bookmarkedAt: '2026-12-20T12:00:00.000Z',
  });

  const removed = await request(app)
    .delete('/api/tips/9/bookmark')
    .set('Authorization', 'Bearer tips-test-token');
  assert.equal(removed.status, 204);
  assert.equal(removed.text, '');
  assert.deepEqual(calls, [['create', 7, 9], ['remove', 7, 9]]);

  const bodyRejected = await request(app)
    .post('/api/tips/9/bookmark')
    .set('Authorization', 'Bearer tips-test-token')
    .send({ userId: 999, bookmarkedAt: 'client-value' });
  assert.equal(bodyRejected.status, 400);

  assert.equal((await request(app).post('/api/tips/not-an-id/bookmark').set('Authorization', 'Bearer tips-test-token')).status, 400);
});

test('repository lists published tips with a consistent snapshot and literal search escaping', async () => {
  const client = new TransactionClient([
    { rows: [{ total_items: '3' }] },
    { rows: [tipRow()] },
  ]);
  const repository = createGridwatchTipRepository({
    query: async () => ({ rows: [], rowCount: 0 }),
    pool: createPool(client),
  });

  const result = await repository.listPublishedTips({
    category: 'SAFETY',
    search: '100%_safe\\now',
    page: 2,
    limit: 1,
  });

  assert.equal(result.totalItems, 3);
  assert.equal(result.rows.length, 1);
  assert.match(client.queries[1].text, /t\.is_published = TRUE/);
  assert.match(client.queries[2].text, /ILIKE/);
  assert.deepEqual(client.queries[2].values, ['SAFETY', '%100\\%\\_safe\\\\now%', 1, 1]);
  assert.equal(client.queries[1].text.startsWith('SELECT COUNT'), true);
  assert.equal(client.queries.at(-1).text, 'COMMIT');
  assert.equal(client.released, true);
});

test('service returns zero total pages for an empty page and serializes public fields only', async () => {
  const client = new TransactionClient([
    { rows: [{ total_items: '0' }] },
    { rows: [] },
  ]);
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  const result = await service.getTips({ category: null, search: null, page: 3, limit: 20 });
  assert.deepEqual(result, {
    items: [],
    pagination: { page: 3, limit: 20, totalItems: 0, totalPages: 0 },
  });
});

test('bookmark creation locks publication state, uses the database timestamp, and cleans up', async () => {
  const client = new TransactionClient([
    { rows: [{ id: 4, is_official: true }] },
    { rows: [{ tip_id: 4, created_at: new Date('2026-12-20T12:00:00.000Z') }] },
  ]);
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  const result = await service.createBookmark(7, 4);
  assert.deepEqual(result, {
    tipId: 4,
    bookmarked: true,
    isOfficial: true,
    bookmarkedAt: '2026-12-20T12:00:00.000Z',
  });
  assert.match(client.queries[1].text, /FOR UPDATE/);
  assert.match(client.queries[2].text, /ON CONFLICT \(user_id, tip_id\) DO NOTHING/);
  assert.deepEqual(client.queries[2].values, [7, 4]);
  assert.equal(client.queries.at(-1).text, 'COMMIT');
  assert.equal(client.released, true);
});

test('missing or unpublished tips return 404 and rollback bookmark creation', async () => {
  const client = new TransactionClient([{ rows: [] }]);
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  await assert.rejects(service.createBookmark(7, 4), { status: 404, publicCode: 'NOT_FOUND' });
  assert.equal(client.queries.at(-1).text, 'ROLLBACK');
  assert.equal(client.released, true);
});

test('duplicate bookmark results roll back and are exposed as a safe conflict', async () => {
  const client = new TransactionClient([
    { rows: [{ id: 4, is_official: false }] },
    { rows: [] },
  ]);
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  await assert.rejects(
    service.createBookmark(7, 4),
    { status: 409, publicCode: 'CONFLICT', publicMessage: 'This tip has already been bookmarked by the user.' },
  );
  assert.equal(client.queries.at(-1).text, 'ROLLBACK');
  assert.equal(client.released, true);
});

test('bookmark uniqueness database errors map to conflict and still release the client', async () => {
  const client = new TransactionClient([{ rows: [{ id: 4, is_official: false }] }]);
  const duplicate = new Error('database constraint detail must not be exposed');
  duplicate.code = '23505';
  client.query = async function query(text, values = []) {
    this.queries.push({ text, values });
    if (text.startsWith('BEGIN')) return { rows: [] };
    if (text.includes('SELECT id, is_official')) return { rows: [{ id: 4, is_official: false }] };
    if (text.includes('INSERT INTO')) throw duplicate;
    if (text === 'ROLLBACK') return { rows: [] };
    throw new Error(`Unexpected query: ${text}`);
  };
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  await assert.rejects(service.createBookmark(7, 4), { status: 409, publicCode: 'CONFLICT' });
  assert.equal(client.released, true);
  assert.equal(client.queries.at(-1).text, 'ROLLBACK');
});

test('bookmark retrieval is user-scoped, published-only, newest-first, and numerically serialized', async () => {
  const client = new TransactionClient([
    { rows: [{ total_items: '1' }] },
    { rows: [tipRow({ id: 8, is_official: true, bookmarked_at: new Date('2026-12-20T13:00:00.000Z') })] },
  ]);
  const service = createGridwatchTipService({
    query: async () => ({ rows: [] }),
    pool: createPool(client),
  });

  const result = await service.getBookmarks(7, { page: 1, limit: 20 });
  assert.deepEqual(result, {
    items: [{
      id: 8,
      title: 'Use surge protection',
      content: 'Protect sensitive devices during unstable power.',
      category: 'SAFETY',
      isOfficial: true,
      publishedAt: '2026-12-20T10:00:00.000Z',
      bookmarkedAt: '2026-12-20T13:00:00.000Z',
    }],
    pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1 },
  });
  assert.deepEqual(client.queries[1].values, [7]);
  assert.deepEqual(client.queries[2].values, [7, 20, 0]);
  assert.match(client.queries[1].text, /t\.is_published = TRUE/);
});

test('bookmark deletion is scoped to the authenticated user and allows unpublished tips', async () => {
  const calls = [];
  const service = createGridwatchTipService({
    query: async (text, values) => {
      calls.push({ text, values });
      return { rows: [{ tip_id: values[1] }], rowCount: 1 };
    },
    pool: { connect: async () => { throw new Error('not needed'); } },
  });

  await service.removeBookmark(7, 4);
  assert.deepEqual(calls[0].values, [7, 4]);
  assert.match(calls[0].text, /DELETE FROM tip_bookmarks/);
  assert.match(calls[0].text, /user_id = \$1 AND tip_id = \$2/);
});

test('missing bookmark returns 404 without touching another user bookmark', async () => {
  const calls = [];
  const service = createGridwatchTipService({
    query: async (text, values) => {
      calls.push({ text, values });
      return { rows: [], rowCount: 0 };
    },
    pool: { connect: async () => { throw new Error('not needed'); } },
  });

  await assert.rejects(service.removeBookmark(7, 4), { status: 404, publicCode: 'NOT_FOUND' });
  assert.deepEqual(calls[0].values, [7, 4]);
});
