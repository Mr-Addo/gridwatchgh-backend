# GridWatch GH Backend

GridWatch GH is a REST API for the Community Power Outage Log & Backup Planner. This backend currently contains the Phase B0 Express foundation and the Phase B1 PostgreSQL connectivity and schema layer. Authentication and feature endpoints are planned for later phases.

## Technology stack

- Node.js 24 and Express.js
- CommonJS modules
- PostgreSQL 17 with `pg` and a shared connection pool
- JWT authentication and bcrypt password hashing (planned for later phases)
- Helmet and exact-origin CORS
- Supertest and Node's built-in test runner

## Installation

From the backend project directory:

```bash
npm ci
```

## Environment configuration

Copy `.env.example` to `.env` for local development and replace the database URL placeholder with the credentials for your local PostgreSQL role:

```bash
cp .env.example .env
```

The local database configuration should use this placeholder pattern:

```dotenv
DATABASE_URL=postgresql://gridwatch_dev:<password>@localhost:5432/gridwatchgh
```

Create the `gridwatchgh` database and `gridwatch_dev` role in PostgreSQL before starting the server. `DATABASE_URL` is required in development and production, must be a PostgreSQL connection URL, and is never returned in API responses or logs. The `.env` file is ignored by Git; keep real credentials there and use placeholders in documentation.

`PORT` defaults to `3000` when it is not supplied. `NODE_ENV` accepts `development`, `test`, or `production`. Production requires a non-empty `CORS_ORIGINS` allowlist containing comma-separated HTTP(S) origins without paths, query strings, fragments, or credentials. Automated tests use `NODE_ENV=test`, where a real `DATABASE_URL` is not required and database availability is mocked.

The `express-rate-limit` dependency is intentionally retained for the planned Phase B2 authentication rate-limiting work; it is not active in the current phase.

## Commands

```bash
npm start       # Start the server
npm run dev     # Start the server with Node watch mode
npm test        # Run the automated tests
npm run migrate # Apply pending PostgreSQL migrations
npm run seed    # Seed published educational safety tips
```

Run `npm run migrate` from the backend project directory after configuring
`DATABASE_URL`. The runner reads `db/migrations/*.sql` in numerical order,
records successful filenames in `schema_migrations`, and applies each pending
migration in its own transaction. A failed migration is rolled back, and the
runner never drops or resets application data. The command closes the
PostgreSQL pool when it finishes. Migrations are intentionally not run as part
of application startup.

After applying the schema, run `npm run seed` from the backend project
directory to add the initial educational guides. The seed uses only the
`safety_tips` table and inserts nine concise household and student-focused
guides across the `SAFETY`, `ENERGY_SAVING`, `BACKUP_POWER`, `BATTERY_CARE`,
and `OUTAGE_PLANNING` categories. Every guide is published and non-official;
no user, admin, or outage rows are created.

Seeding is repeatable: each insert checks for an existing row with the same
title and category inside one transaction. Existing rows are skipped and
never updated, so later manual edits are preserved. Any failure rolls back the
whole seed transaction, and the PostgreSQL pool is closed when the command
finishes. The seed command is manual and is not run during application startup.

## Phase B1 database design

The schema is defined in
[`db/migrations/001-gridwatch-schema.sql`](./db/migrations/001-gridwatch-schema.sql).
`users` stores account and location profiles. `outage_reports` belongs to a
reporting user and stores the server timestamp, independent administrative
verification fields, and soft-deletion fields. `report_confirmations` and
`tip_bookmarks` use composite primary keys to prevent duplicate user actions.
`safety_tips` stores public and official content, with an optional author for
seeded tips. Foreign keys preserve these relationships, while checks enforce
normalized emails, valid roles and outage statuses, non-empty areas, valid
tip categories, non-negative durations, and the required report reason.

Database columns use `snake_case`; the API serialization layer maps them to the
contract's `camelCase` JSON fields. Examples include `full_name` to `fullName`,
`password_hash` to an internal field that is never returned, `user_id` to a
user/report relationship, `estimated_duration_minutes` to
`estimatedDurationMinutes`, `reported_at` to `reportedAt`, `verified_at` and
`verified_by` to verification data, `removed_at` and `removed_by` to soft
deletion data, `is_official` to `isOfficial`, `is_published` to `isPublished`,
`published_at` to `publishedAt`, and `created_at`/`updated_at` to
`createdAt`/`updatedAt`. `tip_id` maps to `tipId`; bookmark `created_at` maps
to `bookmarkedAt`. `communityConfirmationCount` is derived by counting rows
in `report_confirmations`, while `verificationStatus` is derived from whether
`verified_at` is null. The database IDs and relationship columns are used
server-side and are not blindly exposed as API fields.

## Local health endpoint

With the server running, visit or request:

```text
http://localhost:3000/api/health
```

The B1 response is wrapped in `data` and reports the service and database status:

```json
{
  "data": {
    "status": "ok",
    "service": "gridwatchgh-backend",
    "database": "connected"
  }
}
```

If PostgreSQL is unavailable, the endpoint returns HTTP `503` with the standard error envelope and no database diagnostics.

## Future Render configuration

For a future Render web service, use the backend project directory as the service root, run `npm ci` during installation, and use `npm start` as the start command. Configure `NODE_ENV=production` and set `CORS_ORIGINS` to the deployed frontend's exact GitHub Pages origin. Render supplies the runtime `PORT`; do not hardcode it. Configure the Render health-check path as `/api/health` when deployment is undertaken.
Use the Render-provided PostgreSQL connection URL for `DATABASE_URL`; do not commit it or replace its TLS settings with an insecure configuration.
