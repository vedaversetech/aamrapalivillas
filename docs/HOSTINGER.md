# Deploying to Hostinger

The app is a standard Next.js 15 server app backed by MySQL, so it runs on any
Hostinger plan that gives you **Node.js** (VPS, or a Business/Cloud plan with the
Node.js app feature) plus a **MySQL** database.

> If your plan only offers *Web Hosting → Node.js app*, ask support to enable
> Node **20 or newer** — the portal uses the Node runtime for MySQL and Razorpay.

---

## 1. Create the database (hPanel)

1. hPanel → **Databases → MySQL Databases → Create new**.
2. Note the three values it generates — Hostinger prefixes them with your account id:
   * database: `u123456_aamrapali`
   * user: `u123456_society`
   * password: the generated one
   * host: `localhost`
3. Open **phpMyAdmin** for that database → **SQL** tab → paste the contents of
   [`database/schema.sql`](../database/schema.sql) → **Go**.

   (Or skip phpMyAdmin and run `npm run db:init` after step 4 — both are identical.)

## 2. Upload the code

**Option A — Git (recommended)**

hPanel → **Advanced → GIT** (or SSH):

```bash
git clone https://github.com/vedaversetech/aamrapalivillas.git
cd aamrapalivillas
```

**Option B — SSH / File manager**

Upload the project (without `node_modules` and `.next`), then `cd` into it.

## 3. Environment variables

Create `.env.local` next to `package.json` (copy `.env.example` and edit):

```ini
NEXT_PUBLIC_DATA_MODE=mysql
NEXT_PUBLIC_APP_URL=https://aamrapalivillas.org.in

MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=u123456_aamrapali
MYSQL_USER=u123456_society
MYSQL_PASSWORD=…

RAZORPAY_KEY_ID=rzp_live_…
RAZORPAY_KEY_SECRET=…
RAZORPAY_WEBHOOK_SECRET=…

RESEND_API_KEY=re_…
EMAIL_FROM="Aamrapali Resi-Com <maintenance@aamrapalivillas.org.in>"
CRON_SECRET=some-long-random-string
```

`NEXT_PUBLIC_*` values are baked in at build time — rebuild after changing them.

## 4. Install, seed, build, run

```bash
npm ci
npm run db:init          # tables (skip if you imported schema.sql in phpMyAdmin)
npm run db:seed          # 51 villas, one login each, 1,294 historic payments
npm run build
npm run start -- -p $PORT
```

`npm run db:seed` prints the password it used (`SEED_PASSWORD`, default
`amrapali@2026`). Ask every villa to change it from **Profile** after first login,
or set a strong `SEED_PASSWORD` before seeding.

### Keeping it alive

Either use hPanel's **Node.js app** panel (set start command `npm run start`), or
keep a process manager running over SSH:

```bash
npm install -g pm2
pm2 start "npm run start" --name aamrapali
pm2 save && pm2 startup
```

## 5. Domain + SSL

1. hPanel → **Domains** → point `aamrapalivillas.org.in` (and `www`) at the app.
2. hPanel → **Security → SSL** → install the free certificate, then force HTTPS.
3. Vercel's copy of the site can stay as a staging preview, or delete it once the
   Hostinger site is healthy.

## 6. Razorpay webhook

Razorpay dashboard → **Settings → Webhooks → Add new**:

| Field | Value |
| --- | --- |
| URL | `https://aamrapalivillas.org.in/api/webhooks/razorpay` |
| Secret | same string as `RAZORPAY_WEBHOOK_SECRET` |
| Active events | `payment.captured` |

## 7. Daily reminders (cron)

hPanel → **Advanced → Cron Jobs → Create**:

```
0 6 * * *  curl -s "https://aamrapalivillas.org.in/api/cron/reminders?secret=YOUR_CRON_SECRET"
```

## 8. Verify

```bash
curl -s https://aamrapalivillas.org.in/api/health
```

Expected:

```json
{ "ok": true, "mode": "mysql", "mysqlConfigured": true, "razorpay": true,
  "database": { "connected": true, "revision": 12 } }
```

If `database.connected` is false, the credentials in `.env.local` are wrong or the
MySQL user is not attached to that database.

## 9. Backups

* **Database:** hPanel → Databases → *Backup* (or `mysqldump -u … -p … > backup.sql`).
* **Uploads:** the `public/uploads/` folder (only used by the fallback UPI-proof path).
* **Code:** the GitHub repository.

## 10. Updating the live site

```bash
git pull
npm ci
npm run build
pm2 restart aamrapali     # or restart the Node.js app from hPanel
```

New releases that touch the schema are safe: `npm run db:init` only creates what is
missing (`CREATE TABLE IF NOT EXISTS`), and no destructive migration is generated.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `/api/health` → `mode: demo` | `NEXT_PUBLIC_DATA_MODE` missing or not rebuilt |
| `Registration is not allowed` on order | Razorpay keys are test/live mismatched, or KYC pending |
| "Online payment is not set up correctly" | Wrong `RAZORPAY_KEY_ID`/`SECRET` (Razorpay returns 401) |
| Login works, data empty | Seeded the wrong database — check `MYSQL_DATABASE` |
| Webhook 401 | `RAZORPAY_WEBHOOK_SECRET` differs from the dashboard |
| Reminders not sending | `RESEND_API_KEY` missing (mails are logged, not sent) |
| Photos 404 after redeploy | `public/uploads` was not preserved — restore the folder |
