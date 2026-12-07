# Deployment guide

The application is one stateless Next.js container plus managed services. Nothing is stored on the container disk.

> **Free tier:** for Render + Neon + Cloudflare R2, follow [deploy-free-tier.md](deploy-free-tier.md). It automates the steps below with GitHub Actions and uses a Cloudflare Cron Trigger as the scheduler.

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| LB[Load balancer / reverse proxy]
  LB --> A1[App container 1]
  LB --> A2[App container N]
  A1 & A2 --> PG[(Managed PostgreSQL)]
  A1 & A2 --> S3[(Private S3 / R2 bucket)]
  U -->|signed PUT / GET, 5 min| S3
  C[Scheduler every 5 min] --> T[tools container: npm run jobs:run]
  T --> PG
```

## 1. What you need

| Component | Examples | Notes |
|---|---|---|
| Container runtime | AWS ECS/Fargate, Google Cloud Run, Azure Container Apps, Fly.io, Kubernetes | Any platform that runs a Docker image and injects environment variables. |
| PostgreSQL 15+ | Amazon RDS, Cloud SQL, Neon, Supabase, Azure Database | Turn on automated backups and point-in-time recovery. |
| Object storage | AWS S3, Cloudflare R2, any S3-compatible service | One private bucket. No public policy. |
| Scheduler | ECS scheduled task, Cloud Scheduler + Cloud Run job, Kubernetes CronJob, cron | Runs `npm run jobs:run` every 5 minutes. |
| Secrets store | AWS Secrets Manager, GCP Secret Manager, platform secrets | Inject secrets as environment variables. Never bake them into the image. |

## 2. Environment variables

`src/lib/config/env.ts` validates every variable at startup. A missing or invalid value stops the process with a clear message. See `.env.example` for the full list.

| Variable | Production value |
|---|---|
| `DATABASE_URL` | Pooled connection string. Add `?sslmode=require` when the provider needs TLS. With a transaction pooler (PgBouncer, Supabase pooler), use the pooled URL for the app and a direct URL when you run migrations. |
| `DATABASE_POOL_MAX` | Optional. Connections per app instance, default 10. Keep `instances × DATABASE_POOL_MAX` below the database connection limit. The free-tier deploy sets 25. |
| `BETTER_AUTH_SECRET` | 32+ random characters (`openssl rand -base64 48`). Rotating it signs out every user. |
| `BETTER_AUTH_URL`, `APP_URL` | The public HTTPS origin, for example `https://training.example.com`. Used for cookies, invitation links and the CSRF origin check. |
| `STORAGE_DRIVER` | `s3` (the `local` driver is refused in production). |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Credentials limited to this bucket: `s3:PutObject`, `s3:GetObject`, `s3:HeadObject`, `s3:DeleteObject`. |
| `S3_ENDPOINT` | Leave empty for AWS S3. For R2: `https://<account>.r2.cloudflarestorage.com`. |
| `S3_PUBLIC_ENDPOINT` | Only when browsers reach storage through a different host than the server. |
| `S3_FORCE_PATH_STYLE` | `true` for MinIO or RustFS. `false` for AWS and R2. |
| `SESSION_MAX_AGE_HOURS` | Default 12. |
| `MAX_UPLOAD_MB`, `SIGNED_URL_TTL_SECONDS` | Defaults 25 and 300. |
| `EMAIL_DRIVER` | `console` logs emails. Add a provider adapter before you rely on email (see Known limitations in the README). |
| `LOG_LEVEL` | `info`. |
| `CLIENT_IP_HEADER` | Default `x-forwarded-for` (first entry). Set it to a header that your edge proxy overwrites, for example `true-client-ip` on Render. Rate limits use it. |
| `JOBS_SECRET` | Optional. 32+ random characters. Turns on `POST /api/internal/jobs` (bearer token) for schedulers that call HTTP. Without it, the endpoint returns `404`. |

## 3. Build the images

```bash
docker build --target runner -t registry.example.com/itp/app:$(git rev-parse --short HEAD) .
docker build --target tools  -t registry.example.com/itp/tools:$(git rev-parse --short HEAD) .
```

- `runner` holds the standalone Next.js server, runs as a non-root user, listens on `PORT` (3000) and has a health check on `/api/health`.
- `tools` holds the full dependency tree for migrations, the first-admin script, storage setup and scheduled jobs.

## 4. First deployment

Run these steps in order with the `tools` image and the production environment.

1. Apply migrations:
   ```bash
   npm run db:deploy
   ```
2. Prepare the bucket. The script creates it when missing, blocks public access where the provider supports it, and sets the CORS rule for browser uploads (`PUT` and `GET` from `APP_URL`, header `Content-Type`):
   ```bash
   npm run storage:init
   ```
   If your credentials cannot change bucket settings, set the same CORS rule in the provider console.
3. Seed roles and permissions. With `NODE_ENV=production`, the seed writes only roles and permissions. It never creates demo users:
   ```bash
   NODE_ENV=production npm run db:seed
   ```
4. Create the first administrator. The script prints a one-time link. The administrator opens it and sets a password:
   ```bash
   npm run admin:create -- --org "Acme Corp" --slug acme --name "Jane Admin" --email jane@acme.com
   ```
5. Start the `runner` image behind HTTPS. Check `GET /api/health` returns `200`.
6. Create the scheduled job (every 5 minutes):
   ```bash
   npm run jobs:run
   ```
   The job auto-submits expired quiz attempts and sends deadline reminders about 24 hours before each deadline. Parallel runs are safe: each attempt and reminder is claimed with a conditional update.

## 5. Updates and migrations

1. Build and push both images for the new commit.
2. Run `npm run db:deploy` with the new `tools` image **before** you roll out the new app version.
3. Roll out the `runner` image (rolling or blue-green).

Prisma migrations only move forward. Write each migration so the previous app version still works with the new schema (add columns first, remove them in a later release). To roll back the app, deploy the previous image. To undo a schema change, write a new migration. Restore from backup only as the last option.

## 6. Reverse proxy and network

- Terminate TLS at the load balancer. Redirect HTTP to HTTPS. In production the app sends HSTS and uses `Secure` cookies.
- The proxy must set `X-Forwarded-For`. Sign-in rate limits use the client IP from this header. Do not expose the container directly to the internet, or a client could send its own header.
- Forward the original `Host`. `APP_URL` must match the public origin, or the CSRF check rejects writes.
- Allow request bodies of a few hundred kilobytes. Files go straight to object storage through signed URLs, not through the app.

## 7. Scaling

- The app keeps no state in memory between requests. Sessions, rate-limit counters and job claims live in PostgreSQL. Add containers behind the load balancer to scale out.
- Each container opens a connection pool. Keep `containers × pool size` below the database connection limit, or put a pooler in front of PostgreSQL.
- Indexes follow the main query patterns (see `docs/database.md`). Lists use cursor pagination with a maximum page size of 100.
- Dashboards compute progress with a fixed number of queries per request. For very large organizations, move the cohort analytics into a scheduled summary table (see Known limitations).
- Set `DATABASE_POOL_MAX` (default 10). A load test showed that this pool is the first limit on throughput: 40 connections served 3 to 4 times the requests of 10. See `docs/architecture.md`, section 8, for the numbers and the method.
- The load test ran on a developer machine, not on the production instance. Repeat it against your own instance size before you rely on a capacity number.

## 8. Logging and monitoring

- The app writes one JSON line per event to stdout and stderr: `level`, `time`, `msg` and fields. Collect them with the platform log service.
- Every API error response carries a `requestId`. The same id is in the error log line.
- Alert on: `level=error` lines, `5xx` rate at the load balancer, `/api/health` failures, `jobs.failed` from the scheduler, and database CPU and connection use.
- An error-tracking SDK (for example Sentry) is not included. Add it in `src/lib/logger.ts` (forward `error` events) and in `src/app/(dashboard)/error.tsx`.

## 9. Backup and recovery

| Data | Method | Recovery |
|---|---|---|
| PostgreSQL | Provider automated backups with point-in-time recovery (7–35 days). Add a nightly `pg_dump --format=custom` to separate storage for long-term retention. | Restore to a new instance at a time before the incident, check it, then point `DATABASE_URL` at it. |
| Object storage | Turn on bucket versioning and a lifecycle rule that keeps old versions for 30 days. | Restore the needed object versions. Database rows hold the object keys, so restore the database and bucket to the same point in time. |
| Secrets | Keep them in the secrets store with version history. | Re-inject the previous version. |

Test a restore at least once per quarter. Record how long it takes.

## 10. Security checklist before go-live

- [ ] `BETTER_AUTH_SECRET` is unique, random and stored only in the secrets store.
- [ ] `STORAGE_DRIVER=s3`, the bucket is private, and the credentials can reach only this bucket.
- [ ] The bucket CORS rule allows only `APP_URL`.
- [ ] `APP_URL` and `BETTER_AUTH_URL` use HTTPS.
- [ ] The database requires TLS and is not reachable from the internet.
- [ ] No demo users exist (`NODE_ENV=production` seed).
- [ ] The first administrator signed in through the invitation link and the link is used.
- [ ] Backups and point-in-time recovery are on. A restore was tested.
- [ ] The scheduled job runs and its logs show `jobs.completed`.
- [ ] Log alerts are configured.
