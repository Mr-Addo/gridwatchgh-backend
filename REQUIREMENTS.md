# GridWatch GH Requirements

**Project:** GridWatch GH  
**Full name:** Community Power Outage Log & Backup Planner  
**Context:** Level 300 Computer Science Web Technologies examination project at Academic City University, Ghana.  
**Total marks:** 60

## Progress Summary

- [ ] **Verified examination requirement sections:** no examination marks are awarded or claimed in this document
- [x] Phase B0 foundation, Phase B1 database, and Phase B2 backend authentication/profile requirements are implemented and locally verified.

> Backend completion is distinct from end-to-end examination completion. Frontend integration and deployment evidence remain required; no examination marks are claimed here.

## Examination Requirements

### Section 1: Accounts & Location Profiles — 15 marks

- [x] **ACC-01:** User registration — implemented and locally verified.
- [x] **ACC-02:** User login — implemented and locally verified.
- [x] **ACC-03:** Set city and suburb/neighborhood — implemented and locally verified.
- [x] **ACC-04:** Set preferred backup power setup — implemented and locally verified.
- [x] **ACC-05:** Edit user profile details — implemented and locally verified.

### Section 2: Outage & Power Status Feed — 15 marks

- [ ] **OUT-01:** Submit power status reports.
- [ ] **OUT-02:** Include the area/neighborhood in a power status report.
- [ ] **OUT-03:** Support Power On, Outage, and Low Voltage/Fluctuating statuses.
- [ ] **OUT-04:** Include an estimated duration or notes in a power status report.
- [ ] **OUT-05:** Include a timestamp in a power status report.
- [ ] **OUT-06:** Search and filter reports by area, status, and recency.

### Section 3: Community Advisories, Tips & Verification — 15 marks

- [ ] **COM-01:** Confirm/upvote recent reports in the user's area.
- [ ] **COM-02:** Provide educational safety and energy-saving tips.
- [ ] **COM-03:** Allow filtering helpful guides.
- [ ] **COM-04:** Allow users to bookmark helpful guides.
- [ ] **COM-05:** Display a summary of recent reports for the user's area.

### Section 4: Admin Moderation & Insights — 15 marks

- [ ] **ADM-01:** Restrict administrative actions to the admin role.
- [ ] **ADM-02:** Allow admins to verify outage reports.
- [ ] **ADM-03:** Allow admins to remove false or spam reports.
- [ ] **ADM-04:** Allow admins to publish official safety advisories.
- [ ] **ADM-05:** Allow admins to edit official safety advisories.
- [ ] **ADM-06:** Display total reports.
- [ ] **ADM-07:** Display active outage areas.
- [ ] **ADM-08:** Display registered users.

## Additional Technical Requirements

- [x] **TECH-01:** Provide a Node.js and Express.js backend.
- [x] **TECH-02:** Use PostgreSQL with the `pg` package for database access. Phase B1 verification confirmed the PostgreSQL 17 service, dedicated database/user, connection health check, migration runner, and safety-tip seed workflow.
- [x] **TECH-03:** Implement JWT authentication — implemented and locally verified.
- [x] **TECH-04:** Hash passwords using native bcrypt (cost factor 12) — implemented and locally verified.
- [ ] **TECH-05:** Provide an HTML, CSS, and vanilla JavaScript frontend.
- [ ] **TECH-06:** Maintain separate GitHub repositories for the backend and frontend.
- [ ] **TECH-07:** Deploy the backend and database on Render.
- [ ] **TECH-08:** Deploy the frontend on GitHub Pages.
- [x] **TECH-09:** Maintain README documentation for the B0 backend foundation and future deployment guidance.
- [x] **TECH-10:** Maintain an AI accountability and attribution log with student-executed verification results.

## Implementation Decisions

This section records decisions made during implementation. It is intentionally separate from the examination and additional technical requirements. Each decision should be documented with its rationale and manually verified where applicable.

- [ ] **DEC-01:** Record the chosen backend module and folder structure.
- [ ] **DEC-02:** Record the API resource and endpoint structure.
- [x] **DEC-03:** Record the database schema and relationship decisions. The Phase B1 schema defines users, outage reports, confirmations, safety tips, bookmarks, foreign keys, validation constraints, soft deletion, and query indexes; the student verified the migration and seed behavior manually.
- [x] **DEC-04:** Record authentication, authorization, validation, and error-handling decisions. Documented in `AI_LOG.md` and locally verified.
- [x] **DEC-05:** Record deployment, CORS, and environment-variable configuration decisions. CORS origins were normalized and production environment validation was strengthened following code review.
- [x] **DEC-06:** Record important implementation trade-offs and any code requiring manual verification. Nodemon was removed after `npm audit` identified two moderate dependency vulnerabilities and was replaced with Node.js 24 built-in watch mode. Thunder Client was selected instead of Postman for manual API testing, consistent with the lecturer's teaching.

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
