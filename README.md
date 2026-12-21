# GridWatch GH — Backend

GridWatch GH is the Community Power Outage Log & Backup Planner, a Level 300
CS3139 Web Technologies examination project at Academic City University. It
helps residents report local power conditions, confirm recent reports, find
safety guidance, manage bookmarks, and use administrative moderation and
dashboard metrics. This repository contains the backend API; the frontend is
maintained in a separate repository.

## Project links

- Backend repository: [github.com/Mr-Addo/gridwatchgh-backend](https://github.com/Mr-Addo/gridwatchgh-backend)
- Frontend repository: [github.com/Mr-Addo/gridwatchgh-frontend](https://github.com/Mr-Addo/gridwatchgh-frontend)
- Live backend API: [gridwatchgh-backend.onrender.com/api](https://gridwatchgh-backend.onrender.com/api)
- Live frontend: [mr-addo.github.io/gridwatchgh-frontend](https://mr-addo.github.io/gridwatchgh-frontend/)

## Technology stack

Backend:

- Node.js 24 and Express.js
- CommonJS modules
- PostgreSQL 17 with `pg` and a shared connection pool
- JWT authentication with bcrypt password hashing
- Helmet and exact-origin CORS
- Supertest and Node's built-in test runner

Frontend:

- HTML, CSS, and vanilla JavaScript
- GitHub Pages hosting
- Separate frontend repository and deployment

## Installation

From the backend project directory:

```bash
npm ci
```

The backend source is available at
[github.com/Mr-Addo/gridwatchgh-backend](https://github.com/Mr-Addo/gridwatchgh-backend).
The frontend is a separate project at
[github.com/Mr-Addo/gridwatchgh-frontend](https://github.com/Mr-Addo/gridwatchgh-frontend).

## Environment configuration

Copy `.env.example` to `.env` for local development and replace the database URL placeholder with the credentials for your local PostgreSQL role:

```bash
cp .env.example .env
```

The local database configuration should use this placeholder pattern:

```dotenv
DATABASE_URL=postgresql://gridwatch_dev:<password>@localhost:5432/gridwatchgh
```

Create the `gridwatchgh` database and `gridwatch_dev` role in PostgreSQL before starting the server. `DATABASE_URL` is required in development and production, must be a PostgreSQL connection URL, and is never returned in API responses or logs. The `.env` file is ignored by Git; keep real credentials there and use placeholders in documentation. Do not copy production credentials into local files or commit them.

`PORT` defaults to `3000` when it is not supplied. `NODE_ENV` accepts `development`, `test`, or `production`. Production requires a non-empty `CORS_ORIGINS` allowlist containing comma-separated HTTP(S) origins without paths, query strings, fragments, or credentials. `TRUST_PROXY_HOPS` defaults to `0` for local development and testing and accepts only a non-negative integer. Automated tests use `NODE_ENV=test`, where a real `DATABASE_URL` is not required and database availability is mocked.

Authentication configuration is required in every environment. Set `JWT_SECRET` to a unique random value of at least 32 characters; weak or placeholder values are rejected outside the isolated test environment. Set `JWT_EXPIRES_IN` to a positive duration supported by `jsonwebtoken`, such as `1h`, `15m`, or `7d`. The `.env.example` values are documentation placeholders and must be replaced in `.env`.

Registration and login use `express-rate-limit`: each endpoint allows 10 requests per 15 minutes per client IP and returns the standard `429 RATE_LIMITED` error envelope when exceeded. Express configures `trust proxy` from the validated `TRUST_PROXY_HOPS` value before mounting these limiters; the default `0` does not trust forwarded IP headers. Never set this to unrestricted `true`. Before deploying to Render, verify the actual proxy topology and choose the exact number of trusted proxy hops; do not assume that one hop is universally correct. This keeps local testing practical while limiting repeated account and password attempts.

## Demonstration accounts

The following accounts are production demonstration identities. Passwords are
provided privately through the examination submission process and are not
stored in this repository or in this README:

- Resident One: `demo.resident1.gridwatch@example.com`
- Resident Two: `demo.resident2.gridwatch@example.com`
- Administrator: `admin.gridwatch@example.com`

Local demonstration accounts are environment-specific. Create local residents
through `POST /api/auth/register`; if administrator testing is required, use a
dedicated non-production account and a controlled database promotion as
described in the Phase B5 section below. Local passwords, JWT secrets, and
database credentials are intentionally not documented.

## Phase B2 authentication and user profile management

`POST /api/auth/register` creates a regular user and returns HTTP `201` with a token and safe user details. Required fields are `fullName`, `email`, and `password`; optional fields are `city`, `neighborhood`, and `preferredBackupPowerSetup`. Emails are trimmed and lowercased. Display strings are trimmed and bounded by the database schema. Passwords are not trimmed, must be at least eight characters, and must not exceed bcrypt's 72-byte input limit.

Example request:

```json
{
  "fullName": "Ama Mensah",
  "email": "ama@example.com",
  "password": "StrongPassword123!",
  "city": "Accra",
  "neighborhood": "Madina",
  "preferredBackupPowerSetup": "Solar inverter"
}
```

`POST /api/auth/login` accepts `email` and `password` and returns HTTP `200` with a token and safe user details. Both `user` and `admin` accounts can log in. Passwords are not trimmed and must not exceed bcrypt's 72-byte UTF-8 input limit. Unknown emails and incorrect passwords use the same `401 UNAUTHORIZED` response. Duplicate registration emails return `409 CONFLICT`.

Use the returned token on protected endpoints as follows:

```http
Authorization: Bearer <jwt-token>
```

Tokens are signed with HS256, expire according to `JWT_EXPIRES_IN`, and contain the user ID and role. Every protected request verifies the token and reloads the user's current identity and role from PostgreSQL. Administrative authorization therefore does not trust a stale or client-forged role claim.

### User profiles

`GET /api/profiles/me` returns the authenticated user's own profile. Both regular users and admins may use the endpoint. The server takes the user ID from the verified bearer token and returns `id`, `fullName`, `email`, `role`, `city`, `neighborhood`, `preferredBackupPowerSetup`, `createdAt`, and `updatedAt`.

```http
GET /api/profiles/me
Authorization: Bearer <jwt-token>
```

Example response:

```json
{
  "data": {
    "id": 1,
    "fullName": "Ama Mensah",
    "email": "ama@example.com",
    "role": "user",
    "city": "Accra",
    "neighborhood": "Madina",
    "preferredBackupPowerSetup": "Solar inverter",
    "createdAt": "2026-12-20T14:30:00.000Z",
    "updatedAt": "2026-12-20T14:30:00.000Z"
  }
}
```

`PATCH /api/profiles/me` updates one or more editable display fields. Allowed fields are `fullName`, `city`, `neighborhood`, and `preferredBackupPowerSetup`. Omitted fields are preserved; email, role, ID, passwords, hashes, and timestamps cannot be changed.

```http
PATCH /api/profiles/me
Authorization: Bearer <jwt-token>
Content-Type: application/json
```

```json
{
  "city": "Accra",
  "neighborhood": "East Legon",
  "preferredBackupPowerSetup": "Portable battery station"
}
```

The response uses the same `data` envelope and returns the updated safe profile. Display strings are trimmed and validated against the PostgreSQL schema. The database `updated_at` trigger supplies the update timestamp.

## Phase B3 outage reporting and community features

The outage API implements four endpoints. Report submission, confirmation, and
area summaries require a JWT for either a `user` or `admin`; the public feed is
available without authentication. Successful JSON responses use the contract's
`{ "data": ... }` envelope and validation/business failures use
`{ "error": { "code", "message" } }`.

### Submit a report

```http
POST /api/outages
Authorization: Bearer <jwt-token>
Content-Type: application/json
```

```json
{
  "city": "Accra",
  "neighborhood": "Madina",
  "status": "OUTAGE",
  "estimatedDurationMinutes": 120,
  "notes": "Power went off after heavy rain."
}
```

`status` must be `POWER_ON`, `OUTAGE`, or `LOW_VOLTAGE`. At least one of
`estimatedDurationMinutes` and non-empty `notes` is required. The server owns
the reporter, timestamp, confirmation count, verification status, and removal
state.

### Public feed

```http
GET /api/outages?city=Accra&status=OUTAGE&since=2026-12-20T00:00:00.000Z&page=1&limit=20
```

The feed supports case-insensitive city and neighborhood filters, canonical
status filtering, an ISO 8601 `since` filter, and pagination. It excludes
soft-deleted reports and returns a privacy-conscious reporter display name.

### Confirm a recent report

```http
POST /api/outages/42/confirm
Authorization: Bearer <jwt-token>
```

The authenticated profile must have a complete area matching the report, must
not be the original reporter, and may confirm only a non-removed report from
the previous 24 hours once. A successful response is:

```json
{
  "data": {
    "outageId": 42,
    "confirmed": true,
    "communityConfirmationCount": 4
  }
}
```

### Recent area summary

```http
GET /api/outages/summary?limit=20
Authorization: Bearer <jwt-token>
```

The summary always uses the authenticated user's current profile area and the
previous 24 hours. It returns the latest status and timestamp, counts for all
three statuses across the complete window, and a newest-first limited report
list. Client-supplied area overrides are rejected.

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

## Question 1 feature checklist

The following checklist aligns the implemented backend and deployed frontend
with the four feature sections in Question 1 of the examination. It records
implementation and verification status without claiming examination marks.

- [x] ACC-01–ACC-05: registration, login, location profile, backup-power preference, and profile editing.
- [x] OUT-01–OUT-06: report submission, area and status fields, duration/notes, timestamps, filtering, search, recency, and pagination.
- [x] COM-01–COM-05: community confirmations, safety and energy-saving tips, filtering, bookmarks, and recent area summaries.
- [x] ADM-01–ADM-08: admin authorization, report verification/removal, official advisory management, total reports, active outage areas, and registered users.

Local automated tests and the final production manual checks support this
checklist. Remaining limitations are documented below; this checklist is not a
claim of an examination mark or unrestricted production readiness.

## Phase B4 safety tips and bookmarks

Public tips contain only published records and use the standard pagination
envelope. `category` is normalized to uppercase, `search` performs a literal
case-insensitive substring search over title and content, and `page`/`limit`
default to `1`/`20` with a maximum limit of `100`.

### List published tips

```http
GET /api/tips?category=safety&search=generator&page=1&limit=20
```

```json
{
  "data": {
    "items": [
      {
        "id": 5,
        "title": "Operate Backup Power in a Safe Location",
        "content": "Keep fuel-burning generators outdoors...",
        "category": "BACKUP_POWER",
        "isOfficial": false,
        "publishedAt": "2026-12-20T10:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 1,
      "totalPages": 1
    }
  }
}
```

### Retrieve my bookmarks

```http
GET /api/tips/bookmarks?page=1&limit=20
Authorization: Bearer <jwt-token>
```

This returns only published tips bookmarked by the authenticated user and adds
`bookmarkedAt` to each public tip item. A user with no visible bookmarks gets
an empty `items` array and zero pagination totals.

### Create a bookmark

```http
POST /api/tips/5/bookmark
Authorization: Bearer <jwt-token>
```

The server owns the user ID and bookmark timestamp. A successful request
returns HTTP `201`:

```json
{
  "data": {
    "tipId": 5,
    "bookmarked": true,
    "isOfficial": false,
    "bookmarkedAt": "2026-12-20T12:00:00.000Z"
  }
}
```

The tip must exist and be published. Repeating the same bookmark returns
`409 CONFLICT`; missing or unpublished tips return `404 NOT_FOUND`.

### Remove a bookmark

```http
DELETE /api/tips/5/bookmark
Authorization: Bearer <jwt-token>
```

The deletion is scoped to the authenticated user and does not remove the tip.
Successful deletion returns HTTP `204 No Content` with an empty body, including
when the tip was unpublished after the bookmark was created. A missing
bookmark returns `404 NOT_FOUND`.

## Phase B5 administration, moderation and dashboard metrics

All `/api/admin/*` endpoints require a valid bearer JWT and the authenticated
user's current database role to be `admin`. The server reloads that identity on
every request, so a role claim in a JWT, request body, URL, or forwarded header
cannot grant administrator access. There is no public role-promotion endpoint.

Administrative endpoints:

- `GET /api/admin/outages` lists reports with `city`, `neighborhood`, `status`,
  `verificationStatus`, `includeRemoved`, `page`, and `limit` filters. Removed
  reports are excluded by default; the response includes safe reporter names,
  confirmation counts, verification status, and `removedAt`.
- `PATCH /api/admin/outages/:id/verify` verifies an existing non-removed report.
  Verification is separate from community confirmations and repeated
  verification returns `409 CONFLICT`.
- `DELETE /api/admin/outages/:id` soft-deletes a report and returns an empty
  `204`. The report, confirmations, and moderation audit fields remain in the
  database. Repeated removal returns `409 CONFLICT`.
- `GET /api/admin/tips` lists published and unpublished tips by default and
  supports `category`, literal `search`, `published`, `page`, and `limit`.
- `POST /api/admin/tips` creates a server-owned official advisory. Only
  `title`, `content`, `category`, and optional `isPublished` are accepted;
  `isOfficial`, IDs, timestamps, and ownership are never client-controlled.
- `PATCH /api/admin/tips/:id` partially edits official advisories and maintains
  `publishedAt` consistency when publishing or unpublishing. Unpublishing hides
  a tip from public feeds and bookmark retrieval without deleting bookmarks.
- `GET /api/admin/metrics` returns total non-removed reports, registered users,
  and active outage areas for a fixed 24-hour window. An active area is the
  normalized city/neighborhood pair whose latest non-removed report in that
  window is `OUTAGE`; a later `POWER_ON` or `LOW_VOLTAGE` report wins. Counts
  are returned as JSON numbers.

For safe local administrator testing, register a dedicated test account through
`POST /api/auth/register` as a normal user. A trusted database operator may then
promote only that specific account with a direct, reviewed SQL operation such
as `UPDATE users SET role = 'admin' WHERE email = 'the-dedicated-test-email';`.
Do not commit credentials, promote a real account, or expose this operation as
an API endpoint. Log in again after promotion to obtain a current test token.

The B5 automated tests use mocked repositories and database pools; they do not
connect to PostgreSQL. Run the complete non-live suite with `npm test`. Manual
verification should additionally check each B5 endpoint with a dedicated
administrator token, a regular-user token, a forged/stale admin claim, removed
reports, publication transitions, and the 24-hour latest-report metric rule.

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

## Final verification and known limitations

I personally completed the final production browser and terminal checks on
2026-12-21. Production health returned HTTP `200` with `status: ok` and
`database: connected`. The permitted GitHub Pages origin returned HTTP `200`
with the expected CORS header, while a disallowed origin returned HTTP `403`.

Production manual verification passed for registration, login, profile editing,
report submission, feed filtering, community confirmation and duplicate
prevention, area summaries, safety-tip filtering, bookmarks, account
isolation, administrator authorization, dashboard metrics, report verification
and removal, and advisory creation, editing, publication, and unpublication.
The demonstration report used a fictional area and was explicitly labelled as
simulated academic testing.

Final production dataset:

- 3 registered users
- 0 public outage reports
- 0 active outage areas
- 9 published safety tips
- 10 total administrator tips/advisories
- 1 unpublished advisory
- 1 removed demonstration report retained in history
- Resident One: 0 bookmarks
- Resident Two: 1 bookmark

Final terminal results recorded from the two repositories:

- Backend main commit: `3a20ad1`
- Frontend main commit: `617fd13`
- These are the verified application baseline commits; forthcoming documentation-branch commits are separate and contain documentation only.
- Backend: 92/92 automated tests passed
- Frontend: 54/54 automated tests passed
- Backend `npm audit`: 0 reported vulnerabilities
- Frontend static checker: passed across 19 JavaScript modules
- Both repositories were clean and synchronized with `origin/main` before the documentation branches were created

These results distinguish local automated verification from production manual
verification. They do not claim that every adversarial, concurrent, browser,
or deployment scenario has been tested, and they do not by themselves claim
unrestricted production readiness.

Remaining limitations include the need to verify the exact Render proxy
topology before selecting a non-zero `TRUST_PROXY_HOPS` value for production
rate limiting, the absence of a full automated cross-repository end-to-end
suite, and the use of mocked database repositories in parts of the backend
test suite. Hosting behaviour, proxy-aware rate-limit behaviour, and additional
concurrency and failure-path scenarios should be reviewed if the system is
extended beyond this academic submission.

## AI Accountability & Attribution

ChatGPT and OpenAI Codex assisted with planning, requirements analysis, API
design, implementation scaffolding, debugging, testing assistance, code review,
and documentation. I made the project decisions, reviewed the generated work,
and carried out the final local and production verification recorded in
[`AI_LOG.md`](./AI_LOG.md). The log preserves which work was AI-assisted and
which checks and design decisions I personally made.

During development, I noticed that the four homepage feature cards would look more balanced in a two-column layout on desktop screens. I chose a 2×2 arrangement while keeping the cards stacked vertically on smaller screens to maintain readability and ease of navigation. This helped me understand how responsive design can improve both the visual appearance and usability of a website.

This was my own frontend design decision. Codex assisted with the CSS implementation, and I personally verified the resulting desktop and mobile layouts.

## Deployment configuration notes

The live services are available at the [backend API](https://gridwatchgh-backend.onrender.com/api)
and [frontend](https://mr-addo.github.io/gridwatchgh-frontend/). For a local
or future Render web service, use the backend project directory as the service
root, run `npm ci` during installation, and use `npm start` as the start
command. Configure `NODE_ENV=production` and set `CORS_ORIGINS` to the exact
deployed GitHub Pages origin. Render supplies the runtime `PORT`; do not
hardcode it. Configure the health-check path as `/api/health`.

Use the Render-provided PostgreSQL connection URL for `DATABASE_URL`; do not
commit it or replace its TLS settings with an insecure configuration. Before
changing `TRUST_PROXY_HOPS`, verify the deployed proxy topology rather than
assuming a universal hop count.
