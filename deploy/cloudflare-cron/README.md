# Scheduled-jobs Worker

A Cloudflare Worker on the free plan. Every 5 minutes it calls `POST /api/internal/jobs` on the app with the `JOBS_SECRET` bearer token. The job auto-submits expired quiz attempts and sends deadline reminders.

The deploy workflow (`.github/workflows/deploy.yml`) deploys it. To deploy it by hand:

```bash
cd deploy/cloudflare-cron
npm ci
npx wrangler login
echo '{"JOBS_SECRET":"<same value as the app>"}' > secrets.json
npx wrangler deploy --var "APP_URL:https://early-careers-academy.onrender.com" --secrets-file secrets.json
rm secrets.json
```

The Worker has no public URL (`workers_dev: false`). A failed call shows as an error in the Worker logs.

The earlier Cloudflare Containers setup needs the Workers Paid plan. It is in Git history, commit `b18b1b1`.
