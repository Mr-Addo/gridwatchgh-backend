# GridWatch GH Requirements

**Project:** GridWatch GH  
**Full name:** Community Power Outage Log & Backup Planner  
**Context:** Level 300 Computer Science Web Technologies examination project at Academic City University, Ghana.  
**Total marks:** 60

## Progress Summary

- [ ] **Verified examination requirement sections:** no examination marks are awarded or claimed in this document
- [x] Phase B0 foundation, Phase B1 database, and Phase B2 backend authentication/profile requirements are implemented and locally verified.
- [x] Phase B3 outage/community and Phase B4 safety-tip/bookmark backend requirements are implemented and locally verified; no examination marks are claimed.
- [x] Phase B5 administration, moderation, and dashboard metrics requirements are implemented, locally verified, and manually checked against the production deployment on 2026-12-21; no examination marks are claimed.

> Backend, frontend, and deployment evidence has been recorded for this submission, but examination marks are not claimed here. Remaining limitations and untested scenarios are documented below.

## Examination Requirements

### Section 1: Accounts & Location Profiles — 15 marks

- [x] **ACC-01:** User registration — implemented and locally verified.
- [x] **ACC-02:** User login — implemented and locally verified.
- [x] **ACC-03:** Set city and suburb/neighborhood — implemented and locally verified.
- [x] **ACC-04:** Set preferred backup power setup — implemented and locally verified.
- [x] **ACC-05:** Edit user profile details — implemented and locally verified.

### Section 2: Outage & Power Status Feed — 15 marks

- [x] **OUT-01:** Submit power status reports — implemented and locally verified.
- [x] **OUT-02:** Include the area/neighborhood in a power status report — implemented and locally verified.
- [x] **OUT-03:** Support Power On, Outage, and Low Voltage/Fluctuating statuses — implemented and locally verified.
- [x] **OUT-04:** Include an estimated duration or notes in a power status report — implemented and locally verified.
- [x] **OUT-05:** Include a timestamp in a power status report — implemented and locally verified.
- [x] **OUT-06:** Search and filter reports by area, status, and recency — implemented and locally verified.

Phase B3 implementation status: OUT-01 through OUT-06 are implemented in the
backend with isolated validation, repository, service, controller, route, and
automated test coverage. Student-run automated, Thunder Client, and PostgreSQL
verification was completed on 2026-12-20. No examination marks are claimed.

### Section 3: Community Advisories, Tips & Verification — 15 marks

- [x] **COM-01:** Confirm/upvote recent reports in the user's area — implemented and locally verified.
- [x] **COM-02:** Provide educational safety and energy-saving tips — implemented and locally verified.
- [x] **COM-03:** Allow filtering helpful guides — implemented and locally verified.
- [x] **COM-04:** Allow users to bookmark helpful guides — implemented and locally verified.
- [x] **COM-05:** Display a summary of recent reports for the user's area — implemented and locally verified.

Phase B3 implementation status: COM-01 and COM-05 are implemented through
transaction-safe community confirmations and profile-scoped 24-hour summaries.
Student-run automated, Thunder Client, and PostgreSQL verification was completed
on 2026-12-20. COM-02 through COM-04 are outside the Phase B3 scope and remain
unverified at the end of Phase B3.

Phase B4 implementation status: COM-02 through COM-04 are implemented through
the public published-tip feed, category/search filtering, authenticated
bookmark retrieval, transaction-safe bookmark creation, and authenticated
bookmark deletion. Isolated validator, route, service, and repository tests
were added using injected database doubles. Student-executed automated, HTTP,
and PostgreSQL verification completed on 2026-12-20; no examination marks are
claimed.

Phase B4 student verification record: `npm test` passed 82 tests with 0
failures and 0 skipped; `npm audit` reported 0 vulnerabilities; and
`git diff --check` reported no errors. Student HTTP checks covered public
Battery search, missing-auth `401`, bookmark creation `201`, duplicate `409`,
user-scoped bookmark retrieval, empty bookmark retrieval for another user,
bookmark removal `204` with an empty body, repeated removal `404`, and an empty
post-removal list. PostgreSQL checks confirmed zero remaining bookmarks for
user 1/tip 1, the original tip remained published, and nine published tips
across five categories with counts BACKUP_POWER (2), BATTERY_CARE (2),
ENERGY_SAVING (2), OUTAGE_PLANNING (1), and SAFETY (2). These are
student-executed results and do not claim frontend integration, deployment, or
examination marks.

Deferred non-blocking review findings: the isolated B4 tests assert SQL
predicates and parameter forwarding rather than executing real PostgreSQL
search semantics; direct two-user deletion-isolation coverage could be more
explicit; and list-query failure-path tests could assert rollback/release
cleanup. The supplied student HTTP and PostgreSQL evidence covers the key
runtime behaviors, and no code change is required for these test-depth
improvements.

### Section 4: Admin Moderation & Insights — 15 marks

- [x] **ADM-01:** Restrict administrative actions to the admin role — implemented and locally verified.
- [x] **ADM-02:** Allow admins to verify outage reports — implemented and locally verified.
- [x] **ADM-03:** Allow admins to remove false or spam reports — implemented and locally verified.
- [x] **ADM-04:** Allow admins to publish official safety advisories — implemented and locally verified.
- [x] **ADM-05:** Allow admins to edit official safety advisories — implemented and locally verified.
- [x] **ADM-06:** Display total reports — implemented and locally verified.
- [x] **ADM-07:** Display active outage areas — implemented and locally verified.
- [x] **ADM-08:** Display registered users — implemented and locally verified.

Phase B5 implementation status: ADM-01 through ADM-08 are implemented through
database-backed administrator authorization, transactional outage moderation,
official advisory management, and fixed-window dashboard metrics. I completed
local verification on 2026-12-20 and final production manual verification on
2026-12-21. No examination marks are claimed.

Phase B5 student verification record: the student reported `npm test`: 92
passed, 0 failed, and 0 skipped; `npm audit`: 0 vulnerabilities; and
`git diff --check`: no errors. The student reported that exactly ten expected
B5 files changed. A dedicated administrator test account was registered as a
regular user, account ID 4 was promoted through a controlled PostgreSQL update,
and Jason and Ama retained regular-user roles. Administrator login returned the
current admin role.

Student-reported HTTP checks covered unauthenticated administrative metrics
(`401`), regular-user administrative metrics (`403`), administrator metrics
(`200`), initial metrics of one report, one active outage area, and three users,
administrative outage listing, report verification (`200`), preserved community
confirmation count, soft removal (`204` with zero response bytes), an empty
public outage feed after removal, administrative `includeRemoved=true`
visibility of the removed report with its verification and confirmation data,
post-removal metrics of zero reports and zero active outage areas with three
users and a fixed 24-hour window, official advisory creation (`201`),
unpublished administrative listing, zero public search results before
publication, partial editing and publication (`200`), preservation of the
original category and official status, preserved creation time, advanced update
time, one published official advisory with a valid publication timestamp, and
an empty unpublished administrative listing after publication.

Student-reported PostgreSQL checks confirmed that report ID 1 remained
physically stored after soft deletion, had both verification and removal audit
timestamps, had administrator ID 4 in both audit-user fields, and retained one
community confirmation. Official advisory ID 10 retained the updated title
`Household Outage Preparedness Checklist`, category `OUTAGE_PLANNING`,
`is_official=true`, `is_published=true`, `author_id=4`, and populated
publication/update timestamps. Final student-reported totals were three
registered users, one stored report, zero visible reports, ten published tips,
and one official tip.

These are student-executed backend verification results, not Codex-executed
tests. Frontend integration details and examination-mark status remain separate
records; the final production deployment evidence is recorded above.

Deferred non-blocking Phase B5 review findings: the automated B5 repository
tests use mocked pools and SQL-shape assertions rather than a live PostgreSQL
concurrency test for competing moderation operations or a data-driven test of
the latest-report-per-area metric rule. The student evidence does not enumerate
forged/stale-admin-claim checks for every endpoint or every invalid-input case;
the shared database-backed middleware and allowlisted validators cover those
paths statically. These are test-depth improvements, not implementation
blockers.

## Additional Technical Requirements

- [x] **TECH-01:** Provide a Node.js and Express.js backend.
- [x] **TECH-02:** Use PostgreSQL with the `pg` package for database access. Phase B1 verification confirmed the PostgreSQL 17 service, dedicated database/user, connection health check, migration runner, and safety-tip seed workflow.
- [x] **TECH-03:** Implement JWT authentication — implemented and locally verified.
- [x] **TECH-04:** Hash passwords using native bcrypt (cost factor 12) — implemented and locally verified.
- [x] **TECH-05:** Provide an HTML, CSS, and vanilla JavaScript frontend — implemented and production-manually verified on 2026-12-21.
- [x] **TECH-06:** Maintain separate GitHub repositories for the backend and frontend — verified against the recorded repositories and synchronized `origin/main` state before documentation branches were created.
- [x] **TECH-07:** Deploy the backend and database on Render — production health and database connectivity returned HTTP 200 on 2026-12-21.
- [x] **TECH-08:** Deploy the frontend on GitHub Pages — production browser checks passed on 2026-12-21.
- [x] **TECH-09:** Maintain README documentation for the B0 backend foundation and future deployment guidance.
- [x] **TECH-10:** Maintain an AI accountability and attribution log with student-executed verification results.

## Implementation Decisions

This section records decisions made during implementation. It is intentionally separate from the examination and additional technical requirements. Each decision should be documented with its rationale and manually verified where applicable.

- [ ] **DEC-01:** Record the chosen backend module and folder structure.
- [x] **DEC-01:** Record the chosen backend module and folder structure. Phase B3 follows the existing CommonJS repository/service/controller/validator/router structure.
- [x] **DEC-02:** Record the API resource and endpoint structure. Phase B3 adds `POST /api/outages`, `GET /api/outages`, `POST /api/outages/:id/confirm`, and `GET /api/outages/summary`; Phase B4 adds the public tips feed and authenticated bookmark retrieval, creation, and deletion under `/api/tips`.
- [x] **DEC-03:** Record the database schema and relationship decisions. The Phase B1 schema defines users, outage reports, confirmations, safety tips, bookmarks, foreign keys, validation constraints, soft deletion, and query indexes; the student verified the migration and seed behavior manually.
- [x] **DEC-04:** Record authentication, authorization, validation, and error-handling decisions. Documented in `AI_LOG.md` and locally verified.
- [x] **DEC-05:** Record deployment, CORS, and environment-variable configuration decisions. CORS origins were normalized and production environment validation was strengthened following code review.
- [x] **DEC-06:** Record important implementation trade-offs and any code requiring manual verification. Nodemon was removed after `npm audit` identified two moderate dependency vulnerabilities and was replaced with Node.js 24 built-in watch mode. Thunder Client was selected instead of Postman for manual API testing, consistent with the lecturer's teaching.

## Final Submission Verification Record — 2026-12-21

I personally completed the final production browser and terminal checks on
2026-12-21. Production health returned HTTP `200` with `status: ok` and
`database: connected`. The permitted GitHub Pages origin returned HTTP `200`
with the correct CORS header, while a disallowed origin returned HTTP `403`.

Production manual verification passed for registration, login, profile editing,
report submission, feed filtering, community confirmation, duplicate
confirmation prevention, area summaries, safety-tip filtering, bookmarks,
account isolation, administrator authorization, dashboard metrics, report
verification and removal, and advisory creation, editing, publication, and
unpublication. The demonstration report used a fictional area and was
explicitly labelled as simulated academic testing.

Final production dataset:

- 3 registered users.
- 0 public outage reports.
- 0 active outage areas.
- 9 published safety tips.
- 10 total administrator tips/advisories.
- 1 unpublished advisory.
- 1 removed demonstration report retained in history.
- Resident One has 0 bookmarks; Resident Two has 1.

Final terminal results:

- Backend main commit: `3a20ad1`.
- Frontend main commit: `617fd13`.
- Backend: 92/92 automated tests passed.
- Frontend: 54/54 automated tests passed.
- Backend `npm audit`: 0 reported vulnerabilities.
- Frontend static checker: passed across 19 JavaScript modules.
- Both repositories were clean and synchronized with `origin/main` before the documentation branches were created.

These results distinguish passed local automated tests from passed production
manual checks. They do not claim that every adversarial, concurrent, browser,
or deployment scenario has been tested, and they do not claim unrestricted
production readiness.

Remaining limitations include production proxy-aware rate-limit verification:
the exact Render proxy topology must be confirmed before selecting a non-zero
`TRUST_PROXY_HOPS` value. The project also has no full automated
cross-repository end-to-end suite, and parts of the backend test suite use
mocked database repositories. Additional concurrency, failure-path, browser,
and hosting scenarios remain outside the recorded verification.

## Phase B0 Verification Record

- `npm test`: 16 tests passed, 0 failed.
- Environment configuration tests: 6/6 passed.
- HTTP and middleware tests: 10/10 passed.
- `npm audit`: 0 known vulnerabilities.
- Local server startup: successful.
- cURL health endpoint: HTTP 200.
- Thunder Client health endpoint: HTTP 200.
- bcrypt hashing and password comparison: successful.

These results were executed and verified by the student. They do not complete or claim marks for examination sections, database integration, authentication, frontend work, or deployment.

## Phase B2 Part A automated verification record

Phase B2 Part A adds isolated authentication and configuration tests using an in-memory query double; no PostgreSQL records are created, deleted, or modified by the test suite. The tests cover registration, login for user/admin accounts, normalization, password hashing, validation, duplicate conflicts, client role rejection, safe serialization, JWT failure modes, HS256 allowlisting, database-backed role authorization, and rate limiting. Test results from the current implementation are recorded in `AI_LOG.md`; these automated tests do not replace student-executed PostgreSQL integration and manual HTTP testing.

## Phase B2 Part B implementation record

Phase B2 Part B adds `/api/profiles/me` GET and PATCH routes with JWT protection, safe timestamped profile serialization, fixed-field partial updates, schema-aligned validation, and isolated mocked-database tests. The final student-executed verification is recorded in `AI_LOG.md`.

## Phase B2 Final Verification Record

- Dated 2026-12-20: native bcrypt verified; 62 automated tests passed with 0 failures; `npm audit` reported 0 vulnerabilities; and `git diff --check` reported no issues.
- All 10 Thunder Client checks passed, including registration, login, invalid login, profile retrieval/update, unauthorized access, and immutable-role protection.
- PostgreSQL verification confirmed one matching test account, role `user`, persisted profile updates, bcrypt format/length 60/cost 12, preserved `created_at`, and advanced `updated_at`.
- Post-correction smoke tests passed for successful login, invalid login, authenticated profile retrieval, and persisted profile details. All six approved code-review findings were addressed.
- The correct Render `TRUST_PROXY_HOPS` value remains a deployment-stage task and must be selected only after the deployed proxy topology is verified.

This record confirms backend implementation and local verification only. It does not claim examination marks or complete the student's personal reflection. Frontend integration and deployment remain required for end-to-end examination completion.

## Phase B3 Implementation Record

- Dated 2026-12-20: implemented outage submission, public filtering/pagination, community confirmations, and authenticated recent-area summaries without changing the applied migration or adding dependencies.
- The implementation uses parameterized SQL, normalized area comparisons, server/database timestamps, soft-deletion filters, derived confirmation counts, independent administrative verification status, and a transaction with row locking for confirmation eligibility and insertion.
- Isolated automated coverage was added in `tests/gridwatch-outages.test.js` for canonical statuses, validation, pagination/filter parsing, protected/public route behavior, confirmation commit/rollback cleanup, duplicate protection structure, and summary limit/override handling.
- Student verification dated 2026-12-20 recorded 70 automated tests passed with zero failures, zero `npm audit` vulnerabilities, and no `git diff --check` issues. Thunder Client verified submission, public feed and filtering, reporter serialization, self-confirmation rejection, same-area registration, successful and duplicate confirmation behavior, accurate 24-hour area summary data, and `PENDING` administrative verification. Direct PostgreSQL verification confirmed report ID 1, its reporter, Accra/East Legon location, `OUTAGE` status, 120-minute duration, server timestamp, null verification/removal timestamps, and exactly one confirmation by distinct user ID 3.
- Independent static review found no blocking Phase B3 correctness or security issues. Deferred non-blocking improvements are pagination metadata consistency across separate count/page queries and expanded repository coverage for filtering, summary aggregates, and concurrent confirmations. These improvements have not been implemented.

## Phase B1 Database Verification Record

- PostgreSQL 17 service started successfully.
- Dedicated GridWatch database and database user were created.
- The private `.env` file is excluded by `.gitignore`.
- The student executed `npm test`: 27 tests passed, 0 failed.
- Thunder Client health check returned HTTP 200 with the database connected.
- Initial migration successfully created six tables, including `schema_migrations`.
- A second migration execution skipped the already-applied migration.
- Initial seed inserted nine educational guides.
- A second seed execution inserted zero duplicates.
- SQL queries confirmed nine published, non-official guides across five categories.

These Phase B1 results are database verification evidence only. No examination feature section or examination mark is claimed here.
