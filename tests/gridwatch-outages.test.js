const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createGridwatchApp } = require('../src/gridwatch-app');
const {
  validateOutageListQuery,
  validateOutageReportInput,
  validateSummaryQuery,
} = require('../src/validators/gridwatch-outage-validator');
const { createGridwatchOutageService } = require('../src/services/gridwatch-outage-service');

function createPublicError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createOutageAuthMiddleware(user = {
  id: 2,
  full_name: 'Ama Mensah',
  email: 'ama@example.com',
  role: 'user',
  city: 'Accra',
  neighborhood: 'Madina',
}) {
  return {
    authenticateGridwatchUser(req, res, next) {
      if (req.get('authorization') !== 'Bearer outage-test-token') {
        return next(createPublicError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      }

      req.gridwatchUser = user;
      return next();
    },
  };
}

function createOutageTestApp(outageService, user) {
  return createGridwatchApp({
    databaseCheck: async () => {},
    outageService,
    outageAuthMiddleware: createOutageAuthMiddleware(user),
  });
}

test('validates all canonical report statuses and accepts duration zero', () => {
  for (const status of ['POWER_ON', 'OUTAGE', 'LOW_VOLTAGE']) {
    const input = validateOutageReportInput({
      city: '  Accra ',
      neighborhood: ' Madina ',
      status,
      estimatedDurationMinutes: 0,
    });

    assert.deepEqual(input, {
      city: 'Accra',
      neighborhood: 'Madina',
      status,
      estimatedDurationMinutes: 0,
      notes: null,
    });
  }
});

test('validates duration-only and notes-only reports and rejects server-owned fields', () => {
  assert.equal(validateOutageReportInput({
    city: 'Accra',
    neighborhood: 'Madina',
    status: 'OUTAGE',
    estimatedDurationMinutes: 15,
  }).notes, null);
  assert.equal(validateOutageReportInput({
    city: 'Accra',
    neighborhood: 'Madina',
    status: 'OUTAGE',
    notes: 'Power is off.',
  }).estimatedDurationMinutes, null);

  for (const body of [
    { city: 'Accra', neighborhood: 'Madina', status: 'OUTAGE' },
    { city: 'Accra', neighborhood: 'Madina', status: 'OUTAGE', notes: '   ' },
    {
      city: 'Accra',
      neighborhood: 'Madina',
      status: 'OUTAGE',
      estimatedDurationMinutes: -1,
    },
    {
      city: 'Accra',
      neighborhood: 'Madina',
      status: 'OUTAGE',
      reportedAt: '2026-12-20T14:30:00.000Z',
      notes: 'Power is off.',
    },
  ]) {
    assert.throws(() => validateOutageReportInput(body), { status: 422 });
  }
});

test('validates public feed filters, pagination, recency, and duplicate parameters', () => {
  assert.deepEqual(validateOutageListQuery({
    city: ' Accra ',
    status: 'OUTAGE',
    since: '2026-12-20T14:30:00.000Z',
    page: '2',
    limit: '10',
  }), {
    city: 'Accra',
    neighborhood: null,
    status: 'OUTAGE',
    since: '2026-12-20T14:30:00.000Z',
    page: 2,
    limit: 10,
  });

  for (const query of [
    { status: 'UNKNOWN' },
    { page: '0' },
    { limit: '101' },
    { since: '20 December 2026' },
    { city: ['Accra', 'Kumasi'] },
    { unsupported: 'value' },
  ]) {
    assert.throws(() => validateOutageListQuery(query), { status: 400 });
  }
});

test('rejects summary area overrides and validates its optional limit', () => {
  assert.deepEqual(validateSummaryQuery({}), { limit: 20 });
  assert.deepEqual(validateSummaryQuery({ limit: '100' }), { limit: 100 });
  assert.throws(() => validateSummaryQuery({ city: 'Kumasi' }), { status: 400 });
  assert.throws(() => validateSummaryQuery({ limit: '0' }), { status: 400 });
});

test('routes the four outage endpoints with the approved envelopes and summary precedence', async () => {
  const calls = [];
  const outageService = {
    async createReport(input) {
      calls.push(['create', input]);
      return { id: 42, status: input.status };
    },
    async getReports(filters) {
      calls.push(['list', filters]);
      return {
        items: [],
        pagination: { page: filters.page, limit: filters.limit, totalItems: 0, totalPages: 0 },
      };
    },
    async confirmReport(id, user) {
      calls.push(['confirm', id, user.id]);
      return { outageId: id, confirmed: true, communityConfirmationCount: 1 };
    },
    async getSummary(user, limit) {
      calls.push(['summary', user.id, limit]);
      return {
        area: { city: user.city, neighborhood: user.neighborhood },
        windowHours: 24,
        latestStatus: null,
        latestReportedAt: null,
        totalRecentReports: 0,
        reports: [],
        countsByStatus: { POWER_ON: 0, OUTAGE: 0, LOW_VOLTAGE: 0 },
      };
    },
  };
  const app = createOutageTestApp(outageService);

  const created = await request(app)
    .post('/api/outages')
    .set('Authorization', 'Bearer outage-test-token')
    .send({ city: 'Accra', neighborhood: 'Madina', status: 'OUTAGE', notes: 'Power is off.' });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { data: { id: 42, status: 'OUTAGE' } });
  assert.equal(calls[0][1].userId, 2);

  const feed = await request(app).get('/api/outages?city=Accra&limit=5');
  assert.equal(feed.status, 200);
  assert.deepEqual(feed.body.data.pagination, {
    page: 1,
    limit: 5,
    totalItems: 0,
    totalPages: 0,
  });

  const summary = await request(app)
    .get('/api/outages/summary?limit=3')
    .set('Authorization', 'Bearer outage-test-token');
  assert.equal(summary.status, 200);
  assert.equal(summary.body.data.windowHours, 24);
  assert.deepEqual(calls.at(-1), ['summary', 2, 3]);

  const confirmed = await request(app)
    .post('/api/outages/42/confirm')
    .set('Authorization', 'Bearer outage-test-token');
  assert.equal(confirmed.status, 201);
  assert.deepEqual(confirmed.body.data, {
    outageId: 42,
    confirmed: true,
    communityConfirmationCount: 1,
  });
});

test('protects report submission, confirmation, and summary while keeping the feed public', async () => {
  const outageService = {
    async createReport() { return {}; },
    async getReports() { return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } }; },
    async confirmReport() { return {}; },
    async getSummary() { return {}; },
  };
  const app = createOutageTestApp(outageService);

  for (const [method, path] of [
    ['post', '/api/outages'],
    ['post', '/api/outages/1/confirm'],
    ['get', '/api/outages/summary'],
  ]) {
    const response = await request(app)[method](path);
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'UNAUTHORIZED');
  }

  const feed = await request(app).get('/api/outages');
  assert.equal(feed.status, 200);
});

class ConfirmationClient {
  constructor(report) {
    this.report = report;
    this.queries = [];
    this.released = false;
  }

  async query(text) {
    this.queries.push(text);

    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [] };
    }

    if (text.includes('SELECT id, user_id')) {
      return { rows: [this.report] };
    }

    if (text.includes('SELECT 1')) {
      return { rows: [] };
    }

    if (text.includes('INSERT INTO report_confirmations')) {
      return { rows: [] };
    }

    if (text.includes('COUNT(*)::integer')) {
      return { rows: [{ community_confirmation_count: '4' }] };
    }

    throw new Error(`Unexpected confirmation query: ${text}`);
  }

  release() {
    this.released = true;
  }
}

test('confirms atomically, serializes the count as a number, and releases the client', async () => {
  const client = new ConfirmationClient({
    id: 42,
    user_id: 1,
    city: 'accra',
    neighborhood: 'madina',
    reported_at: new Date('2026-12-20T14:00:00.000Z'),
    removed_at: null,
    server_now: new Date('2026-12-20T15:00:00.000Z'),
  });
  const service = createGridwatchOutageService({
    query: async () => ({ rows: [] }),
    pool: { connect: async () => client },
  });

  const response = await service.confirmReport(42, { id: 2, city: 'Accra', neighborhood: 'Madina' });
  assert.deepEqual(response, {
    outageId: 42,
    confirmed: true,
    communityConfirmationCount: 4,
  });
  assert.equal(client.queries[0], 'BEGIN');
  assert.equal(client.queries.at(-1), 'COMMIT');
  assert.equal(client.released, true);
});

test('rolls back and releases when a confirmation business rule fails', async () => {
  const client = new ConfirmationClient({
    id: 42,
    user_id: 2,
    city: 'Accra',
    neighborhood: 'Madina',
    reported_at: new Date('2026-12-20T14:00:00.000Z'),
    removed_at: null,
    server_now: new Date('2026-12-20T15:00:00.000Z'),
  });
  const service = createGridwatchOutageService({
    query: async () => ({ rows: [] }),
    pool: { connect: async () => client },
  });

  await assert.rejects(
    service.confirmReport(42, { id: 2, city: 'Accra', neighborhood: 'Madina' }),
    { status: 422 },
  );
  assert.equal(client.queries.includes('ROLLBACK'), true);
  assert.equal(client.released, true);
});
