# GridWatch GH REST API Contract

**Project:** GridWatch GH  
**Full name:** Community Power Outage Log & Backup Planner  
**API base path:** `/api`  
**Version:** v1 (implicit in the base path)

This contract defines the REST API for the GridWatch GH backend. It is a design document only; it does not implement routes, database tables, authentication, or deployment configuration.

## Design Principles

- Use RESTful resource names and HTTP methods consistently.
- Use JSON request and response bodies with `Content-Type: application/json` where a body is present.
- Use JWT bearer authentication for protected endpoints.
- Keep controllers, validation, authentication, authorization, and database access separated in the implementation.
- Use parameterized SQL queries through `pg`.
- Generate report timestamps on the server.
- Never return password hashes.

## Common Conventions

### Authentication

Protected requests must include:

```http
Authorization: Bearer <jwt-token>
```

JWTs must contain the authenticated user's identifier and may contain the role (`user` or `admin`) as session information. They must have an expiration time and be verified server-side on every protected request. For administrative access, the server must load and verify the user's current role from the database after validating the JWT; the role claim in the JWT must never be the sole source of authorization. Public registration always creates a regular `user`; clients cannot select or submit an `admin` role.

### Success Response

All responses with a JSON body use this wrapper:

```json
{
  "data": {}
}
```

### Error Response

All error responses with a body use this wrapper:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message"
  }
}
```

Error codes should be stable uppercase identifiers such as `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, and `INTERNAL_ERROR`. Do not include stack traces, SQL text, secrets, or password hashes in responses.

### Common HTTP Status Codes

- `200 OK`: Successful read or update with a response body.
- `201 Created`: A resource or confirmation was created.
- `204 No Content`: Successful deletion or action with no response body.
- `400 Bad Request`: Malformed JSON or invalid request parameters.
- `401 Unauthorized`: Missing, expired, malformed, or invalid JWT.
- `403 Forbidden`: Valid identity without the required role or permission.
- `404 Not Found`: The requested resource does not exist or is not visible.
- `409 Conflict`: Duplicate or conflicting operation.
- `422 Unprocessable Entity`: Well-formed input that fails business validation.
- `503 Service Unavailable`: The service cannot complete a request because a required dependency, such as PostgreSQL during B1 and later, is unavailable.
- `500 Internal Server Error`: Unexpected server failure.

### Identifier, Time, and Pagination Conventions

- Resource `id` values are positive integers in this contract. The implementation may use another stable identifier internally if the API shape remains consistent.
- Timestamps are ISO 8601 UTC strings, for example `2026-12-20T14:30:00.000Z`.
- List endpoints use `page` and `limit` query parameters. Defaults are `page=1` and `limit=20`; `limit` must be between 1 and 100.
- Paginated responses use this shape:

```json
{
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 0,
      "totalPages": 0
    }
  }
}
```

## Canonical Enumerations

### User Roles

- `user`
- `admin`

### Outage Statuses

- `POWER_ON`
- `OUTAGE`
- `LOW_VOLTAGE`

The API must reject other outage status values. Administrative verification is a separate field from the community confirmation count; a report may be confirmed by users without being administratively verified.

### Suggested Tip Categories

The contract does not require a fixed category enumeration. Categories are short, non-empty strings such as `SAFETY`, `ENERGY_SAVING`, or `BACKUP_POWER`. Implementations must normalize category values consistently and validate their length.

## Endpoint Contract

## SYSTEM

### GET `/api/health`

1. **Purpose:** Return a basic server health check during B0. After PostgreSQL integration in B1, also check database connectivity.
2. **Associated requirements:** `TECH-01`, `TECH-02`.
3. **Authentication and role:** Public; no JWT required.
4. **Request parameters/body:** No path parameters, query parameters, or request body.
5. **Example JSON response:** During B0, the response may be:

   ```json
   {
     "data": {
       "status": "ok",
       "service": "gridwatchgh-backend"
     }
   }
   ```
   After PostgreSQL integration in B1, include the connectivity result:

   ```json
   {
     "data": {
       "status": "ok",
       "service": "gridwatchgh-backend",
       "database": "connected"
     }
   }
   ```
6. **Applicable status codes:** `200`, `500`, `503`.
7. **Input validation:** Reject unexpected request bodies if the implementation enforces strict request handling. During B1 and later, return `503 Service Unavailable` with the standard error envelope when the database connectivity check fails. Do not expose database credentials, SQL details, or internal diagnostics.

## AUTHENTICATION

### POST `/api/auth/register`

1. **Purpose:** Create a new regular user account and return an authenticated session token.
2. **Associated requirements:** `ACC-01`, `TECH-03`, `TECH-04`.
3. **Authentication and role:** Public. The server must ignore or reject any submitted `role`; every registration creates role `user`.
4. **Request body:**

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

   `fullName`, `email`, and `password` are required. `city`, `neighborhood`, and `preferredBackupPowerSetup` may be supplied during registration or later through the profile endpoint. The server hashes the password with bcrypt and does not persist or return the plaintext password.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "token": "<jwt-token>",
       "user": {
         "id": 1,
         "fullName": "Ama Mensah",
         "email": "ama@example.com",
         "role": "user",
         "city": "Accra",
         "neighborhood": "Madina",
         "preferredBackupPowerSetup": "Solar inverter"
       }
     }
   }
   ```
6. **Applicable status codes:** `201`, `400`, `409`, `422`, `500`.
7. **Input validation:** Validate required fields, email format, password strength, and string lengths. Normalize email consistently for uniqueness checks. Reject duplicate email addresses with `409`. Do not accept a client-selected role or password hash.

### POST `/api/auth/login`

1. **Purpose:** Authenticate an existing user and issue a JWT bearer token.
2. **Associated requirements:** `ACC-02`, `TECH-03`, `TECH-04`.
3. **Authentication and role:** Public; no JWT required. Both `user` and `admin` accounts may log in.
4. **Request body:**

   ```json
   {
     "email": "ama@example.com",
     "password": "StrongPassword123!"
   }
   ```
5. **Example JSON response:**

   ```json
   {
     "data": {
       "token": "<jwt-token>",
       "user": {
         "id": 1,
         "fullName": "Ama Mensah",
         "email": "ama@example.com",
         "role": "user"
       }
     }
   }
   ```
6. **Applicable status codes:** `200`, `400`, `401`, `422`, `500`.
7. **Input validation:** Require a valid email and non-empty password. Compare the submitted password with the bcrypt hash. Use the same safe `401` response for an unknown email and an incorrect password. Never return the stored hash.

## USER PROFILES

### GET `/api/profiles/me`

1. **Purpose:** Retrieve the authenticated user's own profile.
2. **Associated requirements:** `ACC-03`, `ACC-04`, `ACC-05`.
3. **Authentication and role:** Required; valid JWT for either `user` or `admin`. The user ID comes from the verified token; clients cannot request another user's profile.
4. **Request parameters/body:** No path parameters, query parameters, or request body.
5. **Example JSON response:**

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
6. **Applicable status codes:** `200`, `401`, `404`, `500`.
7. **Input validation:** Validate the token before querying. Select only safe profile columns; never select or serialize `passwordHash`.

### PATCH `/api/profiles/me`

1. **Purpose:** Update editable details for the authenticated user's own profile.
2. **Associated requirements:** `ACC-03`, `ACC-04`, `ACC-05`.
3. **Authentication and role:** Required; valid JWT for either `user` or `admin`. The endpoint may update only the authenticated user's profile.
4. **Request body:** At least one allowed field is required. Email and role are immutable through this endpoint.

   ```json
   {
     "fullName": "Ama Mensah",
     "city": "Accra",
     "neighborhood": "East Legon",
     "preferredBackupPowerSetup": "Portable battery station"
   }
   ```
5. **Example JSON response:**

   ```json
   {
     "data": {
       "id": 1,
       "fullName": "Ama Mensah",
       "email": "ama@example.com",
       "role": "user",
       "city": "Accra",
       "neighborhood": "East Legon",
       "preferredBackupPowerSetup": "Portable battery station",
       "updatedAt": "2026-12-20T15:00:00.000Z"
     }
   }
   ```
6. **Applicable status codes:** `200`, `400`, `401`, `404`, `422`, `500`.
7. **Input validation:** Reject unknown fields, empty patch bodies, invalid string lengths, and non-string values. Trim display strings. Do not permit changes to `id`, `email`, `role`, password hash, or timestamps through this endpoint.

## OUTAGE REPORTING

### GET `/api/outages`

1. **Purpose:** Return a paginated public feed of non-removed power status reports with search and filtering.
2. **Associated requirements:** `OUT-01`, `OUT-02`, `OUT-03`, `OUT-04`, `OUT-05`, `OUT-06`.
3. **Authentication and role:** Public; no JWT required. If an authenticated request is received, it must not change the public visibility rules.
4. **Request parameters/body:** No request body. Supported query parameters:

   - `city`: exact or normalized city filter.
   - `neighborhood`: exact or normalized area/neighborhood filter.
   - `status`: one canonical value: `POWER_ON`, `OUTAGE`, or `LOW_VOLTAGE`.
   - `since`: ISO 8601 timestamp; return reports created at or after this time.
   - `page`: positive integer, default `1`.
   - `limit`: integer from `1` to `100`, default `20`.

   Results are ordered newest first. Removed reports are always excluded from this public feed.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "items": [
         {
           "id": 42,
           "reporter": {
             "id": 7,
             "displayName": "Kojo A."
           },
           "city": "Accra",
           "neighborhood": "Madina",
           "status": "OUTAGE",
           "estimatedDurationMinutes": 120,
           "notes": "Power went off after heavy rain.",
           "reportedAt": "2026-12-20T14:30:00.000Z",
           "communityConfirmationCount": 3,
           "verificationStatus": "VERIFIED"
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
6. **Applicable status codes:** `200`, `400`, `422`, `500`.
7. **Input validation:** Validate all query parameters, including enum membership, ISO timestamp format, positive page values, and the limit range. Parameterize all SQL filters. Never return soft-deleted reports.

### POST `/api/outages`

1. **Purpose:** Submit a new power status report for an area.
2. **Associated requirements:** `OUT-01`, `OUT-02`, `OUT-03`, `OUT-04`, `OUT-05`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`.
4. **Request body:**

   ```json
   {
     "city": "Accra",
     "neighborhood": "Madina",
     "status": "OUTAGE",
     "estimatedDurationMinutes": 120,
     "notes": "Power went off after heavy rain."
   }
   ```

   `city`, `neighborhood`, and `status` are required. At least one of `estimatedDurationMinutes` or non-empty `notes` is required; a request with both absent, or with notes containing only whitespace, must be rejected. The client must not submit `reportedAt`, `reporterId`, `verificationStatus`, `communityConfirmationCount`, or `isRemoved`.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "id": 42,
       "city": "Accra",
       "neighborhood": "Madina",
       "status": "OUTAGE",
       "estimatedDurationMinutes": 120,
       "notes": "Power went off after heavy rain.",
       "reportedAt": "2026-12-20T14:30:00.000Z",
       "communityConfirmationCount": 0,
       "verificationStatus": "PENDING"
     }
   }
   ```
6. **Applicable status codes:** `201`, `400`, `401`, `422`, `500`.
7. **Input validation:** Require non-empty bounded strings for city and neighborhood. Validate status against the canonical values. Require `estimatedDurationMinutes` to be a non-negative integer when supplied. Trim and validate notes as a non-empty bounded string when supplied. Reject the request with `422` when neither a valid `estimatedDurationMinutes` nor non-empty notes is present. Generate `reportedAt` on the server in UTC. Set the initial confirmation count to `0`, verification status to `PENDING`, and removed state to false.

### POST `/api/outages/:id/confirm`

1. **Purpose:** Record one community confirmation/upvote for a recent report.
2. **Associated requirements:** `COM-01`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`. The authenticated account must have a profile city and neighborhood matching the report's area.
4. **Request parameters/body:** `id` is a positive integer path parameter. No request body.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "outageId": 42,
       "confirmed": true,
       "communityConfirmationCount": 4
     }
   }
   ```
6. **Applicable status codes:** `201`, `400`, `401`, `404`, `409`, `422`, `500`.
7. **Input validation:** Validate the positive integer ID. The report must be non-removed and reported within the last 24 hours. The user must be in the same city and neighborhood as the report and must not be the report author. Enforce one confirmation per user per report with a database uniqueness constraint or equivalent transaction-safe check. Return `409` for a duplicate confirmation.

### GET `/api/outages/summary`

1. **Purpose:** Summarize recent power reports for the authenticated user's own area.
2. **Associated requirements:** `COM-05`, `OUT-06`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`. The area is read from the authenticated user's profile; clients cannot substitute another area.
4. **Request parameters/body:** No request body or area override. The fixed summary window is the previous 24 hours. Optional `limit` may be accepted from `1` to `100`, default `20`.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "area": {
         "city": "Accra",
         "neighborhood": "Madina"
       },
       "windowHours": 24,
       "latestStatus": "OUTAGE",
       "latestReportedAt": "2026-12-20T14:30:00.000Z",
       "totalRecentReports": 1,
       "reports": [
         {
           "id": 42,
           "status": "OUTAGE",
           "reportedAt": "2026-12-20T14:30:00.000Z",
           "communityConfirmationCount": 4,
           "verificationStatus": "VERIFIED"
         }
       ],
       "countsByStatus": {
         "POWER_ON": 0,
         "OUTAGE": 1,
         "LOW_VOLTAGE": 0
       }
     }
   }
   ```
6. **Applicable status codes:** `200`, `400`, `401`, `404`, `422`, `500`.
7. **Input validation:** Validate the optional limit and the user's profile area before querying. Use server time to calculate the previous 24-hour window. Derive `latestStatus` and `latestReportedAt` from the most recent non-removed report in that window; return both as `null` when no recent report exists. Set `totalRecentReports` to the count of non-removed reports in that window. Exclude removed reports and parameterize area and time filters.

## SAFETY TIPS AND ADVISORIES

### GET `/api/tips`

1. **Purpose:** Return published safety and energy-saving guides with filtering and search.
2. **Associated requirements:** `COM-02`, `COM-03`.
3. **Authentication and role:** Public; no JWT required. Only published tips are visible on this endpoint.
4. **Request parameters/body:** No request body. Supported query parameters:

   - `category`: category filter, such as `SAFETY` or `ENERGY_SAVING`.
   - `search`: case-insensitive search over title and content.
   - `page`: positive integer, default `1`.
   - `limit`: integer from `1` to `100`, default `20`.

5. **Example JSON response:**

   ```json
   {
     "data": {
       "items": [
         {
           "id": 5,
           "title": "Safe use of backup power",
           "content": "Keep generators outdoors and away from windows.",
           "category": "SAFETY",
         "isOfficial": true,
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
6. **Applicable status codes:** `200`, `400`, `422`, `500`.
7. **Input validation:** Validate pagination values and bounded category/search strings. Escape or safely parameterize search patterns. Do not expose unpublished tips through this public endpoint. `isOfficial` is a server-owned boolean and must be returned as `true` for official advisories and `false` for general educational tips.

### GET `/api/tips/bookmarks`

1. **Purpose:** Return the authenticated user's bookmarked published tips.
2. **Associated requirements:** `COM-04`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`. Results belong only to the authenticated user.
4. **Request parameters/body:** No request body. Supports `page` and `limit` with the common pagination rules.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "items": [
         {
           "id": 5,
           "title": "Safe use of backup power",
           "content": "Keep generators outdoors and away from windows.",
           "category": "SAFETY",
           "isOfficial": true,
           "publishedAt": "2026-12-20T10:00:00.000Z",
           "bookmarkedAt": "2026-12-20T12:00:00.000Z"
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
6. **Applicable status codes:** `200`, `400`, `401`, `500`.
7. **Input validation:** Validate the JWT and pagination values. Scope the query by the authenticated user's ID. Do not return a bookmark for an unpublished or removed tip unless an explicit admin-only contract is added later. Include the server-owned `isOfficial` value from the bookmarked tip.

### POST `/api/tips/:id/bookmark`

1. **Purpose:** Bookmark a published safety or energy-saving tip for the authenticated user.
2. **Associated requirements:** `COM-04`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`.
4. **Request parameters/body:** `id` is a positive integer path parameter. No request body.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "tipId": 5,
       "bookmarked": true,
      "isOfficial": true,
       "bookmarkedAt": "2026-12-20T12:00:00.000Z"
     }
   }
   ```
6. **Applicable status codes:** `201`, `400`, `401`, `404`, `409`, `500`.
7. **Input validation:** Validate the positive integer ID. The tip must exist and be published. Enforce one bookmark per user per tip with a uniqueness constraint or equivalent transaction-safe check. Return `409` if it is already bookmarked.

### DELETE `/api/tips/:id/bookmark`

1. **Purpose:** Remove the authenticated user's bookmark from a tip.
2. **Associated requirements:** `COM-04`.
3. **Authentication and role:** Required; valid JWT for `user` or `admin`.
4. **Request parameters/body:** `id` is a positive integer path parameter. No request body.
5. **Example JSON response:** No response body. A successful request returns `204 No Content`.
6. **Applicable status codes:** `204`, `400`, `401`, `404`, `500`.
7. **Input validation:** Validate the positive integer ID and scope deletion by the authenticated user's ID. Return `404` when the user's bookmark does not exist. A `204` response must not contain JSON.

## ADMINISTRATION

All endpoints in this section require a valid JWT and server-side authorization for the user's current database role to be `admin`. The server must verify the JWT, load the current user record from PostgreSQL, and check its current role on every administrative request. A role claim from a JWT, client-supplied role, URL, or body field must never bypass this authorization check.

### GET `/api/admin/outages`

1. **Purpose:** Provide administrators with a paginated moderation view of outage reports, including reports not shown in the public feed.
2. **Associated requirements:** `ADM-01`, `ADM-02`, `ADM-03`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** No request body. Supports common `page` and `limit`, plus optional `city`, `neighborhood`, `status`, `verificationStatus` (`PENDING` or `VERIFIED`), and `includeRemoved` (`true` or `false`, default `false`).
5. **Example JSON response:**

   ```json
   {
     "data": {
       "items": [
         {
           "id": 42,
           "reporter": {
             "id": 7,
             "displayName": "Kojo A."
           },
           "city": "Accra",
           "neighborhood": "Madina",
           "status": "OUTAGE",
           "notes": "Power went off after heavy rain.",
           "reportedAt": "2026-12-20T14:30:00.000Z",
           "communityConfirmationCount": 4,
           "verificationStatus": "PENDING",
           "removedAt": null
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
6. **Applicable status codes:** `200`, `400`, `401`, `403`, `422`, `500`.
7. **Input validation:** Validate all filters and pagination values. Parameterize SQL. Include removed reports only when `includeRemoved=true`; do not physically delete records.

### PATCH `/api/admin/outages/:id/verify`

1. **Purpose:** Mark a non-removed outage report as administratively verified.
2. **Associated requirements:** `ADM-01`, `ADM-02`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** `id` is a positive integer path parameter. No request body is required; the route action sets `verificationStatus` to `VERIFIED`.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "id": 42,
       "verificationStatus": "VERIFIED",
       "verifiedAt": "2026-12-20T15:00:00.000Z"
     }
   }
   ```
6. **Applicable status codes:** `200`, `400`, `401`, `403`, `404`, `409`, `500`.
7. **Input validation:** Validate the positive integer ID. The report must exist and not be soft-deleted. Verification must be performed server-side and must not alter `communityConfirmationCount`.

### DELETE `/api/admin/outages/:id`

1. **Purpose:** Remove a false or spam outage report from public visibility using soft deletion.
2. **Associated requirements:** `ADM-01`, `ADM-03`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** `id` is a positive integer path parameter. No request body.
5. **Example JSON response:** No response body. A successful request returns `204 No Content`.
6. **Applicable status codes:** `204`, `400`, `401`, `403`, `404`, `409`, `500`.
7. **Input validation:** Validate the positive integer ID. Set a server-generated `removedAt` timestamp and, if needed, `removedBy`; do not physically delete the report. The operation must be idempotent or return `409` for an already removed report. Removed reports must be excluded from all public feeds, confirmations, summaries, and active-area calculations. A `204` response must not contain JSON.

### GET `/api/admin/tips`

1. **Purpose:** List safety tips and guides for administrative moderation, including unpublished tips.
2. **Associated requirements:** `ADM-01`, `ADM-04`, `ADM-05`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** No request body. Supports `category`, `search`, `published` (`true` or `false`), `page`, and `limit`.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "items": [
         {
           "id": 5,
           "title": "Safe use of backup power",
           "content": "Keep generators outdoors and away from windows.",
           "category": "SAFETY",
           "isOfficial": true,
           "isPublished": false,
           "createdAt": "2026-12-20T10:00:00.000Z",
           "updatedAt": "2026-12-20T10:00:00.000Z"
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
6. **Applicable status codes:** `200`, `400`, `401`, `403`, `422`, `500`.
7. **Input validation:** Validate filters, search input, and pagination. Use parameterized queries. Return unpublished content only to authorized admins. Include the server-owned `isOfficial` boolean in each tip representation.

### POST `/api/admin/tips`

1. **Purpose:** Create an official safety or energy-saving guide.
2. **Associated requirements:** `ADM-01`, `ADM-04`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request body:**

   ```json
   {
     "title": "Safe use of backup power",
     "content": "Keep generators outdoors and away from windows.",
     "category": "SAFETY",
     "isPublished": true
   }
   ```

   `title`, `content`, and `category` are required. `isPublished` defaults to `false` when omitted. `isOfficial` must not be accepted from the client; the server sets `isOfficial` to `true` for every advisory created through this admin endpoint.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "id": 5,
       "title": "Safe use of backup power",
       "content": "Keep generators outdoors and away from windows.",
       "category": "SAFETY",
       "isOfficial": true,
       "isPublished": true,
       "createdAt": "2026-12-20T10:00:00.000Z",
       "updatedAt": "2026-12-20T10:00:00.000Z"
     }
   }
   ```
6. **Applicable status codes:** `201`, `400`, `401`, `403`, `422`, `500`.
7. **Input validation:** Require bounded non-empty title, content, and category strings. Validate `isPublished` as a boolean and reject client-supplied `isOfficial`; the server must set it to `true`. Generate timestamps on the server and record the creating admin if audit fields are implemented. Store content safely and do not execute submitted HTML or scripts in the API layer.

### PATCH `/api/admin/tips/:id`

1. **Purpose:** Edit an official tip and optionally publish or unpublish it.
2. **Associated requirements:** `ADM-01`, `ADM-05`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** `id` is a positive integer path parameter. At least one allowed field is required:

   ```json
   {
     "title": "Safe use of backup power at home",
     "content": "Keep generators outdoors, away from windows, and dry.",
     "category": "SAFETY",
     "isPublished": true
   }
   ```

5. **Example JSON response:**

   ```json
   {
     "data": {
       "id": 5,
       "title": "Safe use of backup power at home",
       "content": "Keep generators outdoors, away from windows, and dry.",
       "category": "SAFETY",
       "isOfficial": true,
       "isPublished": true,
       "updatedAt": "2026-12-20T15:00:00.000Z"
     }
   }
   ```
6. **Applicable status codes:** `200`, `400`, `401`, `403`, `404`, `422`, `500`.
7. **Input validation:** Validate the positive integer ID, reject unknown fields and empty patch bodies, validate every supplied field, and generate `updatedAt` on the server. Do not allow clients to change `isOfficial`, the tip ID, or audit ownership fields; an advisory created through an admin endpoint remains `isOfficial: true`.

### GET `/api/admin/metrics`

1. **Purpose:** Provide the admin dashboard metrics required for moderation and project insights.
2. **Associated requirements:** `ADM-01`, `ADM-06`, `ADM-07`, `ADM-08`.
3. **Authentication and role:** Required; valid JWT plus a current database role of `admin`, verified server-side on this request.
4. **Request parameters/body:** No request body or required parameters. The active-area calculation uses the fixed previous 24-hour window. An optional `windowHours` parameter is not part of the base contract so the examination rule remains exactly 24 hours.
5. **Example JSON response:**

   ```json
   {
     "data": {
       "totalReports": 128,
       "activeOutageAreas": [
         {
           "city": "Accra",
           "neighborhood": "Madina"
         },
         {
           "city": "Kumasi",
           "neighborhood": "Asokwa"
         }
       ],
       "activeOutageAreaCount": 2,
       "registeredUsers": 350,
       "windowHours": 24
     }
   }
   ```
6. **Applicable status codes:** `200`, `401`, `403`, `500`.
7. **Input validation:** Verify the user's current database role is `admin` before executing any metrics query. Compute `totalReports` from the agreed report scope, excluding soft-deleted reports unless the project later documents a different administrative definition. `activeOutageAreas` must contain distinct city/neighborhood pairs whose latest non-removed report within 24 hours has status `OUTAGE`; do not classify an area as active merely because it had an older outage followed by a newer `POWER_ON` or `LOW_VOLTAGE` report. Set `activeOutageAreaCount` to the numeric count of entries in `activeOutageAreas`. Use server time and parameterized queries.

## Assumptions

- A user's area is the normalized pair of `city` and `neighborhood`. Matching for confirmations and summaries is based on both fields, not neighborhood text alone.
- Registration may collect profile location and backup setup, but those fields can also be set later through `PATCH /api/profiles/me`.
- Email addresses are unique, case-normalized identifiers. Email changes are outside this simple examination contract.
- All authenticated roles may submit reports and use community features; only `admin` may use administration endpoints.
- The public outage feed is readable without login. Authentication is required for actions tied to a user identity, such as confirmations, summaries, and bookmarks.
- A report is initially `PENDING` for administrative verification. Verification is an administrative state, not a replacement for community confirmation.
- Tips are represented by one resource type with a category string. The contract does not require a separate guide table or a large content-management system.
- `DELETE` on an outage is a soft-delete action. The physical record and its audit information should remain available to admins.
- The backend is the source of truth for timestamps, authorization, recent-report windows, and active-area calculations.
- Database schema names, SQL statements, JWT signing algorithms, token expiry duration, and exact password policy remain implementation details and must use environment-based secrets/configuration.

## Important API Design Decisions

1. **One response envelope:** Every JSON success uses `{ "data": ... }`, and every JSON error uses `{ "error": ... }`, making frontend handling predictable.
2. **Separate confirmation and verification:** `communityConfirmationCount` measures local user agreement, while `verificationStatus` records an admin decision. Neither field changes the other.
3. **Server-owned security fields:** Reporter identity, timestamps, roles, verification state, deletion state, and counters are controlled by the backend rather than accepted from clients.
4. **Profile-scoped community actions:** Confirmation and summary routes use the authenticated profile's area to prevent users from acting on unrelated locations.
5. **Small pagination model:** Outage, tip, bookmark, and admin list endpoints share `page`, `limit`, `items`, and `pagination` to reduce implementation and frontend complexity.
6. **Soft deletion:** Reports are removed from user-facing results without losing moderation history or breaking references to confirmations.
7. **Explicit 204 behavior:** Bookmark removal and outage removal return `204 No Content` with no JSON body because the requested resource/action has completed and no representation is needed.

## Manual Verification Checklist

Before considering this contract implemented, verify each of the following against the running API and update [REQUIREMENTS.md](./REQUIREMENTS.md) only with evidence:

- [ ] Response envelopes match this document for successful JSON responses and errors.
- [ ] JWT expiration and signature verification are enforced server-side, and administrative authorization checks the user's current database role rather than relying exclusively on the JWT role claim.
- [ ] Password hashes and other secrets never appear in responses or logs.
- [ ] All user input and query parameters are validated and all SQL is parameterized.
- [ ] Report timestamps, 24-hour windows, soft deletion, and active-area logic use server-side values.
- [ ] Duplicate confirmations and bookmarks are prevented safely under concurrent requests.
- [ ] `204 No Content` responses contain no JSON body.
