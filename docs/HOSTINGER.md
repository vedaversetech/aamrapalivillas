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

# Optional: these can also be typed in Society office → Payment gateway (recommended)
RAZORPAY_KEY_ID=rzp_live_…
RAZORPAY_KEY_SECRET=…
RAZORPAY_WEBHOOK_SECRET=…

# Encrypts the gateway secrets stored in MySQL — set once in production
APP_SECRET=some-long-random-string

RESEND_API_KEY=re_…
EMAIL_FROM="Aamrapali Resi-Com <maintenance@aamrapalivillas.org.in>"
CRON_SECRET=some-long-random-string

# Optional: set to "off" to stop the sign-in location lookup (see Security below).
GEO_LOOKUP=on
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

---

## Security: active sessions and sign-in locations

Every sign-in stores the device name (parsed from the user agent), the IP address and — when the IP is public — an
approximate city/state/country with city-level coordinates.

* Owners see this at **Sign-in activity** (`/security`): live dot on the current device, revoke, block, sign out all
  other devices, the last ten sign-in attempts and a small map of the most recent one.
* The office sees every signed-in device for the whole society at **Society office → Active sessions**
  (`/admin/sessions`) and can revoke or block any of them.
* **Revoke** deletes that session. **Block** deletes it *and* remembers the browser, so its next sign-in is refused
  until it is unblocked from the owner's Security page. Every action is written to the audit trail with the actor name.

Location lookup sends only the IP address to a public, key-less geolocation registry (`ipwho.is` by default).
Private and loopback addresses are never looked up, coordinates are rounded to ~1 km, and setting `GEO_LOOKUP=off`
(or `GEO_LOOKUP_URL` to your own instance) keeps every request on your server.

Sessions live in the `sessions` table and sign-in history in `login_events`; both are created automatically the first
time the app talks to the database. JSON API clients are told apart from browsers by reading `X-Forwarded-For` —
make sure your host forwards it (Hostinger, Vercel and Cloudflare all do).

---

## Payment gateway (Razorpay) from the admin panel

You no longer need to redeploy to change keys. Sign in as an admin and open **Society office → Payment gateway**
(`/admin/gateway`):

1. Paste the **Key ID** and **Key Secret** from Razorpay → *Account & Settings → API Keys*.
2. Optionally paste the **webhook secret** (Razorpay → *Settings → Webhooks → Add new webhook*, URL
   `https://aamrapalivillas.org.in/api/webhooks/razorpay`, event `payment.captured`).
3. Press **Save & activate**. The portal calls Razorpay with the keys before switching payments on, so a typo can
   never break the pay screen.

What is stored: `gateway_config` holds the key id in clear (it is public — it is sent to the browser to open the
checkout) and the two secrets encrypted with AES-256-GCM using `APP_SECRET`. The secrets are never returned to any
browser; the panel only ever shows a masked preview such as `rzp_test•••••••••••G5ag`.

Other actions in the same screen:

| Action | What happens |
| --- | --- |
| **Test connection** | `GET /v1/payments?count=1` — proves the keys work without creating anything |
| Toggle **Accept online payments** off | Pay screen falls back to the "not live yet" notice; records are untouched |
| **Disconnect Razorpay** | Deletes the stored keys (audit-logged). Ledger history stays |
| `razorpay` in `/api/health` | `true` only when keys exist **and** the switch is on |

Start with `rzp_test_…` keys (the checkout shows a *Test mode* badge on the receipt card) and a ₹1 payment; live keys
unlock on Razorpay once your website (`aamrapalivillas.org.in`) passes their verification.
