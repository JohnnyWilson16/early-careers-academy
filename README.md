# Intern Training and Assessment Platform

An internal web application where a company trains, mentors and evaluates interns.

- **Administrators** invite users, manage cohorts, assign programs, and read reports and audit logs.
- **Trainers** build programs, modules and materials, and create quizzes and assignments.
- **Mentors** review submissions, give marks and feedback, and follow intern progress.
- **Interns** learn from assigned material, take quizzes, submit work and read feedback.

Every permission is checked on the server. See [docs/architecture.md](docs/architecture.md) for the design, [docs/database.md](docs/database.md) for the schema, [docs/api.md](docs/api.md) for the REST API and [docs/deployment.md](docs/deployment.md) for production.

## Stack

Next.js 16 (App Router, Route Handlers) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui-style components on Radix · React Hook Form · Zod · Prisma 7 · PostgreSQL · Better Auth · S3-compatible storage · Vitest · React Testing Library · Playwright · Docker · GitHub Actions.

## Required software

| Software | Version |
|---|---|
| Node.js | 22 LTS |
| npm | 10+ |
| Docker with Compose | For PostgreSQL and S3-compatible storage. You can also use your own PostgreSQL 15+. |

## Local setup

1. Install dependencies. This also generates the Prisma client.
   ```bash
   npm install
   ```
2. Create your environment file and set the two secrets:
   ```bash
   cp .env.example .env
   openssl rand -base64 48   # paste into BETTER_AUTH_SECRET
   openssl rand -base64 48   # paste into STORAGE_SIGNING_SECRET
   ```
   The defaults use the `local` storage driver. Files go to `.data/uploads` and are served through short-lived signed URLs.
3. Start PostgreSQL (and the S3-compatible store, used by the end-to-end tests):
   ```bash
   docker compose up -d db s3
   ```
   The database container also creates the `itp_test` and `itp_e2e` databases for the test suites.
4. Run the migrations:
   ```bash
   npm run db:deploy        # apply existing migrations
   # npm run db:migrate     # when you change prisma/schema.prisma (creates a new migration)
   ```
5. Seed roles, permissions and demo data:
   ```bash
   npm run db:seed
   ```
6. Start the app:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

### Demo accounts (development only)

The seed creates these accounts only when `NODE_ENV` is not `production`. The password is `Demo-Password-2026`, or the value of `SEED_DEMO_PASSWORD`.

| Role | Email | Notes |
|---|---|---|
| Administrator | `admin@demo.local` | Asha Raman |
| Trainer | `trainer@demo.local` | Trains "AI/ML Interns - December 2026" |
| Mentor | `mentor@demo.local` | Mentors the AI/ML cohort |
| Intern | `intern@demo.local` | AI/ML cohort, with a completed material, a quiz attempt and an evaluated submission |
| Intern | `intern2@demo.local`, `intern3@demo.local` | AI/ML cohort |
| Trainer, mentor, intern | `trainer2@`, `mentor2@`, `intern4@demo.local` | "Web Platform Interns - January 2027", used to check cohort isolation |

### Run everything in Docker

```bash
docker compose up -d db s3
docker compose run --rm tools sh -c "npm run db:deploy && npm run storage:init && npm run db:seed"
docker compose up -d app
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm test` | All Vitest projects: unit, component and integration |
| `npm run test:unit` | Unit and component tests only (no database) |
| `npm run test:integration` | Service tests against the `itp_test` database |
| `npm run test:e2e` | Playwright against a production build (run `npm run build` first) |
| `npm run db:deploy` / `db:migrate` / `db:seed` / `db:reset` | Database tasks |
| `npm run storage:init` | Create the bucket and its CORS rule (S3 driver) |
| `npm run admin:create -- --org ... --slug ... --name ... --email ...` | Create the first administrator in a new environment |
| `npm run jobs:run` | Scheduled job: auto-submit expired quiz attempts, send deadline reminders |

## Tests

```bash
npm run lint && npm run typecheck
npm test                    # needs the itp_test database
npm run build && npm run test:e2e   # needs itp_e2e and the S3 store from docker compose
```

| Suite | Count | What it covers |
|---|---|---|
| Unit (Vitest) | 32 | Scoring, result release, deadlines, file allow-lists, CSV escaping, schemas, client IP header |
| Component (RTL) | 4 | Status badge, login validation, generic login error, open-redirect guard |
| Integration (Vitest + PostgreSQL) | 52 | Authorization and organization isolation, materials, quizzes (time limit, attempts, scoring, hidden answers), assignments (submit, unassigned, history, late rules, max score), evaluations, progress, invitations, jobs endpoint |
| API RBAC (Playwright, HTTP) | 13 | Direct requests that bypass the UI, for every role, plus CSRF, unauthenticated access and the sign-in rate limit |
| End to end (Playwright) | 21 | The full acceptance workflow through the UI, with a real PDF upload to S3-compatible storage |

The test databases are reset on each run. The setup refuses to run against a database whose name does not contain `test` or `e2e`.

Environment overrides: `TEST_DATABASE_URL`, `E2E_DATABASE_URL`, `E2E_S3_ENDPOINT`, `E2E_S3_ACCESS_KEY_ID`, `E2E_S3_SECRET_ACCESS_KEY`, `PLAYWRIGHT_CHROMIUM_PATH` (use a preinstalled Chromium instead of `npx playwright install chromium`).

## Deploy

Short version (details in [docs/deployment.md](docs/deployment.md)):

1. Provision managed PostgreSQL and a private S3 or R2 bucket.
2. Build the `runner` and `tools` images from the `Dockerfile`.
3. With the `tools` image: `npm run db:deploy`, `npm run storage:init`, `NODE_ENV=production npm run db:seed` (roles only), then `npm run admin:create`.
4. Run the `runner` image behind HTTPS with the production environment variables.
5. Schedule `npm run jobs:run` every 5 minutes, or call `POST /api/internal/jobs` with the `JOBS_SECRET` bearer token.

**Free tier:** a ready setup for Render + Neon + Cloudflare R2 is in [docs/deploy-free-tier.md](docs/deploy-free-tier.md). The workflow `.github/workflows/deploy.yml` deploys after CI passes on `main`.

## Project structure

```
prisma/            schema, migrations, RBAC seed, demo seed
src/app/           routes: (auth), (dashboard)/{admin,trainer,mentor,intern}, api/v1
src/components/    ui (shadcn-style), layout, forms, shared
src/features/      feature UI per module (users, cohorts, programs, quizzes, ...)
src/server/        authorization, services, http wrapper, storage, email, jobs, errors
src/lib/           auth, config, database, validation, utils
tests/             unit, component, integration (Vitest)
e2e/               Playwright API RBAC and acceptance workflow
docs/              architecture, database, api, deployment
```

## Known limitations and future work

- **Email delivery.** Only the `console` and `none` email adapters exist. Invitations work without email because the administrator sees the link. Password reset and notification emails need a provider adapter (for example SES, Resend or SMTP) in `src/server/email/email-adapter.ts` before production use.
- **Error tracking.** Logs are structured JSON on stdout. No error-tracking SDK (such as Sentry) is wired in.
- **Load.** The application has not been load tested. Analytics are computed on request with a fixed number of queries. Very large cohorts may need a scheduled summary table.
- **Uploads.** Files are checked by extension, MIME type and size. There is no malware scanning. Uploads that start but never finish stay as `PENDING` rows and objects until someone removes them.
- **Quiz integrity.** The server enforces time, attempts, scoring and answer secrecy. A browser quiz cannot stop a person from using another device or source.
- **Question types.** Single choice and multiple correct answers only.
- **Organizations.** The data model scopes every record by organization. The UI serves one organization per user and has no organization switcher. New organizations are created with `npm run admin:create`.
- **Time zone.** Dates and times show in UTC.
- **Browsers.** End-to-end tests run in Chromium only. Accessibility follows Radix and labelled form controls but has not had a screen-reader audit.
- **Rate limits** use the client IP from `X-Forwarded-For`. The app must run behind a proxy that sets it.
