# AGENTS.md

## Project

- Project: GridWatch GH
- Full name: Community Power Outage Log & Backup Planner
- Context: Level 300 Computer Science Web Technologies examination project at Academic City University, Ghana.

## 1. TECHNOLOGY STACK

- Node.js 24
- Express.js
- PostgreSQL 17
- node-postgres (`pg`)
- JWT authentication
- bcrypt password hashing
- RESTful API architecture
- Render deployment
- CORS integration with GitHub Pages

## 2. DEVELOPMENT STANDARDS

- Use CommonJS consistently.
- Write clean, modular and maintainable code.
- Apply separation of concerns.
- Use project-specific filenames prefixed with `gridwatch`.
- Keep the implementation appropriate for a Level 300 Computer Science student.
- Avoid unnecessary dependencies and overengineering.

## 3. SECURITY REQUIREMENTS

- Never hardcode credentials or secrets.
- Use environment variables for sensitive configuration.
- Use parameterized SQL queries.
- Validate all user input.
- Hash passwords using bcrypt.
- Implement JWT expiration and verification.
- Enforce role-based authorization on the backend.
- Never expose password hashes in API responses.

## 4. GIT WORKFLOW

- Work on one feature block at a time.
- Respect the currently active feature branch.
- Do not modify unrelated functionality.
- Do not commit, push, merge or deploy without my approval.
- Follow Conventional Commits when suggesting commit messages.

## 5. TESTING AND DOCUMENTATION

- Test every implemented feature.
- Report actual test results and failures.
- Explain important implementation decisions.
- Maintain `REQUIREMENTS.md`, `API_CONTRACT.md` and `AI_LOG.md` as development progresses.
- Never claim untested functionality works.

## 6. AI ACCOUNTABILITY

- Act as a development assistant and mentor.
- Explain generated code and architectural decisions.
- Highlight code that requires manual verification.
- Support brainstorming, boilerplate scaffolding, debugging and code review.
- Do not fabricate test results or accountability records.
