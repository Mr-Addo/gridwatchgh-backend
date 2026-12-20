# GridWatch GH AI Accountability and Attribution Log

This log records AI assistance used during development of the GridWatch GH Web Technologies examination project. It does not replace student review, testing, verification, or attribution required by the examination.

## 1. AI Tools Used

- **ChatGPT:** Project planning, technical guidance, requirements review, and API architecture review.
- **OpenAI Codex:** Project documentation, code scaffolding, debugging, testing assistance, and code review.

The exact model identifiers for the AI interactions recorded below were not captured. No model name is inferred beyond the tool names stated above.

## 2. AI Usage Log

| Date | Development phase | AI tool and model | Task or assistance provided | Student modifications and verification | Verification status |
|---|---|---|---|---|---|
| 2026-12-20 | Project planning | OpenAI Codex (model ID not recorded) | Helped establish the GridWatch GH project documentation workflow and development boundaries. | No student modification or verification is evidenced in this log. | Pending student review. |
| 2026-12-20 | Project documentation | OpenAI Codex (model ID not recorded) | Created `AGENTS.md` with project context, technology stack, development standards, security requirements, Git workflow, testing/documentation standards, and AI accountability guidance. | The file was created through AI assistance. No separate student modification or verification is evidenced in this log. | Pending student review and verification. |
| 2026-12-20 | Requirements analysis | OpenAI Codex (model ID not recorded) | Created `REQUIREMENTS.md` from the examination brief, including requirement IDs, unchecked task boxes, separate technical requirements, implementation decisions, and a 0/60 progress summary. | The file was created through AI assistance. No separate student modification or verification is evidenced in this log. | Pending student review and verification. |
| 2026-12-20 | API architecture | OpenAI Codex (model ID not recorded) | Designed and refined `API_CONTRACT.md` for the REST endpoints, response envelopes, authentication, validation, business rules, assumptions, and manual verification checklist. | The file was created and refined through AI assistance. No separate student modification or verification is evidenced in this log; no application tests were run for the contract document. | Pending student review, implementation, and verification. |
| 2026-12-20 | B0 backend foundation | OpenAI Codex (model ID not recorded) | Implemented the Express app/server foundation, environment validation, exact-origin CORS, Helmet, health route, centralized errors, `.env.example`, and Supertest health tests. | The student verified local server startup, the cURL health endpoint, and the Thunder Client health endpoint. Both health checks returned HTTP 200. | Verified by the student. |
| 2026-12-20 | B0 code review corrections | OpenAI Codex (model ID not recorded) | Reviewed the B0 implementation and corrected CORS origin normalization, strict `NODE_ENV` validation, production CORS configuration validation, focused environment and middleware tests, README deployment guidance, and accountability notes. Retained `express-rate-limit` for planned Phase B2 authentication rate limiting. | Student-executed verification recorded: `npm test` passed 16 tests with 0 failures; environment configuration passed 6/6 tests; HTTP and middleware tests passed 10/10 tests; `npm audit` reported 0 known vulnerabilities; bcrypt hashing and password comparison succeeded. | Verified by the student. |
| 2026-12-20 | Phase B1 PostgreSQL connectivity and schema | OpenAI Codex (model ID not recorded) | Implemented the shared `pg` connection pool, safe parameterized query helper, `SELECT 1` connectivity check, graceful pool shutdown, runtime `DATABASE_URL` validation, database-aware health endpoint, the normalized PostgreSQL schema migration, a transactional migration runner with `schema_migrations` tracking, README migration/design documentation, and this accountability entry. No authentication, deployment, or Git operations were performed. | The student verified that PostgreSQL 17 started, the dedicated database and user were created, `.env` is ignored, 27 automated tests passed with 0 failures, and `GET /api/health` returned HTTP 200 with the database connected. The student also verified that the initial migration created six tables and that the second migration execution skipped the applied migration. | Verified by the student. |
| 2026-12-20 | Phase B1 educational tip seed data | OpenAI Codex (model ID not recorded) | Created nine repeatable educational guides for electrical safety, energy conservation, backup power, battery care, and outage planning; implemented the parameterized transactional seed script; added the `npm run seed` command; documented seed behavior; and recorded this accountability entry. No users, admin accounts, outage reports, authentication, deployment, or Git operations were performed. | The student verified that the initial seed inserted nine guides, the second seed inserted zero duplicates, and SQL queries confirmed nine published, non-official guides across five categories. | Verified by the student. |
| 2026-12-20 | Phase B1 approved code review corrections | OpenAI Codex (model ID not recorded) | Added a transaction-level advisory lock to the safety-tip seed, added guarded SIGINT/SIGTERM server shutdown with HTTP draining and PostgreSQL pool cleanup, and created mocked migration and seed tests for ordering, repeatability, rollback, locking, and cleanup. The applied schema migration was not changed. | The student-provided evidence remains: PostgreSQL 17, migration and seed behavior, health HTTP 200, and `npm test` 27/27 passed with 0 failures. Codex separately ran the new mocked tests (5/5) and the existing database-wrapper/environment tests (16/16); no live database script was executed. | Student verification recorded; focused automated checks run by Codex. |

No unrecorded student contribution, test result, or manual verification is claimed by this log.

## 3. Verification Notes

- The B0 code review identified CORS origin canonicalization and fail-closed production environment validation as corrective items.
- Student verification confirmed `npm test`: 16 passed and 0 failed, comprising 6/6 environment-configuration tests and 10/10 HTTP and middleware tests.
- Student verification confirmed `npm audit`: 0 known vulnerabilities, successful local server startup, HTTP 200 from the cURL health check, HTTP 200 from the Thunder Client health check, and successful bcrypt hashing and password comparison.
- Nodemon was removed after `npm audit` identified two moderate vulnerabilities in its dependency tree. Node.js 24 built-in watch mode replaced it.
- Thunder Client was selected instead of Postman for manual API testing, consistent with the lecturer's teaching.
- CORS origins were normalized and production environment validation was strengthened following the code review.
- Codex ran the focused mocked Phase B1 migration and seed tests: 5 passed and 0 failed. The existing database-wrapper and environment tests also passed 16/16. The health test suite could not bind a local listener in the sandbox (`EPERM`); the student-provided 27/27 result remains the verified full-suite result.
- No authentication flow, deployment, commit, push, merge, or release action was performed as part of this phase.

## 4. Student Accountability

The student is responsible for understanding, reviewing, testing, and verifying all submitted code and documentation. AI-generated material must be checked against the examination brief, the running application, security requirements, database behavior, and deployment configuration before it is submitted or described as working.

## 5. Personal Reflection

_Placeholder — the student will add a 2–3 sentence reflection after resolving a real bug or making an important design decision. The reflection should describe the problem or decision, the reasoning used, and what was learned._

## 6. Verification Checklist

- [ ] Review all generated code and documentation for correctness and understanding.
- [ ] Test each implemented feature and record actual results and failures.
- [ ] Verify authentication, authorization, input validation, secret handling, and other security requirements.
- [ ] Review Git changes and confirm that only intended files and functionality were changed.
- [ ] Confirm deployment behavior on the intended hosting platforms.
