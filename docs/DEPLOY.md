# Deploying the Aamrapali portal

Everything below assumes the code lives in `vedaversetech/aamrapalivillas` and the public URL is
`https://aamrapalivillas.org.in`.

---

## 0. What this app actually needs from a host

| Requirement | Why | Hostinger | Vercel |
| --- | --- | --- | --- |
| **Node.js 20 or 22** (24 works too) | Next.js 15 server routes | ✅ Node.js app in hPanel | ✅ |
| **MySQL 8 / MariaDB 10.4+** | the ledger lives here | ✅ hPanel → Databases | ⚠️ not included |
| **A long-running Node process** | `/api/live` holds a request open for up to **20 s** to push instant updates | ✅ | ⚠️ Hobby kills at 10 s, Pro at 60 s |
| **Writable disk** | issue-report screenshots + legacy proofs go to `public/uploads` | ✅ | ❌ read-only/ephemeral |
| **HTTPS** | secure cookies, Razorpay webhooks (port 443 only) | ✅ free SSL | ✅ |
| **Cron** | monthly reminder emails | ✅ hPanel cron | ✅ vercel.json cron |
| **Static egress IP** | only needed if the DB is remote | ✅ same server | ❌ (needs Enterprise) |

**Recommendation: Hostinger "Node.js app" + Hostinger MySQL, both on the same server.**
The database sits on `localhost`, uploads have a real disk, the 20-second long-poll is fine, and there is no
cross-provider networking to debug. Vercel only makes sense if the database moves to a host that accepts public
connections — see §7.

---

## 1. Push the code

```bash
cd /Users/jayrajrathod/Documents/Website/Amrapali/amrapali-portal
git --no-pager log --oneline -1     # expect 658b7e9 or newer
git push -u origin main
```

If the push is rejected with `Permission ... denied to <user>`, the machine is signed in to the wrong GitHub
account — sign in as **vedaversetech** (VS Code → Accounts) or use a fine-grained PAT:

```bash
git remote set-url origin https://<PAT>@github.com/vedaversetech/aamrapalivillas.git
git push -u origin main
```

---

## 2. Create the database (hostPanel → Databases → MySQL Databases)

1. Database name, e.g. `u123456_aamrapali`; user `u123456_society`; password: generate & **save it**.
2. Note host `localhost` (Hostinger never exposes MySQL to the internet by default — that is good).
3. Import the schema. Two ways:
   - **phpMyAdmin** → select the database → *Import* → upload [`database/schema.sql`](../database/schema.sql) → Go.
   - or from your machine, pointing at the *remote* DB (only if you enable remote access): `MYSQL_HOST=… npm run db:init`.

Everything else (new columns, `gateway_config`, `login_events`, `device_blocks`) is created automatically on the
first request by `ensureSchema()`, so a re-import is never required after an update.

## 3. Seed villas, logins and the 2023→today history

Run once, against the production database. From the project folder:

```bash
MYSQL_HOST=localhost MYSQL_DATABASE=u123456_aamrapali \
MYSQL_USER=u123456_society MYSQL_PASSWORD='…' \
SEED_PASSWORD='ChangeThis#2026' \
SEED_ADMIN_VILLA=25 SEED_ADMIN_EMAIL=aamrapalivilla@gmail.com \
npm run db:seed
```

What it does (idempotent — safe to re-run; it skips rows that already exist):

* 51 villas with their real owner names,
* one login per villa (`villa<number>@amrapali.local`, Villa 42/1 → `villa421@…`), shared password `SEED_PASSWORD`,
* **1,294 historic payments** from `src/data/seed-payments.json` (periods 2022-01 → 2026-12, paid between
  2024-06 and 2026-12), marked `source: migration`.

> ⚠️ Seed *before* inviting owners, and change `SEED_PASSWORD` first. After seeding, owners should sign in and set
> their own password from **Profile → Change password**.

If you would rather run it on the server later, the same command works over SSH in the app directory.

## 4. Create the Node.js app (hPanel → Advanced → Node.js)

| Field | Value |
| --- | --- |
| Node version | **20** or **22** |
| Application root | the folder containing `package.json` |
| Application URL | `aamrapalivillas.org.in` (and `www`) |
| Application startup file | — (use the scripts below) |
| Build command | `npm ci && npm run build` |
| Start command | `npm start` |
| Application startup file | `server.js` — only if the panel insists on one |

`npm start` runs `server.js`, which boots the production server on the port the host assigns
(`$PORT`) and listens on `0.0.0.0` so the reverse proxy can reach it. `npm run start:next`
does the same thing through `next start` if you ever prefer it.

`npm start` runs `next start -p ${PORT:-3000}`, so it binds to whatever `PORT` Hostinger assigns.

### Environment variables (add in hPanel, then restart the app)

```ini
NEXT_PUBLIC_DATA_MODE=mysql
NEXT_PUBLIC_APP_URL=https://aamrapalivillas.org.in

MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=u123456_aamrapali
MYSQL_USER=u123456_society
MYSQL_PASSWORD=…
MYSQL_SSL=false

# Encrypts the Razorpay secrets stored in MySQL (set once, keep it stable)
APP_SECRET=<64 random characters>

# Reminder job + transactional email
CRON_SECRET=<another long random string>
RESEND_API_KEY=re_…
EMAIL_FROM="Aamrapali Resi-Com <maintenance@aamrapalivillas.org.in>"

# Set to off to skip the sign-in location lookup
GEO_LOOKUP=on
```

Generate the two secrets with `openssl rand -hex 32`.

Razorpay keys are **not** needed here — the admin pastes them in **Society office → Payment gateway**.

## 5. DNS + SSL

1. Point `aamrapalivillas.org.in` (A record) and `www` (CNAME) at the Hostinger server IP shown in hPanel.
2. Wait for propagation, then enable the free SSL certificate (hPanel → Security → SSL).
3. Confirm `https://aamrapalivillas.org.in/api/health` returns
   `{"ok":true,"mode":"mysql","database":{"connected":true,…}}`.

## 6. Turn on payments and reminders

1. Sign in as the admin → **Society office → Payment gateway** → paste the Razorpay **Key ID + Key Secret**
   (`rzp_test_…` first) → **Save & activate**. The pay screen immediately shows **Pay ₹X securely**.
2. Razorpay dashboard → **Settings → Webhooks → Add new webhook**:
   * URL `https://aamrapalivillas.org.in/api/webhooks/razorpay`
   * Event `payment.captured`
   * Secret → paste the **same** secret into the portal's gateway screen.
3. Test with one month and a ₹1 payment, then refund/ignore it. Records paid online show `Verified · Razorpay`.
4. hPanel → **Advanced → Cron jobs**, once a day at 09:00:
   ```bash
   curl -s -H "Authorization: Bearer <CRON_SECRET>" https://aamrapalivillas.org.in/api/cron/reminders
   ```
5. When Razorpay verifies the website, swap the two keys for `rzp_live_…` in the same screen — no redeploy.

## 7. Running on Vercel instead

Vercel is the easiest place to *host the app* — no server to administer, HTTPS and previews for free. The catch is
the database: Vercel functions cannot reach a `localhost` MySQL, and each invocation is short-lived.

### 7.1 Decide where MySQL lives (pick one)

| Option | Effort | Notes |
| --- | --- | --- |
| **A. Hostinger MySQL over the internet** | lowest, if allowed | hPanel → Databases → *Remote MySQL* → allow `%` (or Vercel's ranges). Then `MYSQL_HOST` = the server's public host/IP, `MYSQL_SSL=true`. Only do this with a dedicated DB user and a long password — the database becomes reachable from the internet. |
| **B. Managed MySQL elsewhere** | 20 minutes | TiDB Cloud Serverless (free tier, MySQL-compatible), Aiven, Railway… Then nothing is exposed at Hostinger. `MYSQL_SSL=true` usually required. |
| **C. Keep Hostinger hosting for the app** | see §2–§5 | no public DB at all — the more conservative option |

There is **no data migration work** for option A or B: `npm run db:init && npm run db:seed` recreates all 51 villas,
51 logins and the 1,294 historic payments from `src/data/seed-payments.json`.

### 7.2 Import the project

Vercel → **Add New → Project → Import Git Repository** → `vedaversetech/aamrapalivillas` → Framework preset
**Next.js** (auto-detected), root directory **`.`**, build `npm run build`, no start command.

### 7.3 Environment variables (Production **and** Preview)

```ini
NEXT_PUBLIC_DATA_MODE=mysql
NEXT_PUBLIC_APP_URL=https://aamrapalivillas.org.in

MYSQL_HOST=<public MySQL host>
MYSQL_PORT=3306
MYSQL_DATABASE=…
MYSQL_USER=…
MYSQL_PASSWORD=…
MYSQL_SSL=true

APP_SECRET=<openssl rand -hex 32>
CRON_SECRET=<openssl rand -hex 32>

# Vercel kills a request after 10s on Hobby — shorten the live-update poll.
LIVE_WAIT_MS=8000
# No writable disk on Vercel: hide screenshot uploads in the UI.
NEXT_PUBLIC_UPLOADS_DISABLED=true

RESEND_API_KEY=…
EMAIL_FROM="Aamrapali Resi-Com <maintenance@aamrapalivillas.org.in>"
GEO_LOOKUP=on
```

`NEXT_PUBLIC_*` are baked in at build time — set them **before** the first deploy, or redeploy after changing them.

### 7.4 Create the data (run from your Mac, once)

Vercel cannot run the seed scripts, so point them at the public database from your laptop:

```bash
cd amrapali-portal
MYSQL_HOST=<public host> MYSQL_PORT=3306 MYSQL_SSL=true \
MYSQL_DATABASE=… MYSQL_USER=… MYSQL_PASSWORD='…' \
npm run db:init

MYSQL_HOST=<public host> MYSQL_PORT=3306 MYSQL_SSL=true \
MYSQL_DATABASE=… MYSQL_USER=… MYSQL_PASSWORD='…' \
SEED_PASSWORD='…' SEED_ADMIN_EMAIL=aamrapalivilla@gmail.com npm run db:seed
```

### 7.5 Domain

1. Vercel → Project → **Domains → Add** `aamrapalivillas.org.in` and `www.aamrapalivillas.org.in`.
2. Vercel shows the records it wants. In hPanel → **DNS Zone Editor**, replace the existing `A` records for the apex
   and the `CNAME` for `www` with Vercel's values (keep any email/TXT records).
3. Delete or stop the old "Coming soon" website for that domain in hPanel → **Websites**, so it cannot answer instead
   of Vercel. DNS changes propagate in minutes (the old CDN may serve the placeholder for a short while).

### 7.6 Reminders on Vercel

`vercel.json` already schedules `/api/cron/reminders` daily at 04:00 UTC (09:30 IST). Because `CRON_SECRET` is set,
Vercel sends it as `Authorization: Bearer …` automatically — no extra configuration.

### 7.7 What differs from a VPS/Hostinger deploy

* **Screenshot uploads are off** (`NEXT_PUBLIC_UPLOADS_DISABLED=true`): the drive-contribution sheet hides the file
  picker and records the entry with just the transaction ID; issue reports still work because their snapshot is stored
  in MySQL, not on disk.
* **Live updates are slower on Hobby**: the poll window is 8s instead of 20s, so cross-device refresh can take up to
  ~8 s instead of <1 s. Pro’s 60s limit lets you put `LIVE_WAIT_MS=20000` back.
* **Every page render opens a fresh DB connection pool.** Keep the MySQL plan’s `max_connections` in mind if the
  society grows; `MYSQL_POOL_SIZE` (default 6) is per function instance.

## 8. Post-deploy checklist

- [ ] `/api/health` → `ok: true`, `mode: mysql`, `database.connected: true`, `razorpay: true`
- [ ] Admin signs in, **Settings** shows ₹1,200 with the rate history (₹1,000 from Jul 2024)
- [ ] **Villas & owners** lists 51 villas with the real owner names
- [ ] **Payments** shows 1,294 historic rows, filter by year 2024/2025/2026
- [ ] An owner (`villa16@…` style) sees the right dues and can open a receipt
- [ ] Pay screen shows **Pay ₹X securely**; a ₹1 test payment lands as `Verified`
- [ ] Two browsers on the same villa: verify a payment in one, the other updates in ~1 s
- [ ] `/security` shows the device, IP and place for the current session
- [ ] Reminder cron returns `{"ok":true,…}` and an email arrives
- [ ] `https://` padlock valid on `www` and apex

## 9. Updating later

```bash
git pull origin main
npm ci && npm run build       # Hostinger: rebuild from the app panel
# restart the Node app
```

Schema changes apply themselves on the first request. Take a database export (phpMyAdmin → Export) before each
update — it is a single `.sql` file and takes seconds.

## 10. Backups

* **hPanel → Files → Backups** keeps daily copies on most plans — enable it.
* Monthly manual export: phpMyAdmin → select DB → Export → *Quick / SQL* → save with the date in the name.
* `public/uploads` (screenshots) lives on disk — include it in the account backup or copy it occasionally.
