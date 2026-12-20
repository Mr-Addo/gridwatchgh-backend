const test = require('node:test');
const assert = require('node:assert/strict');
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

process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.CORS_ORIGINS = 'http://localhost:5500,http://127.0.0.1:5500';
process.env.TRUST_PROXY_HOPS = '0';
process.env.JWT_SECRET = 'fictional-isolated-test-secret-at-least-32-chars';
process.env.JWT_EXPIRES_IN = '1h';

const { createGridwatchApp } = require('../src/gridwatch-app');
let databaseCheckCalls = 0;
const app = createGridwatchApp({
  databaseCheck: async () => {
    databaseCheckCalls += 1;
  },
});
const unavailableApp = createGridwatchApp({
  databaseCheck: async () => {
    throw new Error('private database diagnostics');
  },
});

for (const key of environmentKeys) {
  if (previousEnvironment[key] === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = previousEnvironment[key];
  }
}

test('GET /api/health returns the B1 health response when the database is available', async () => {
  const response = await request(app)
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect(200);

  assert.deepEqual(response.body, {
    data: {
      status: 'ok',
      service: 'gridwatchgh-backend',
      database: 'connected',
    },
  });
  assert.equal(databaseCheckCalls, 1);
});

test('GET /api/health returns HTTP 503 without database diagnostics when the database is unavailable', async () => {
  const response = await request(unavailableApp)
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect(503);

  assert.deepEqual(response.body, {
    error: {
      code: 'DATABASE_UNAVAILABLE',
      message: 'The database is unavailable.',
    },
  });
});

test('unknown routes return the API error structure with HTTP 404', async () => {
  const response = await request(app)
    .get('/api/unknown-route')
    .expect(404);

  assert.deepEqual(response.body, {
    error: {
      code: 'NOT_FOUND',
      message: 'The requested route was not found.',
    },
  });
});

test('allowed CORS origins receive an exact allow-origin header', async () => {
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5500')
    .expect(200);

  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5500');
});

test('disallowed CORS origins return HTTP 403 without an allow-origin header', async () => {
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'https://not-allowed.example')
    .expect(403);

  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.deepEqual(response.body, {
    error: {
      code: 'CORS_ORIGIN_NOT_ALLOWED',
      message: 'The request origin is not allowed.',
    },
  });
});

test('malformed JSON returns HTTP 400 with the API error structure', async () => {
  const response = await request(app)
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send('{"broken":')
    .expect(400);

  assert.deepEqual(response.body, {
    error: {
      code: 'MALFORMED_JSON',
      message: 'The request body contains malformed JSON.',
    },
  });
});

test('oversized JSON bodies return HTTP 413 with the API error structure', async () => {
  const oversizedPayload = JSON.stringify({
    payload: 'x'.repeat(100 * 1024),
  });

  const response = await request(app)
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send(oversizedPayload)
    .expect(413);

  assert.deepEqual(response.body, {
    error: {
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request body is too large.',
    },
  });
});

test('Helmet adds the X-Content-Type-Options security header', async () => {
  const response = await request(app)
    .get('/api/health')
    .expect(200);

  assert.equal(response.headers['x-content-type-options'], 'nosniff');
});

test('X-Powered-By is disabled', async () => {
  const response = await request(app)
    .get('/api/health')
    .expect(200);

  assert.equal(response.headers['x-powered-by'], undefined);
});

test('allowed CORS preflight requests receive the exact allow-origin header', async () => {
  const response = await request(app)
    .options('/api/health')
    .set('Origin', 'http://localhost:5500')
    .set('Access-Control-Request-Method', 'GET')
    .expect(204);

  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5500');
  assert.match(response.headers['access-control-allow-methods'], /GET/);
});

test('disallowed CORS preflight requests return HTTP 403 without an allow-origin header', async () => {
  const response = await request(app)
    .options('/api/health')
    .set('Origin', 'https://not-allowed.example')
    .set('Access-Control-Request-Method', 'GET')
    .expect(403);

  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.deepEqual(response.body, {
    error: {
      code: 'CORS_ORIGIN_NOT_ALLOWED',
      message: 'The request origin is not allowed.',
    },
  });
});
