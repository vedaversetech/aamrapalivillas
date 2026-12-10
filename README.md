# Aamrapali Resi-Com · Villa Owners Portal

Aamrapali Resi-Com Villa Owners Co Op Housing Services Society Ltd.

Society maintenance portal — rebuilt as a Next.js 15 app backed by **MySQL** (Hostinger), with **Razorpay** online payments, per-villa logins, an office console and instant live updates.

| | |
| --- | --- |
| Repository | https://github.com/vedaversetech/aamrapalivillas |
| Production URL | https://aamrapalivillas.org.in |
| Hosting | Hostinger (Node.js) + Hostinger MySQL |
| Support / contact | aamrapalivilla@gmail.com |

> Design language: receipt paper — perforated edges, dotted leaders, a rotated verification stamp and a barcode — in the society's own logo green and gold, using the real light/dark logo files.

---

## 1. What changed from the old system

| Before (form + Google Sheet) | Now |
| --- | --- |
| Public form, anyone could type any villa | One login per villa (email **or** any of up to 5 mobile numbers) |
| Owner uploads a screenshot + reads the UTR himself | **Razorpay** takes the money; the months are marked paid automatically |
| Office verifies every entry by hand | Verification only needed for the fallback UPI path |
| Google Sheet + Apps Script triggers | MySQL tables + a daily reminder job |
| One shared mailbox blast | Per-villa email reminders, per-villa receipts |
| No history for the owner | Full payment history, printable receipts, dues calendar |
| — | Festival / special **drives**, shake-to-report issues, parking billing |

---

## 2. Run it locally

```bash
npm install
cp .env.example .env.local     # fill MYSQL_* (see below)
npm run db:init                # creates the tables
npm run db:seed                # 51 villas + logins + 1,294 historic payments
npm run dev                    # http://localhost:3000
```

Without MySQL you can still browse the design: set `NEXT_PUBLIC_DATA_MODE=demo` in `.env.local` and everything runs in the browser with the real history pre-seeded.

Demo/preview accounts (password `amrapali@2026`):

| Role | Login |
| --- | --- |
| Admin — Villa 25 | `admin@amrapali.local` |
| Any other villa | `villa<N>@amrapali.local` (42/1 → `villa42@amrapali.local`) |
| Seed a different password | `SEED_PASSWORD="…" npm run db:seed` |

Scripts:

```bash
npm run dev        # dev server
npm run build      # production build
npm run start      # serve the build (Hostinger uses this)
npm run lint       # eslint
npm test           # vitest
npm run db:init    # create/upgrade tables
npm run db:seed    # villas + logins + historic payments
npm run db:schema  # regenerate database/schema.sql from the code
```

---

## 3. Online payments (Razorpay)

The office sets this up **inside the portal** — no redeploy:

1. Razorpay dashboard → **Account & Settings → API Keys** → generate a **Key ID** + **Key Secret**.
2. Sign in as an admin → **Society office → Payment gateway** (`/admin/gateway`) → paste both → **Save & activate**.
   The keys are stored encrypted (AES-256-GCM, `APP_SECRET`) in the `gateway_config` table and verified with Razorpay
   before payments switch on.
3. Razorpay dashboard → **Settings → Webhooks** → `https://aamrapalivillas.org.in/api/webhooks/razorpay`, event
   **`payment.captured`** → set a secret, then paste the same secret in the gateway screen.

`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` still work as a fallback for preview
deployments, but the admin screen wins whenever it holds a key.

The pay screen (`/pay`) is **gateway-first**: pick the months, check the receipt summary, press **Pay ₹X securely**.
There is no amount box, no transaction-ID box and no screenshot upload for the payer — Razorpay confirms the money,
so the portal creates the receipt itself.

1. `POST /api/razorpay/order` — the server prices the bill itself (maintenance × months + parking), creates the Razorpay
   order and returns it. A tampered browser cannot underpay.
2. Razorpay Checkout collects UPI / card / net banking.
3. `POST /api/razorpay/verify` — HMAC signature check **plus** a fresh `GET /v1/payments/{id}` to confirm the capture and
   amount, then the payment is stored as **verified**, the revision counter is bumped (all open tabs update instantly)
   and a receipt email goes out.
4. The webhook repeats the same insert idempotently, so a closed tab or a lost callback never loses a payment.

**Before the keys are added** the pay screen shows the same summary with an amber *"Online payment is not live yet"*
notice instead of the button — nothing is hidden, nobody is confused about why they cannot pay.

**Offline money (cash / cheque / NEFT)** is recorded by the office, not the owner: **Society office → Payments →
Record entry**, which keeps the UPI/proof fields for auditing.

**Test keys** (`rzp_test_…`) work unchanged — the checkout runs in Razorpay test mode and the receipt card shows a
*Test mode* badge, so you can rehearse the whole flow with test cards and test UPI IDs before going live.

---

## 4. Parking for a second four-wheeler

* Every villa may park **one** four-wheeler free.
* Each extra one adds a fixed monthly charge (`parkingFee`, default ₹500 — editable in **Admin → Settings**).
* **Admin → Villas & owners → Parking** sets how many extra vehicles a villa keeps.
* The pay screen adds parking to the receipt summary: every selected month is `rate + ₹500 × extra vehicles`, and the reference stays the same (`T 25 D 2026`).

Parking changes apply to future payments only; historical receipts are never rewritten.

---

## 5. Rates, arrears and payment years

Three rules keep the money correct even when the society changes prices:

1. **Effective-dated rates.** Every maintenance change is stored with the month it starts
   (`rateHistory`, e.g. `2024-07 → ₹1,000`, `2025-01 → ₹1,200`, `2027-01 → ₹1,500`). A month is
   always billed at the rate that was in force **in that month**, so an unpaid month from 2024
   still costs ₹1,000 even after the amount is raised — nobody is back-charged, and the arrears
   figure in the dashboard, the villas table and the pay screen all agree.
2. **The rate only applies from the month you pick.** Admin → Settings → *Monthly maintenance (new
   rate)* + *Rate applies from*. Saving appends a history entry; earlier pending months keep their
   old price.
3. **Payment years.** Admin → Settings → *Payment years* decides which years a villa may pay for.
   The list starts at 2024 and always includes next year. A year that already has payments on
   record is locked (🔒) and can never be closed — the check runs in the UI **and** on the server.
   One payment covers **one year**: mixing, say, Dec 2026 with Jan 2027 is refused with a clear
   message, so every receipt and reference stays unambiguous.

Pricing each month separately also means the pay screen can show a mixed invoice correctly:
Dec 2026 (₹1,200) + Jan 2027 (₹1,500) = ₹2,700, with a note explaining the rate change.

## 6. Instant, live data

Every write bumps a `revision` counter in the `meta` table. The browser keeps a long-poll open on `/api/live?since=N`; the moment the counter moves, the client re-fetches everything.

Result: the office verifies a payment and the owner's dashboard, dues badge and history update **without a refresh** (typically under a second). Same for new drives, settings changes, role changes and new issue reports.

All lists show skeleton placeholders while fetching, and every submit button shows a spinner with a disabled state, so nothing ever feels stuck.

---

## 7. What each role can do

| | Owner | Co-ordinator | Manager | Admin |
| --- | :-: | :-: | :-: | :-: |
| Own payments, receipts, profile | ✅ | ✅ | ✅ | ✅ |
| Verify payments, reply to reports | — | ✅ | ✅ | ✅ |
| Ledger, villas & parking, drives | — | — | ✅ | ✅ |
| See all active sessions, revoke or block a device | own | all | all | all |
| Roles, society settings, owner names | — | — | — | ✅ |

Admin is also a villa owner (Villa 25) — there is no second account to maintain. Owner names and villa numbers are read-only for owners.

**Owner pages:** `/dashboard` · `/pay` · `/payments` · `/receipt/[id]` · `/drives` · `/reports` · `/security` · `/profile`
**Office pages:** `/admin` · `/admin/payments` · `/admin/villas` · `/admin/users` · `/admin/sessions` · `/admin/drives` · `/admin/reports` · `/admin/settings` · `/admin/import`

---

## 7b. Sign-in activity

Each sign-in records the device (`Mobile` / `Tablet` / `Desktop`), browser, OS, IP address and — for public IPs — an
approximate city with coordinates.

* `/security` lists every device signed in to the account with a pulsing dot on the current one, a confirmation
  dialog before revoking or blocking, "sign out all other devices", the last ten sign-in attempts (including refused
  ones) and a small OpenStreetMap preview of the most recent location.
* `/admin/sessions` is the same view for the whole society, grouped by villa, with revoke/block for the office.
* Blocking remembers the browser fingerprint, so that device is refused at the next sign-in until it is unblocked.
* Location lookup can be disabled with `GEO_LOOKUP=off`; private IPs are never sent anywhere.

---

## 8. Architecture

```
src/
  app/
    (auth)/login · forgot-password · reset-password
    (app)/…                       owner pages + /admin console
    api/rpc                       authenticated actions (the only write path)
    api/live                      long-poll revision feed (instant updates)
    api/razorpay/{config,order,verify}
    api/webhooks/razorpay         gateway safety net
    api/uploads                   payment proof images (fallback path)
    api/cron/reminders            daily reminder job
    api/health                   deploy probe: mode · MySQL · Razorpay
  lib/
    billing.ts                   effective-dated rates + parking maths
    server/db.ts                  MySQL pool + schema bootstrap
    server/schema.ts              table definitions (source of truth)
    server/store.ts               every query, in one place
    server/auth.ts                scrypt hashing + HttpOnly session cookies
    server/razorpay.ts            order API, signature checks
    backend-mysql.ts              browser client for /api/rpc
    backend-demo.ts               browser-only preview backend
    billing.ts                    maintenance + parking maths
    domain.ts                     ledger maths, grids, summaries
    migrate.ts                    spreadsheet import + dedupe
  components/…                    UI (shell, gates, shake-to-report, sheets)
  data/                           villas.json · seed-payments.json
database/schema.sql               ready-to-import schema for phpMyAdmin
scripts/                          db-init · db-seed · write-schema
docs/HOSTINGER.md                 step-by-step deployment guide
```

**Tables:** `users` · `villas` · `sessions` · `password_resets` · `payments` · `drives` · `reports` · `audit` · `settings` · `meta`.
Sessions are HttpOnly cookies (7-day sliding); passwords are scrypt hashes; the browser never sees another villa's data because every query is scoped server-side.

`NEXT_PUBLIC_DATA_MODE` chooses the layer: `mysql` (production), `demo` (browser preview), `firebase` (legacy adapter, kept for reference).

---

## 9. Emails

`src/lib/email.ts` renders receipt-styled mail with the real logo:

| Mail | Trigger |
| --- | --- |
| Payment successful + receipt link | Razorpay verify / webhook |
| Maintenance reminder | `GET /api/cron/reminders` (daily) |
| Password reset link | "Forgot password" |

Set `RESEND_API_KEY` and `EMAIL_FROM`. Free Resend tier (3,000/month) is far more than 51 villas need. Without a key, mails are logged instead of sent, so nothing breaks in testing.

Daily reminder on Hostinger: hPanel → **Advanced → Cron Jobs**

```
0 6 * * *  curl -s "https://aamrapalivillas.org.in/api/cron/reminders?secret=YOUR_CRON_SECRET"
```

---

## 10. Migrating the old spreadsheet

`/admin/import` (admin only) is a three-step, idempotent import:

1. Google Sheets → **File → Download → Comma-separated values (.csv)** from *Form Entry*.
2. Drop the file — you get a **dry run**: *Ready to import* / *Already on record* / *Needs fixing*.
3. Review, then **Import now**. Re-running the same file is safe.

Notes from the real data: the ledger starts **July 2024**; the rate was ₹1,000 in 2024 and ₹1,200 from 2025; villa **51** is **42/1**; two source rows are genuine duplicates and are skipped.

---

## 11. Payment reference format

| Paid for | Reference |
| --- | --- |
| Villa 25, Dec 2026 | `T 25 D 2026` |
| Villa 25, all of 2026 | `T 25 JFMAMJJASOND 2026` |
| Villa 16, Oct + Nov 2026 | `T 16 ON 2026` |
| Villa 16, Dec 2025 + Jan 2026 | `T 16 D 2025 J 2026` |

Month letters are `J F M A M J J A S O N D`. The leading letter is the **Reference prefix** in Settings (`T` for Triplex). It appears as the Razorpay note, on receipts and in the emails.

---

## 12. Deploying

Full runbook: **[docs/DEPLOY.md](docs/DEPLOY.md)** (Hostinger Node.js app + Hostinger MySQL, DNS, first admin,
Razorpay, cron, checklist). Short version:

* **Hostinger (the live site):** [docs/HOSTINGER.md](docs/HOSTINGER.md) — Node.js app, MySQL, env vars, cron, SSL, logo/favicon checks.
* **Vercel:** still works (the repo is already connected). `vercel.json` registers the daily cron; add the same environment variables and set `NEXT_PUBLIC_APP_URL`.

After any deploy:

```bash
curl -s https://aamrapalivillas.org.in/api/health
# {"ok":true,"mode":"mysql","mysqlConfigured":true,"razorpay":true,"database":{"connected":true,…}}
```

---

## 13. Known limits / next steps

* Razorpay settles to the society's bank account on its own cycle — the portal records the payment, it does not move money.
* Payment proof uploads (fallback path) are written to `public/uploads` on disk; back that folder up with the database.
* One login per villa. A second family member can be added later by extending the roles model (`users` already supports several mobile numbers).
* `robots.txt` disallows indexing — this is a private portal.

---

Designed & maintained by [vedaverse.tech](https://vedaverse.tech).
