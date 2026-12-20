const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const { createGridwatchApp } = require('../src/gridwatch-app');
const { createGridwatchAuthMiddleware } = require('../src/middleware/gridwatch-auth-middleware');
const { createGridwatchAdminRepository } = require('../src/repositories/gridwatch-admin-repository');
const { createGridwatchAdminService } = require('../src/services/gridwatch-admin-service');
const {
  validateAdminOutageListQuery,
  validateAdminTipInput,
  validateAdminTipListQuery,
} = require('../src/validators/gridwatch-admin-validator');

const TEST_JWT_SECRET = 'fictional-isolated-test-secret-at-least-32-chars';

function publicError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createAdminAuthMiddleware(user = {
  id: 9,
  full_name: 'Admin User',
  email: 'admin@example.com',
  role: 'admin',
}) {
  return {
    authenticateGridwatchUser(req, res, next) {
      if (req.get('authorization') !== 'Bearer admin-test-token') {
        return next(publicError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      }
      req.gridwatchUser = user;
      return next();
    },
    requireGridwatchRole(role) {
      return (req, res, next) => req.gridwatchUser.role === role
        ? next()
        : next(publicError(403, 'FORBIDDEN', 'The authenticated user is not permitted to perform this action.'));
    },
  };
}

function createAdminTestApp(adminService, user) {
  return createGridwatchApp({
    databaseCheck: async () => {},
    databaseQuery: async () => ({ rows: [] }),
    adminService,
    adminAuthMiddleware: createAdminAuthMiddleware(user),
  });
}

function emptyResult() {
  return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } };
}

test('validates administrative filters and server-owned advisory fields', () => {
  assert.deepEqual(validateAdminOutageListQuery({
    city: ' Accra ',
    status: 'OUTAGE',
    verificationStatus: 'PENDING',
    includeRemoved: 'true',
    page: '2',
    limit: '10',
  }), {
    city: 'Accra',
    neighborhood: null,
    status: 'OUTAGE',
    verificationStatus: 'PENDING',
    includeRemoved: true,
    page: 2,
    limit: 10,
  });
  assert.deepEqual(validateAdminTipListQuery({ published: 'false', search: ' 100%_safe ' }), {
    category: null,
    search: '100%_safe',
    published: false,
    page: 1,
    limit: 20,
  });
  assert.deepEqual(validateAdminTipInput({ title: 'Title', content: 'Content', category: ' safety ' }), {
    title: 'Title',
    content: 'Content',
    category: 'SAFETY',
    isPublished: false,
  });

  for (const invalid of [{ verificationStatus: 'UNKNOWN' }, { includeRemoved: 'yes' }]) {
    assert.throws(() => validateAdminOutageListQuery(invalid), { status: 400 });
  }
  assert.throws(() => validateAdminTipListQuery({ published: '1' }), { status: 400 });
  for (const invalid of [
    { isOfficial: true, title: 'Title', content: 'Content', category: 'SAFETY' },
    { title: 'Title', content: 'Content', category: 'SAFETY', id: 1 },
  ]) {
    assert.throws(() => validateAdminTipInput(invalid), { status: 422 });
  }
});

test('all administrative endpoints require authentication and regular users receive 403', async () => {
  const service = {
    getAdminOutages: async () => emptyResult(),
    verifyOutage: async () => ({}),
    removeOutage: async () => {},
    getAdminTips: async () => emptyResult(),
    createOfficialTip: async () => ({}),
    updateOfficialTip: async () => ({}),
    getMetrics: async () => ({
      totalReports: 0, activeOutageAreas: [], activeOutageAreaCount: 0, registeredUsers: 0, windowHours: 24,
    }),
  };
  const app = createAdminTestApp(service);
  const paths = [
    ['get', '/api/admin/outages'],
    ['patch', '/api/admin/outages/1/verify'],
    ['delete', '/api/admin/outages/1'],
    ['get', '/api/admin/tips'],
    ['post', '/api/admin/tips'],
    ['patch', '/api/admin/tips/1'],
    ['get', '/api/admin/metrics'],
  ];

  for (const [method, path] of paths) {
    assert.equal((await request(app)[method](path)).status, 401);
  }

  const regularApp = createAdminTestApp(service, { id: 3, role: 'user' });
  for (const [method, path] of paths) {
    assert.equal((await request(regularApp)[method](path).set('Authorization', 'Bearer admin-test-token')).status, 403);
  }
});

test('database-backed authorization ignores a forged admin claim and stale database role', async () => {
  const query = async (text) => {
    assert.match(text, /SELECT\s+id,\s+full_name/);
    return { rows: [{ id: 4, full_name: 'Regular User', email: 'user@example.com', role: 'user' }] };
  };
  const auth = createGridwatchAuthMiddleware({ query, jwtSecret: TEST_JWT_SECRET });
  const service = { getAdminOutages: async () => emptyResult() };
  const app = createGridwatchApp({
    databaseCheck: async () => {},
    databaseQuery: query,
    adminService: service,
    adminAuthMiddleware: auth,
  });
  const token = jwt.sign({ userId: 4, role: 'admin' }, TEST_JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  const response = await request(app).get('/api/admin/outages').set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, 'FORBIDDEN');
});

test('authorized administrative routes use the authenticated database identity and approved envelopes', async () => {
  const calls = [];
  const service = {
    async getAdminOutages(filters) { calls.push(['outages', filters]); return emptyResult(); },
    async verifyOutage(id, adminId) { calls.push(['verify', id, adminId]); return { id, verificationStatus: 'VERIFIED', verifiedAt: '2026-12-20T15:00:00.000Z' }; },
    async removeOutage(id, adminId) { calls.push(['remove', id, adminId]); },
    async getAdminTips(filters) { calls.push(['tips', filters]); return emptyResult(); },
    async createOfficialTip(adminId, input) { calls.push(['create', adminId, input]); return { id: 8, ...input, isOfficial: true, createdAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z' }; },
    async updateOfficialTip(id, updates) { calls.push(['update', id, updates]); return { id, ...updates, isOfficial: true, isPublished: true, updatedAt: '2026-12-20T15:00:00.000Z' }; },
    async getMetrics() { calls.push(['metrics']); return { totalReports: 0, activeOutageAreas: [], activeOutageAreaCount: 0, registeredUsers: 0, windowHours: 24 }; },
  };
  const app = createAdminTestApp(service);

  assert.equal((await request(app).get('/api/admin/outages?city=Accra&includeRemoved=true&page=2&limit=5').set('Authorization', 'Bearer admin-test-token')).status, 200);
  assert.equal((await request(app).patch('/api/admin/outages/42/verify').set('Authorization', 'Bearer admin-test-token')).status, 200);
  const removed = await request(app).delete('/api/admin/outages/42').set('Authorization', 'Bearer admin-test-token');
  assert.equal(removed.status, 204);
  assert.equal(removed.text, '');
  assert.equal((await request(app).get('/api/admin/tips?published=false').set('Authorization', 'Bearer admin-test-token')).status, 200);
  const created = await request(app).post('/api/admin/tips').set('Authorization', 'Bearer admin-test-token').send({ title: 'Title', content: 'Content', category: 'safety' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.isOfficial, true);
  assert.equal((await request(app).patch('/api/admin/tips/8').set('Authorization', 'Bearer admin-test-token').send({ isPublished: true })).status, 200);
  assert.equal((await request(app).get('/api/admin/metrics').set('Authorization', 'Bearer admin-test-token')).status, 200);
  assert.deepEqual(calls[0], ['outages', { city: 'Accra', neighborhood: null, status: null, verificationStatus: null, includeRemoved: true, page: 2, limit: 5 }]);
  assert.deepEqual(calls[1], ['verify', 42, 9]);
  assert.deepEqual(calls[2], ['remove', 42, 9]);
  assert.deepEqual(calls[4], ['create', 9, { title: 'Title', content: 'Content', category: 'SAFETY', isPublished: false }]);
});

class TransactionClient {
  constructor(responses = []) {
    this.responses = [...responses];
    this.queries = [];
    this.released = false;
  }

  async query(text, values = []) {
    this.queries.push({ text, values });
    if (text.startsWith('BEGIN') || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [] };
    if (this.responses.length === 0) throw new Error(`Unexpected query: ${text}`);
    return this.responses.shift();
  }

  release() { this.released = true; }
}

function createPool(client) {
  return { connect: async () => client };
}

test('administrative outage listing uses a repeatable-read snapshot, filters removed rows, and serializes safe fields', async () => {
  const client = new TransactionClient([
    { rows: [{ total_items: '2' }] },
    { rows: [{
      id: 7,
      user_id: 3,
      full_name: 'Ama Mensah',
      city: 'Accra',
      neighborhood: 'Madina',
      status: 'OUTAGE',
      estimated_duration_minutes: '60',
      notes: 'Power is off.',
      reported_at: new Date('2026-12-20T14:00:00.000Z'),
      verified_at: null,
      removed_at: null,
      community_confirmation_count: '4',
      password_hash: 'must-not-escape',
    }] },
  ]);
  const service = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(client) });
  const result = await service.getAdminOutages({ city: 'Accra', neighborhood: null, status: null, verificationStatus: null, includeRemoved: false, page: 1, limit: 20 });

  assert.equal(result.items[0].communityConfirmationCount, 4);
  assert.equal(result.items[0].removedAt, null);
  assert.equal(Object.hasOwn(result.items[0], 'passwordHash'), false);
  assert.match(client.queries[0].text, /BEGIN ISOLATION LEVEL REPEATABLE READ/);
  assert.match(client.queries[1].text, /r\.removed_at IS NULL/);
  assert.equal(client.queries.at(-1).text, 'COMMIT');
  assert.equal(client.released, true);
});

test('verification and removal lock state, use server timestamps, preserve confirmations, and clean up clients', async () => {
  const verifiedClient = new TransactionClient([
    { rows: [{ id: 7, verified_at: null, removed_at: null }] },
    { rows: [{ id: 7, verified_at: new Date('2026-12-20T15:00:00.000Z') }] },
  ]);
  const service = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(verifiedClient) });
  assert.deepEqual(await service.verifyOutage(7, 9), { id: 7, verificationStatus: 'VERIFIED', verifiedAt: '2026-12-20T15:00:00.000Z' });
  assert.match(verifiedClient.queries[2].text, /SET verified_at = CURRENT_TIMESTAMP/);
  assert.deepEqual(verifiedClient.queries[2].values, [9, 7]);

  const removedClient = new TransactionClient([
    { rows: [{ id: 7, removed_at: null }] },
    { rows: [{ id: 7, removed_at: new Date('2026-12-20T15:01:00.000Z') }] },
  ]);
  const removalService = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(removedClient) });
  await removalService.removeOutage(7, 9);
  assert.match(removedClient.queries[2].text, /SET removed_at = CURRENT_TIMESTAMP/);
  assert.doesNotMatch(removedClient.queries[2].text, /DELETE FROM outage_reports/);
  assert.equal(removedClient.released, true);
});

test('repeated verification/removal and missing reports map to safe conflicts or not found', async () => {
  for (const [method, response, expectedStatus] of [
    ['verifyOutage', { rows: [{ id: 1, verified_at: new Date(), removed_at: null }] }, 409],
    ['removeOutage', { rows: [{ id: 1, removed_at: new Date() }] }, 409],
    ['verifyOutage', { rows: [] }, 404],
    ['removeOutage', { rows: [] }, 404],
  ]) {
    const client = new TransactionClient([response]);
    const service = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(client) });
    await assert.rejects(service[method](1, 9), { status: expectedStatus });
    assert.equal(client.released, true);
  }
});

test('admin tips support unpublished listing, literal search escaping, official creation, and partial publication edits', async () => {
  const listClient = new TransactionClient([{ rows: [{ total_items: '1' }] }, { rows: [] }]);
  const repository = createGridwatchAdminRepository({ query: async () => ({ rows: [] }), pool: createPool(listClient) });
  await repository.listAdminTips({ category: 'SAFETY', search: '100%_safe\\now', published: null, page: 1, limit: 20 });
  assert.match(listClient.queries[2].text, /ILIKE/);
  assert.deepEqual(listClient.queries[2].values, ['SAFETY', '%100\\%\\_safe\\\\now%', 20, 0]);

  const createCalls = [];
  const service = createGridwatchAdminService({
    query: async (text, values) => { createCalls.push({ text, values }); return { rows: [{ id: 5, title: 'Title', content: 'Content', category: 'SAFETY', is_official: true, is_published: true, created_at: new Date(), updated_at: new Date() }] }; },
    pool: createPool(new TransactionClient()),
  });
  const created = await service.createOfficialTip(9, { title: 'Title', content: 'Content', category: 'SAFETY', isPublished: true });
  assert.equal(created.isOfficial, true);
  assert.equal(createCalls[0].values.at(-1), 9);
  assert.match(createCalls[0].text, /is_official, is_published, author_id/);

  const editClient = new TransactionClient([
    { rows: [{ id: 5, is_official: true, is_published: false, published_at: null }] },
    { rows: [{ id: 5, title: 'New title', content: 'Content', category: 'SAFETY', is_official: true, is_published: true, created_at: new Date(), updated_at: new Date() }] },
  ]);
  const editService = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(editClient) });
  const edited = await editService.updateOfficialTip(5, { title: 'New title', isPublished: true });
  assert.equal(edited.isOfficial, true);
  assert.match(editClient.queries[2].text, /published_at = CASE/);
  assert.equal(editClient.released, true);
});

test('metrics serialize numeric counts, use latest report state, exclude removed/old data in SQL, and return empty values', async () => {
  const client = new TransactionClient([
    { rows: [{ total_reports: '0', registered_users: '0' }] },
    { rows: [] },
  ]);
  const service = createGridwatchAdminService({ query: async () => ({ rows: [] }), pool: createPool(client) });
  assert.deepEqual(await service.getMetrics(), {
    totalReports: 0,
    activeOutageAreas: [],
    activeOutageAreaCount: 0,
    registeredUsers: 0,
    windowHours: 24,
  });
  assert.match(client.queries[2].text, /DISTINCT ON/);
  assert.match(client.queries[2].text, /r\.reported_at DESC, r\.id DESC/);
  assert.match(client.queries[2].text, /r\.removed_at IS NULL/);
  assert.match(client.queries[2].text, /INTERVAL '24 hours'/);
});

test('administrative transactions roll back on database failure and always release clients', async () => {
  const client = new TransactionClient([]);
  client.query = async function query(text, values = []) {
    this.queries.push({ text, values });
    if (text.startsWith('BEGIN')) return { rows: [] };
    if (text.startsWith('SELECT COUNT')) throw new Error('simulated database failure');
    if (text === 'ROLLBACK') return { rows: [] };
    throw new Error(`Unexpected query: ${text}`);
  };
  const repository = createGridwatchAdminRepository({ query: async () => ({ rows: [] }), pool: createPool(client) });

  await assert.rejects(repository.listAdminOutages({
    city: null,
    neighborhood: null,
    status: null,
    verificationStatus: null,
    includeRemoved: false,
    page: 1,
    limit: 20,
  }), /simulated database failure/);
  assert.equal(client.queries.at(-1).text, 'ROLLBACK');
  assert.equal(client.released, true);
});
