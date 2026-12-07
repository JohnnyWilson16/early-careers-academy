# Architecture

## 1. Repository inspection (Phase 1)

The project started from an empty workspace. No existing code, database, design system, or deployment setup existed.
The foundation was created with `create-next-app@16.5.0`.

Verified package versions (npm registry, 2026-12-05):

| Concern | Package | Version | Notes |
|---|---|---|---|
| Framework | next | 16.5.0 | App Router. `middleware.ts` is now `proxy.ts`. |
| UI runtime | react / react-dom | 19.3.1 | |
| Language | typescript | 5.x, `strict: true` | |
| Styling | tailwindcss | 4.3.3 | CSS-first config in `globals.css`. |
| UI primitives | radix-ui | 1.x | shadcn/ui components are written into `src/components/ui`. |
| Forms | react-hook-form + @hookform/resolvers | 7.92 / 7.0 | |
| Validation | zod | 4.x | Shared by client and server. |
| ORM | prisma + @prisma/client + @prisma/adapter-pg | 7.10.1 | Prisma 8 is still a release candidate. Prisma 7 needs a driver adapter and `prisma.config.ts`. |
| Database | PostgreSQL | 16 | |
| Auth | better-auth | 1.7.29 | See decision D1. |
| Storage | @aws-sdk/client-s3 + s3-request-presigner | 3.x | Works with AWS S3, Cloudflare R2, MinIO. |
| Unit/integration tests | vitest + @testing-library/react | 5.1 / 16.x | |
| E2E tests | @playwright/test | 1.65 | |

## 2. Key decisions

| # | Decision | Reason |
|---|---|---|
| D1 | **Better Auth** instead of Auth.js | Auth.js v5 is still beta (5.0.0-beta.32). Its Credentials provider does not support database sessions. Better Auth is stable, stores revocable sessions in PostgreSQL, hashes passwords (scrypt), has password reset, built-in rate limiting and origin checks, and a Prisma adapter. |
| D2 | **Public sign-up disabled** | `emailAndPassword.disableSignUp = true`. Accounts exist only through invitations. Accepting an invitation creates the credential with Better Auth's own password hasher (`auth.$context.password.hash`) and internal adapter. |
| D3 | **Invited users exist before acceptance** | An invitation creates a `User` row with status `INVITED`. Admins can add the person to a cohort right away (acceptance step 4). Login is refused until the status is `ACTIVE`. |
| D4 | **`cacheComponents` disabled** | Every screen is per-user and permission-dependent. The spec asks to avoid premature caching. Pages render dynamically. |
| D5 | **Pages read via services, mutations go through `/api/v1`** | Server Components call the same service layer as the REST handlers, so there is one authorization path. Client forms call REST endpoints. |
| D6 | **Single `CohortMember` table with a role column** | Interns, trainers and mentors join cohorts the same way. One table, one unique constraint `(cohort, user, role)`. |
| D7 | **Assignments target one cohort** | `Assignment.cohortId` makes ownership, late rules and reviewer scope explicit. A trainer creates one assignment per cohort. |
| D8 | **Submission versions** | Each submission is a new row (`version` + `isLatest`). A partial unique index allows one latest row per intern and assignment. Nothing is overwritten. |
| D9 | **Quiz attempt layout fixed at start** | Shuffled question and option order is stored on the attempt. A refresh shows the same order. |
| D10 | **Lazy expiry + sweep job** | An expired in-progress attempt is finalized on its next read or write. `npm run jobs:run` also finalizes stale attempts and sends deadline reminders. No queue infrastructure on day one. |
| D11 | **Storage driver interface** | `s3` driver for production (S3/R2/MinIO). `local` driver for development and tests stores files on disk and serves them through HMAC-signed, short-lived URLs. |
| D12 | **shadcn/ui source written by hand** | The shadcn registry host is not reachable from the build environment. The components follow the shadcn/ui source (Radix primitives + `cva` + Tailwind) and live in `src/components/ui`. |
| D13 | **Permission gate before body parsing** | `withApi(handler, { permission })` checks the coarse permission before the request body is validated. A caller without the permission gets 403, not validation details. Services still check permissions and resource scope. |
| D14 | **RustFS for local S3** | The `minio/minio` image was not available from Docker Hub in the build environment. RustFS is S3-compatible and runs with two environment variables. Any S3-compatible service works with the same settings. |
| D15 | **First admin through a script** | `npm run admin:create` creates an invited administrator and prints a one-time link. Production never gets a default password. |

## 3. System architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>Server + Client Components]
  end

  subgraph App["Next.js app (stateless, N instances)"]
    Proxy[proxy.ts<br/>optimistic session redirect]
    Pages[App Router pages<br/>role layouts]
    API["/api/v1 Route Handlers<br/>Zod validation, origin check"]
    AuthH["/api/auth/* Better Auth"]
    subgraph Server["src/server"]
      Authz[Authorization layer<br/>permissions + resource policies]
      Svc[Services<br/>business rules, transactions]
      Repo[Repositories / Prisma queries]
      Store[Storage driver]
      Notify[Notification service<br/>+ email adapter]
      Audit[Audit logger]
    end
  end

  DB[(PostgreSQL<br/>source of truth)]
  OBJ[(Private object storage<br/>S3 / R2 / MinIO)]
  Jobs[Scheduled job runner<br/>npm run jobs:run]

  UI --> Proxy --> Pages
  UI --> API
  UI --> AuthH
  UI -. signed URL PUT/GET .-> OBJ
  Pages --> Authz
  API --> Authz --> Svc
  Svc --> Repo --> DB
  Svc --> Store --> OBJ
  Svc --> Notify --> DB
  Svc --> Audit --> DB
  AuthH --> DB
  Jobs --> Svc
```

### Request flow for a protected API call

1. `withApi()` wraps every handler. It rejects cross-origin state-changing requests (CSRF), resolves the session, and loads the actor.
2. The actor is loaded from the database: user, organization, status, role keys, permission keys. Nothing comes from the browser.
3. The handler parses input with a Zod schema.
4. The service calls `requirePermission()` and a resource policy (for example `assertCanEvaluateSubmission`). Policies check organization, cohort assignment and resource state.
5. The service runs the change in a transaction, writes audit records and notifications.
6. Errors are `AppError` subclasses. `withApi()` maps them to a consistent JSON error. Unknown errors are logged with a request id and return a generic 500.

## 4. Modules and responsibilities

| Module | Location | Responsibility |
|---|---|---|
| Auth | `src/lib/auth`, `src/app/api/auth`, `src/server/services/invitation-service.ts` | Login, logout, sessions, password reset, invitation acceptance. |
| Authorization | `src/server/authorization` | Permission checks, resource policies, scope queries (which cohorts, programs, interns a user may see). |
| Users | `src/server/services/user-service.ts` | Invite, list, update, deactivate, role assignment. |
| Cohorts | `cohort-service.ts` | Cohort CRUD, members, trainer and mentor assignment, program assignment. |
| Programs | `program-service.ts` | Programs, modules, ordering, publishing. |
| Materials | `material-service.ts` | Material metadata, upload and download URLs, completion. |
| Quizzes | `quiz-service.ts`, `quiz-attempt-service.ts` | Builder, publishing, attempts, timer, scoring, results. |
| Assignments | `assignment-service.ts` | Builder, publishing, reference files. |
| Submissions | `submission-service.ts` | Versioned submissions, files, late rules. |
| Evaluations | `evaluation-service.ts` | Review queue, grading, feedback, revision requests. |
| Progress | `progress-service.ts` | Completion and performance calculations (see §7). |
| Analytics | `analytics-service.ts` | Dashboards, cohort reports, CSV export. |
| Notifications | `notification-service.ts`, `src/server/email` | In-app notifications, announcements, email adapter. |
| Audit | `audit-service.ts` | Append-only audit log. |
| Storage | `src/server/storage` | S3 and local drivers, signed URLs, file validation. |

UI code lives in `src/app` (routes) and `src/features/*` (feature components). Components never contain business rules. They render data and call the API.

## 5. Role–permission matrix

Permissions are rows in `permissions`, linked to roles by `role_permissions`. The seed script writes this matrix. A permission alone is never enough: each service also applies a resource policy (last column).

| Permission | Admin | Trainer | Mentor | Intern | Resource policy |
|---|:-:|:-:|:-:|:-:|---|
| `users:manage` | ✓ | | | | Same organization. Cannot deactivate self. |
| `users:read` | ✓ | ✓ | ✓ | | Trainer/mentor: only users in their cohorts. |
| `cohorts:manage` | ✓ | | | | Same organization. |
| `cohorts:read` | ✓ | ✓ | ✓ | | Trainer/mentor: only cohorts where they are members. |
| `programs:manage` | ✓ | ✓ | | | Trainer: programs they created or that are assigned to a cohort they train. |
| `programs:assign` | ✓ | | | | Assign programs to cohorts. |
| `learning:access` | | | | ✓ | Program assigned to one of the intern's cohorts. Program and module published, module available. |
| `quizzes:manage` | ✓ | ✓ | | | Same as program. |
| `quizzes:attempt` | | | | ✓ | Quiz published, inside window, attempts left, intern can access the module. |
| `assessments:read` | ✓ | ✓ | ✓ | | Quiz results and submissions inside the user's cohorts. |
| `assignments:manage` | ✓ | ✓ | | | Trainer: must train the target cohort. |
| `assignments:submit` | | | | ✓ | Intern is in the assignment's cohort. Assignment published. Deadline rules. |
| `submissions:evaluate` | ✓ | ✓ | ✓ | | Mentor: member of the assignment's cohort, and the assignment has no named evaluator or names this mentor. Trainer: only when named as evaluator. |
| `progress:read` | ✓ | ✓ | ✓ | | Interns in the user's cohorts. Interns use `/progress/me` only. |
| `analytics:read` | ✓ | ✓ | ✓ | | Scoped to the user's cohorts. Admin: organization. |
| `reports:export` | ✓ | | | | Organization. |
| `announcements:create` | ✓ | ✓ | | | Trainer: only for cohorts they train. |
| `audit:read` | ✓ | | | | Organization. |
| `settings:manage` | ✓ | | | | Organization. |

Every signed-in user may read their own profile, notifications, and announcements for their cohorts.

## 6. Security strategy

| Threat | Control |
|---|---|
| Unauthenticated access | `proxy.ts` redirects page requests without a session cookie. Every handler and page loads the actor from a verified database session. |
| Privilege escalation | Roles and permissions come from the database. Role changes need `users:manage` and are audited. |
| IDOR | Every lookup is scoped by `organizationId` and passed through a policy. Not-visible resources return 404, not 403, to avoid leaking existence. |
| Cross-cohort leaks | Scope helpers in `src/server/authorization/scope.ts` (`staffCohortScope`, `internModuleWhere`, `manageableProgramWhere`, `canEvaluate`, `assertCanViewIntern`) are the only source of cohort visibility. Scope filters are combined with `AND`, never by object spread, so a scope cannot be overwritten by a later key. |
| CSRF | Better Auth checks `Origin` on its routes. `withApi()` rejects non-GET requests whose `Origin` (or `Sec-Fetch-Site`) is not this app. Cookies are `HttpOnly`, `SameSite=Lax`, `Secure` in production. |
| Brute force | Better Auth rate limits sign-in and reset (database storage, shared across instances). `/api/v1` sensitive endpoints use the same `rate_limits` table. |
| Deactivated users | Status checked on every request. Deactivation deletes all sessions. Session creation is refused for non-active users. |
| Quiz integrity | Correct flags never leave the server before the result release rule allows it. Timer, attempts and scoring run on the server. One in-progress attempt per quiz (partial unique index). |
| File uploads | Extension + MIME allow-list, size limit, server-generated object keys, private bucket, signed URLs of 5 minutes, upload confirmation checks the stored object size. |
| XSS | React escapes output. Markdown/text material renders as plain text with preserved line breaks (no HTML injection). External links get `rel="noopener noreferrer"` and must be `https:`. |
| SQL injection | Prisma query builder only. The one raw statement uses tagged templates (parameterized). |
| Secrets | Server-only modules import `server-only`. Only `NEXT_PUBLIC_*` reaches the browser and none hold secrets. `.env` is git-ignored. |
| Error leaks | Generic 500 body with a request id. Details go to structured logs only. |
| Audit | Invitations, role and status changes, cohort membership, program publishing, quiz publishing, evaluations, exports. |

Honest limits: a browser quiz cannot stop a person from using another device or tab. The platform enforces time, attempts and answer secrecy on the server only.

## 7. Progress model

Completion and performance are separate metrics.

**Completion items** for an intern in a module are:

- each published material in the module,
- each published quiz in the module,
- each published assignment in the module that targets one of the intern's cohorts.

An item is complete when:

- material: a `material_progress` row exists,
- quiz: the intern has at least one submitted (or auto-submitted) attempt,
- assignment: the latest submission is `ACCEPTED`.

`module completion % = completed items / total items × 100` (equal weight per item).
`program completion % = completed items / total items across all published, available modules`.
A module with zero items counts as complete only when it has no items, and it does not change the program percentage.

**Performance** is reported separately:

- quiz performance = average of the best attempt percentage per quiz,
- assignment performance = average of `score / maxMarks` over evaluated latest submissions that have a score.

## 8. Scalability

### Design

- Stateless app servers. Sessions, rate limits, files and jobs do not live in process memory, so more instances can run behind a load balancer with no code change.
- Prisma with the `@prisma/adapter-pg` pool. Use a pooler (PgBouncer, Neon, RDS Proxy) for many instances.
- Cursor pagination (`?cursor=&limit=`) on every list endpoint. Max page size 100.
- Indexes follow the real query filters (see `docs/database.md`).
- Each page runs a fixed number of queries. The number does not grow with interns or cohorts. Independent queries run in parallel.
- Background work runs through `POST /api/internal/jobs` (cron Worker) or `npm run jobs:run` (any scheduler).

### Load test (December 2026)

Method: production build on a developer machine, PostgreSQL behind `scripts/latency-relay.mjs` (20 ms each way, so one query costs 40 ms as with a remote database), ApacheBench with a signed-in session. Data: 300 interns in one cohort, 7,300 completion rows, 15,000 notifications.

| Request | Pool of 10 | Pool of 40 |
|---|---|---|
| `GET /api/v1/me` | 28 requests/s | 107 requests/s |
| Intern home page | 7 pages/s | 29 pages/s |
| Admin overview | 7 pages/s | 23 pages/s |

Values are the throughput at 40 concurrent clients. No request failed. With a pool of 10, throughput stopped at 10 clients and the wait grew in a straight line: requests queued for a connection. The connection pool was the first limit, not the CPU. `DATABASE_POOL_MAX` sets it.

Data volume, one request at a time, 3,000 interns in one cohort (72,000 completion rows, 150,000 notifications):

| Page | Time | HTML size |
|---|---|---|
| Admin overview | 614 ms | 39 kB |
| Cohort report | 974 ms | 8.7 MB |
| Cohort detail (members) | 801 ms | 7.5 MB |
| Mentor intern list | 984 ms | 8.2 MB |
| Cohort CSV export | 726 ms | 210 kB |

The queries hold at this size. The pages that list every intern of a cohort do not: their HTML grows by about 2.9 kB for each intern.

These numbers come from a developer machine. They show which limit comes first and how the system scales. They are not a capacity figure for the production instance, which has less CPU.

### Limits, in the order they arrive

| # | Limit | State | Change it when |
|---|---|---|---|
| 1 | Connection pool per instance | Fixed: `DATABASE_POOL_MAX`, 25 in production | Requests wait while CPU is idle. Raise it, within the database connection limit. |
| 2 | One small instance that sleeps (Render free tier) | Open, infrastructure only | The first real cohort starts. Use a paid instance, then add instances. |
| 3 | Per-cohort tables render every intern (cohort report, cohort detail, mentor lists) | Open | A cohort passes about 200 interns (about 600 kB a page). Paginate these tables. |
| 4 | Progress is computed from rows on each request | Open, 614 ms at 3,000 interns | Admin overview passes 1 second. Add the cache named below, or a summary table that a job fills. |
| 5 | Abandoned uploads are never deleted | Open | Storage grows faster than submissions. Add a job that deletes `PENDING` files older than one day. |
| 6 | Email goes to the log | Open | Before password reset is offered to users. Add a provider in `email-adapter.ts`. |

### Caching strategy

- **Inside one request:** React `cache()` shares the signed-in actor, the user's cohort ids and the unread notification count between the layout and the page. This is the only application cache.
- **Browser and CDN:** build assets have hashed names and are cached as immutable. Pages and API responses are `no-store`, because every response depends on the user and the role.
- **Across requests: none, by decision.** Roles, permissions, deactivation, cohort scope, quiz state and submission state must apply on the next request. A cache here would delay a revoked access. For the same reason the session cookie cache of Better Auth stays off.
- **First cache to add (limit 4):** the cohort summary rows of the admin overview. Key: organization id. Lifetime: 60 seconds. Only administrators read it, and it holds no per-user scope. Do not cache the "Needs attention" queue on the same page: it must be current. The load test shows this cache is not needed yet.

## 9. Testing strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | Scoring rules, result release, deadlines, file allow-lists, CSV escaping, Zod schemas. |
| Component | Vitest + React Testing Library (jsdom) | Status badges, login form validation, open-redirect guard. |
| Integration | Vitest against a real PostgreSQL test database | Services with real queries: authorization boundaries, organization isolation, quizzes, assignments, evaluations, progress, invitations. Each file builds its own organization. |
| API RBAC | Playwright request contexts over HTTP | Direct requests to `/api/v1` that bypass the UI, per role, against a production build. |
| End to end | Playwright + Chromium | The 21-step acceptance workflow through the UI, with real S3-compatible storage. |

## 10. MVP implementation plan

1. Phase 1 – docs, schema, migrations.
2. Phase 2 – foundation: config, Prisma client, Better Auth, authorization layer, error handling, API wrapper, seed, UI shell.
3. Phase 3 – invitations, users, roles, cohorts, memberships, admin screens.
4. Phase 4 – programs, modules, materials, storage, completion, intern learning screens.
5. Phase 5 – quizzes: builder, publish, attempts, timer, scoring, results.
6. Phase 6 – assignments, submissions, review queue, evaluations, revisions.
7. Phase 7 – progress, dashboards, analytics, CSV.
8. Phase 8 – full tests, Docker, CI, docs.
