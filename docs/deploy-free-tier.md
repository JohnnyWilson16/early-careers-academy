# Deploy on free tiers: Render + Neon + Cloudflare R2

This setup costs nothing at low traffic. It uses the same Docker image that passes CI and the end-to-end tests.

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| R[Render free web service: the app's Docker image]
  R --> PG[(Neon PostgreSQL, free)]
  R --> R2[(Private Cloudflare R2 bucket, free)]
  U -->|signed PUT / GET, 5 min| R2
  CRON[Cloudflare Worker, free plan, Cron Trigger every 5 min] -->|POST /api/internal/jobs| R
  GH[GitHub Actions] -->|migrate, seed, env vars, deploy| R
```

| Part | Service | Free-tier limits to know |
|---|---|---|
| App | Render free web service | 512 MB RAM. Sleeps after 15 minutes without traffic, and wakes in about one minute. 750 instance hours per month. Render says free instances are for testing and hobby use, not production. |
| Database | Neon free | The compute pauses when idle and resumes on the next query. |
| Files | Cloudflare R2 | Private bucket. Browsers upload and download with 5-minute signed URLs. |
| Scheduled jobs | Cloudflare Worker, free plan | Calls `POST /api/internal/jobs` every 5 minutes. These calls also keep the app awake, which uses about 744 of the 750 free hours each month. |

## One-time setup

You already have these GitHub secrets and variables in the `production` environment: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `JOBS_SECRET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `APP_URL`, `R2_BUCKET`.

1. **Create the Render service.**
   1. Sign in to [Render](https://render.com) and connect your GitHub account.
   2. Select **New**, then **Web Service**, then the repository `early-careers-academy`.
   3. Set **Language** to `Docker`, **Branch** to `main` and **Instance Type** to `Free`.
   4. Under **Advanced**, set **Health Check Path** to `/api/health` and **Auto-Deploy** to `Off`. GitHub Actions starts each deploy after the migrations.
   5. Select **Create Web Service**. The first deploy fails because the service has no settings yet. This is expected.
2. **Copy two values from Render.**
   - The service URL, for example `https://early-careers-academy.onrender.com`.
   - The service ID. It starts with `srv-` and shows in the browser address bar on the service page.
3. **Create a Render API key.** In Render, open **Account Settings**, then **API Keys**, and create a key.
4. **Update GitHub.** In the repository, open **Settings**, then **Environments**, then `production`:
   - Add secret `RENDER_API_KEY` with the key from step 3.
   - Add secret `RENDER_SERVICE_ID` with the ID from step 2.
   - Change variable `APP_URL` to the Render URL from step 2.
5. **Check the Cloudflare API token.** It needs **Workers Scripts: Edit** and **Workers R2 Storage: Edit**. It no longer needs Containers.
6. **Run the deploy.** In GitHub, open **Actions**, then **Deploy (Render + Neon + R2, free tier)**, then **Run workflow**. After this, every push to `main` deploys when CI passes.

## What the deploy workflow does

1. It stops with a clear error when a secret or variable is missing or too short.
2. It applies the database migrations.
3. It seeds roles and permissions with `NODE_ENV=production`. It never creates demo users in production.
4. It creates the R2 bucket when missing and sets the CORS rule: `GET` and `PUT` from `APP_URL`, header `Content-Type`.
5. It writes the app settings to Render through the Render API. Secret values go through standard input, so they do not show in logs.
6. It deploys the exact commit that passed CI and waits until Render reports `live`.
7. It checks that `APP_URL/api/health` returns `200`.
8. It deploys the scheduled-jobs Worker (`deploy/cloudflare-cron`).

## Create the first administrator

Run this once after the first deploy, from your computer, in the project folder:

```bash
npm ci
DATABASE_URL="<the Neon connection string>" APP_URL="https://early-careers-academy.onrender.com" \
  npm run admin:create -- --org "Your Company" --slug your-company --name "Your Name" --email you@example.com
```

The script prints a one-time invitation link. Open it within 72 hours and set a password. The administrator then invites the other users from the app.

## Client IP and rate limits

Render's edge keeps any `X-Forwarded-For` value that a client sends and adds the real address after it. The deploy sets `CLIENT_IP_HEADER=true-client-ip`, because Render's edge overwrites that header. Sign-in and API rate limits use it.

## Known limits of this setup

- Email goes to the Render logs (`EMAIL_DRIVER=console`). Copy invitation links from the logs, or add an email provider adapter.
- Render free builds are slow. A deploy can take 10 to 15 minutes.
- If the cron Worker stops, the app sleeps after 15 minutes without traffic. The first request after that takes about one minute.
- For production use, move the app to a paid Render instance. No code change is needed.

## Logs

- App: the Render dashboard, **Logs** tab.
- Scheduled jobs: the Cloudflare dashboard, **Workers & Pages**, then `early-careers-academy-cron`, then **Logs**.
