# Deploy to Cloudflare

The app runs on [Cloudflare Containers](https://developers.cloudflare.com/containers/). A small Worker sits in front of the container.

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| W[Worker: src/index.ts]
  W --> C[App container: the production Docker image]
  C --> PG[(PostgreSQL, for example Neon)]
  C --> R2[(Private R2 bucket)]
  U -->|signed PUT / GET, 5 min| R2
  CRON[Cron Trigger, every 5 min] --> W
  W -->|POST /api/internal/jobs| C
```

- The Worker replaces `X-Forwarded-For` with the client IP that Cloudflare saw. Sign-in rate limits use this value.
- The Worker passes its variables and secrets to the container as environment variables.
- The Cron Trigger calls `/api/internal/jobs` inside the container with the `JOBS_SECRET` bearer token. The job auto-submits expired quiz attempts and sends deadline reminders.
- Cloudflare does not host PostgreSQL. Use a managed provider, for example [Neon](https://neon.tech).

## What you need

- A Cloudflare account on the Workers Paid plan. Containers need it.
- A PostgreSQL 15+ database. Use a connection string with `sslmode=require`.
- A GitHub repository with this code. The workflow `.github/workflows/deploy-cloudflare.yml` deploys after CI passes on `main`. You can also start it by hand from the Actions tab.

## One-time setup

1. **Create the R2 bucket.** In the Cloudflare dashboard, go to R2 and create a bucket named `intern-training-files`. Leave public access off. The workflow also creates it when it is missing.
2. **Create an R2 API token for the app.** In R2, select "Manage API tokens". Create a token with "Object Read & Write" for this bucket only. Keep the Access Key ID and the Secret Access Key.
3. **Create a Cloudflare API token for the deploy.** Start from the "Edit Cloudflare Workers" template. Add "Workers R2 Storage: Edit" and "Containers: Edit" (account level).
4. **Find your workers.dev URL.** In Workers & Pages, find your `workers.dev` subdomain. The app URL is `https://intern-training-platform.<subdomain>.workers.dev`. Use your own domain instead if you attach one.
5. **Add GitHub secrets and variables.** In the repository, go to Settings, then Environments, and create an environment named `production`. Add these values there.

| Kind | Name | Value |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | The deploy token from step 3. |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID. |
| Secret | `DATABASE_URL` | The PostgreSQL connection string. |
| Secret | `BETTER_AUTH_SECRET` | 32+ random characters: `openssl rand -base64 48`. |
| Secret | `JOBS_SECRET` | 32+ random characters: `openssl rand -base64 48`. |
| Secret | `R2_ACCESS_KEY_ID` | From step 2. |
| Secret | `R2_SECRET_ACCESS_KEY` | From step 2. |
| Variable | `APP_URL` | The URL from step 4, starting with `https://`. |
| Variable | `R2_BUCKET` | Optional. Default `intern-training-files`. |

## What the workflow does

1. It stops with a clear error when a secret or variable is missing or too short.
2. It applies the database migrations (`npm run db:deploy`).
3. It seeds roles and permissions with `NODE_ENV=production`. It never creates demo users in production.
4. It creates the R2 bucket when missing and sets the CORS rule: `GET` and `PUT` from `APP_URL`, header `Content-Type`.
5. It runs `wrangler deploy`. Wrangler builds the Docker image, pushes it to the Cloudflare registry and deploys the Worker and the container. The secrets go in through a temporary file that the step deletes.
6. It waits until `APP_URL/api/health` returns `200`.

## Create the first administrator

Run this once after the first deploy, from your computer, with the production database URL:

```bash
DATABASE_URL="postgresql://..." APP_URL="https://intern-training-platform.<subdomain>.workers.dev" \
  npm run admin:create -- --org "Acme Corp" --slug acme --name "Jane Admin" --email jane@acme.com
```

The script prints a one-time invitation link. Open it and set a password. The administrator then invites the other users from the app.

## Deploy by hand

From your computer, with Docker running:

```bash
cd deploy/cloudflare
npm ci
npx wrangler login
npx wrangler secret bulk secrets.json   # DATABASE_URL, BETTER_AUTH_SECRET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, JOBS_SECRET
npx wrangler deploy --var "APP_URL:https://..." --var "S3_ENDPOINT:https://<account-id>.r2.cloudflarestorage.com"
```

Delete `secrets.json` after use. Never commit it.

## Settings in wrangler.jsonc

| Setting | Default | Notes |
|---|---|---|
| `instance_type` | `basic` (1/4 vCPU, 1 GiB) | Raise it for more traffic. |
| `max_instances` | `3` | The most containers Cloudflare may run. |
| `CONTAINER_INSTANCES` | `1` | How many containers the Worker spreads requests across. Keep it at or below `max_instances`. |
| `sleepAfter` (in `src/index.ts`) | `30m` | The container stops after 30 minutes without requests. The next request starts it again, which takes some seconds. |
| `EMAIL_DRIVER` | `console` | Emails go to the container logs. Add a provider adapter before you rely on email. |

## Logs

```bash
cd deploy/cloudflare
npx wrangler tail
```

Workers observability is on. Container logs show in the Cloudflare dashboard under Workers & Pages, then Containers.
