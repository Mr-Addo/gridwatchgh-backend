# GridWatch GH Backend

GridWatch GH is a REST API for the Community Power Outage Log & Backup Planner. This backend currently contains the Phase B0 Express foundation and public health endpoint. PostgreSQL integration and authentication are planned for later phases.

## Technology stack

- Node.js 24 and Express.js
- CommonJS modules
- PostgreSQL with `pg` (planned for B1)
- JWT authentication and bcrypt password hashing (planned for later phases)
- Helmet and exact-origin CORS
- Supertest and Node's built-in test runner

## Installation

From the backend project directory:

```bash
npm ci
```

## Environment configuration

Copy `.env.example` to `.env` for local development and adjust the values as needed:

```bash
cp .env.example .env
```

`PORT` defaults to `3000` when it is not supplied. `NODE_ENV` accepts `development`, `test`, or `production`. Production requires a non-empty `CORS_ORIGINS` allowlist containing comma-separated HTTP(S) origins without paths, query strings, fragments, or credentials.

The `express-rate-limit` dependency is intentionally retained for the planned Phase B2 authentication rate-limiting work; it is not active in Phase B0.

## Commands

```bash
npm start       # Start the server
npm run dev     # Start the server with Node watch mode
npm test        # Run the automated tests
```

## Local health endpoint

With the server running, visit or request:

```text
http://localhost:3000/api/health
```

The B0 response is wrapped in `data` and reports the service status.

## Future Render configuration

For a future Render web service, use the backend project directory as the service root, run `npm ci` during installation, and use `npm start` as the start command. Configure `NODE_ENV=production` and set `CORS_ORIGINS` to the deployed frontend's exact GitHub Pages origin. Render supplies the runtime `PORT`; do not hardcode it. Configure the Render health-check path as `/api/health` when deployment is undertaken.
