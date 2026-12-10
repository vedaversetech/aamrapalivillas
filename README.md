# Aamrapali Resi-Com · Maintenance Portal

A rebuild of the society maintenance system that currently lives as one Firebase-hosted HTML form plus Google Sheets and Apps Script triggers.

The portal keeps every behaviour you already rely on (self-reported payments, proof screenshot, duplicate checks, reminders) and adds per-villa logins, an office console, festival/special collection drives, printable receipts and a real history for every owner.

> Design language: receipt paper. Warm off-white paper, perforated edges, dotted leaders, a rotated verification stamp and a barcode — in the society's own logo green and gold. Dark mode keeps the same metaphor on "night paper".

---

## 1. Run it in 60 seconds (no backend needed)

```bash
npm install
npm run dev        # http://localhost:3000
```

Out of the box the portal runs in **demo mode**: the data layer is `localStorage`, and it is pre-seeded with your real spreadsheet history — **51 villas, 1,294 imported payment records (Jul 2024 → today), ₹1,000/month in 2024 and ₹1,200/month from 2025** — plus a couple of festival drives and an example issue report.

| Account | Login | Password |
| --- | --- | --- |
| Admin (also a villa owner — Villa 25) | `admin@amrapali.local` | `amrapali@2026` |
| Owner (Villa 17) | `villa17@amrapali.local` | `amrapali@2026` |
| Any other villa | `villa<N>@amrapali.local` (villa 42/1 → `villa42@amrapali.local`) | `amrapali@2026` |

The login screen has **Preview accounts** buttons, so you can jump between owner and office views. `Settings → Reset preview data` restores a clean demo dataset.

Useful scripts:

```bash
npm run dev      # dev server
npm run build    # production build (Vercel runs this)
npm run start    # serve the production build
npm run lint     # eslint
npm test         # vitest (migration parser, dedupe, ledger maths, OCR)
```

---

## 2. What an owner can do

| Area | Route | Highlights |
| --- | --- | --- |
| Overview | `/dashboard` | Outstanding balance, months paid, lifetime, 12-month calendar, recent receipts, drives |
| Pay | `/pay` | Pick months → amount auto-calculates from the rate in force → UPI QR + `upi://` deep link → attach proof → OCR reads the UTR → submit |
| History | `/payments` | Every entry with proof, receipt, filters by year/type/status, search by transaction ID |
| Receipt | `/receipt/[id]` | Printable receipt (Print / Save PDF), amount in words |
| Drives | `/drives` | Festival & special collections, own contribution status including "in review" |
| Help | `/reports` | Create a report, follow office replies |
| Profile | `/profile` | Email, up to 5 mobile numbers (login with any of them), password, theme |

Guard rails that came out of your existing validations (and a few new ones):

- Months already paid are **locked** in the picker — no accidental double entry.
- Duplicate **transaction ID** and duplicate **villa + month** are rejected before saving.
- Amount cannot be zero or absurd; payment date cannot be in the future; mode must be a real one.
- Office-supplied **owner name and villa number are read-only** for the owner — they can only be changed by the office, so the ledger stays tamper-proof.
- Every serious action asks twice ("Mark this payment as verified?" · "Apply these settings?"), and every mutation is written to an **audit trail**.

### Shake to report

Shake the phone (or press the floating "Report an issue" button) on any screen: the portal captures the current view, the route, viewport, theme, user agent and the last errors, then opens a sheet with a one-line comment, type selector and **Send / Discard**. A report ID (`AR-2401`) is generated instantly and the owner can follow replies under Help & reports. On iOS the motion permission is requested from Profile → "Shake to report".

### Theme

Light · **System (default)** · Dark. Stored in `localStorage['amrapali.theme']` and applied by an inline script before paint, so there is no flash.

---

## 3. What the office can do

Admin is just another villa owner with a bigger role — there is no separate admin account to maintain.

| Route | Purpose |
| --- | --- |
| `/admin` | Collection %, outstanding, month-wise chart, verification queue, top defaulters |
| `/admin/payments` | Full ledger: filter, search, verify (with confirmation), reject with reason, edit, delete, manual entry, CSV export |
| `/admin/villas` | Per-villa coverage bars, rename owner (audited), dues list |
| `/admin/users` | Team & access: promote a villa owner to **Co-ordinator / Manager / Admin**, deactivate an account |
| `/admin/drives` | Create / edit / close / delete festival and special drives |
| `/admin/reports` | Issue inbox with screenshots, device context and a reply thread |
| `/admin/settings` | Monthly amount, dues window, support email, UPI ID/name, reference prefix, reminder toggle, audit trail |
| `/admin/import` | One-time spreadsheet migration with a dry run |

**Roles**

| | Owner | Co-ordinator | Manager | Admin |
| --- | :-: | :-: | :-: | :-: |
| Own payments & receipts | ✅ | ✅ | ✅ | ✅ |
| Verify payments, reply to reports | — | ✅ | ✅ | ✅ |
| Full ledger, villas, drives | — | — | ✅ | ✅ |
| Change roles / society settings | — | — | — | ✅ |

Owners never see the office navigation; `/admin/*` is hard-gated by role, not just hidden.

---

## 4. Architecture

```
src/
  app/
    (auth)/login · forgot-password · reset-password
    (app)/dashboard · pay · payments · receipt/[id] · drives · reports · profile
    (app)/admin/…            office console
    api/auth/mobile-login    mobile → email → custom token
    api/auth/email-available duplicate-email guard
    api/cron/reminders       Vercel Cron entry point
    api/webhooks/razorpay    gateway auto-confirmation (optional)
    api/health
  components/
    app/                     app shell, gates, grids, shake reporter, panels
    auth/                    receipt-paper login
    providers/               theme · auth · data (single source of truth)
    ui/                      primitives + radix overlays
  lib/
    backend.ts               Backend interface + AppError
    backend-demo.ts          localStorage implementation (seeded)
    backend-firebase.ts      Firebase Auth + Firestore + Storage
    domain.ts                ledger maths: stateIndex, yearGrid, summarize, driveProgress
    migrate.ts               spreadsheet CSV parser + idempotent dedupe
    validation.ts            zod schemas shared by every form
    ocr.ts                   UTR extraction from the proof screenshot
    email.ts                 branded transactional email (Resend)
firebase/                    firestore.rules · storage.rules
```

One `Backend` interface, two implementations. Switching `NEXT_PUBLIC_DATA_MODE` from `demo` to `firebase` changes the storage engine without touching a single page.

**Data model**

```
users/{uid}      villa, ownerName, email, mobiles[], role, active
payments/{id}    villa, ownerName, email, kind(maintenance|drive), periods[{year,month}],
                 amount, paidOn, mode, tid, status(pending|verified|rejected),
                 source(portal|admin|migration), proofUrl, driveId?, note?
drives/{id}      title, emoji, description, amount, flexibleAmount, dueDate, active
reports/{id}     id(AR-xxxx), userId, villa, message, category, page, context{}, snapshotUrl, replies[]
settings/society monthlyAmount, upiId, upiName, dueWindowFrom/To, reminderEmails, supportEmail
audit/{id}       actor, action, target, meta
```

Status drives the whole UI: `verified` = paid, `pending` = in review, `rejected` = not paid.

---

## 5. Going live on Firebase + Vercel

| | |
| --- | --- |
| Repository | https://github.com/vedaversetech/aamrapalivillas |
| Production URL | https://aamrapalivillas.org.in |
| Hosting | Vercel (auto-deploys `main`) |
| Society name | Aamrapali Resi-Com Villa Owners Co Op Housing Services Society Ltd. |

1. **Create the Firebase project** (or reuse `amrpalipay`), enable **Authentication → Email/Password**, **Firestore**, **Storage**.
2. **Deploy the rules**

   ```bash
   firebase deploy --only firestore:rules,storage --project amrpalipay
   ```

3. **Service account** → Project settings → Service accounts → generate key. Copy the three values into `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (keep the `\n` escapes, quoted).
4. **Copy `.env.example` to `.env.local`**, fill the Firebase web keys and set `NEXT_PUBLIC_DATA_MODE=firebase`.
5. **Import the repo to Vercel** (`vercel` or the dashboard) and add the same environment variables. `vercel.json` already registers the daily cron `0 4 * * *` → `/api/cron/reminders`.
6. **Create the villa accounts** — one document per villa in `users`, with `villa`, `ownerName`, `email`, `role: "owner"`, `active: true`, then the matching Auth user.
7. In Vercel → **Settings → Environment Variables**, set `NEXT_PUBLIC_APP_URL=https://aamrapalivillas.org.in` for Production, plus the Firebase/Resend/cron keys above.
8. **Firebase → Authentication → Settings → Authorized domains**: add `aamrapalivillas.org.in`, `www.aamrapalivillas.org.in`, `amrpalipay.web.app` and `localhost`.
9. **Vercel → Settings → Domains**: add `aamrapalivillas.org.in` and `www.aamrapalivillas.org.in` (redirect the `www` one to the apex), then point the registrar's DNS at the records Vercel shows — usually `A 76.76.21.21` on `@` and `CNAME cname.vercel-dns.com` on `www`.
10. `curl https://aamrapalivillas.org.in/api/health` should return ok.

> **Careful:** with `NEXT_PUBLIC_DATA_MODE=demo` (the default) the deployed site stores everything in each visitor's browser — great for showing the design, but the office and the villa owners would not share data. Set it to `firebase` and add the keys before you invite real owners.

### Updating the deployed site

```bash
git add -A && git commit -m "your change" && git push
```

Vercel builds and promotes `main` automatically; the previous deployment stays available for instant rollback from the Vercel dashboard.

### Login without OTP cost

- **Email + password** is the primary credential. Forgot password → Firebase sends the reset link; the portal shows the same branded flow.
- **Mobile number** sign-in posts to `/api/auth/mobile-login`, which finds the villa by `mobiles array-contains`, verifies the password server-side and mints a **custom token** — so an owner can use either identifier with no SMS bill.
- **Sessions** are Firebase's persisted sessions (7-day sliding in demo mode). Nothing extra to pay for.

### Reminders

`/api/cron/reminders` (protected by `CRON_SECRET`) runs daily, finds villas with an unpaid month inside/after the dues window and sends the branded reminder through Resend until it is paid. Free Resend tier is 3,000 emails/month — comfortably above 51 villas × a few reminders.

### About "read the payment automatically"

A UPI deep link (`upi://pay?...`) can *start* a payment, but the UPI ecosystem does not tell a website whether it succeeded. Two honest options:

1. **Today:** owner pays by UPI, uploads the screenshot, OCR reads the UTR, office clicks **Verify** (one tap, with an audit entry). This is what the current portal does.
2. **Upgrade path (already wired):** add Razorpay/Cashfree. The webhook `/api/webhooks/razorpay` verifies the `x-razorpay-signature` HMAC, creates the payment directly as `verified` from the notes (`villa`, `periods`, `kind`, `driveId`), stores the receipt and emails it — no human step, no screenshot. Set `RAZORPAY_WEBHOOK_SECRET` and point the gateway webhook at that URL.

### Push notifications

Your current Web Push reaches everyone because one token set is shared. For per-person delivery, store each owner's FCM token on their user document and send with `sendEachForMulticast` to specific tokens (or use one topic per villa, e.g. `villa-17`). Scheduled announcements can then target a single villa, a defaulter list, or a drive. `src/lib/email.ts` is the place to mirror that logic.

---

## 6. Migrating the old sheet (2023 → today)

`/admin/import` is built for exactly this and it is deliberately boring:

1. In Google Sheets: **File → Download → Comma-separated values (.csv)** from the *Form Entry* tab.
2. Open `/admin/import`, drop the file. Nothing is written yet — you get a **dry run**:
   - *Ready to import* — rows that will be added as `verified` / `source: migration`.
   - *Already on record* — duplicate transaction IDs or months the ledger already knows about (including rows that are only *partly* on record, which are flagged so you can split them).
   - *Needs fixing* — unparseable month, missing amount, unknown villa.
3. Review the preview table, then **Import now**.
4. Re-running the same file is safe: the import is **idempotent**.

Notes from the real data:

- The sheet's first tracked month is **July 2024**; 2023 lines exist only as "not tracked". The ledger maths (`LEDGER_START` in `src/lib/domain.ts`) starts there, so outstanding balances aren't inflated by months the society never billed.
- The rate changed from **₹1,000 (2024)** to **₹1,200 (2025+)**. The pay screen prices each month with the rate in force, so old partial payments stay correct.
- Villa **51** in the sheet is **42/1** in the portal; the importer normalises `51`, `42_1`, `42/1` and `421`.
- Two source rows are genuine duplicates (villa 42/Aug-2024, villa 9/Dec-2024) and are skipped on import.

Post-import checklist: compare per-villa totals with the *Monthly Record* tab, spot-check five villas plus the two boundary months, then invite owners to sign in — their history is already there.

---

## 7. Payment reference format

Every maintenance payment gets a compact reference the office can trace at a glance — it is the UPI note the payer sees, and it is printed on the receipt and in the confirmation email:

| Paid for | Reference |
| --- | --- |
| Villa 25, Dec 2026 | `T 25 D 2026` |
| Villa 25, all of 2026 | `T 25 JFMAMJJASOND 2026` |
| Villa 16, Oct + Nov 2026 | `T 16 ON 2026` |
| Villa 16, Oct + Dec 2024 | `T 16 OD 2024` |
| Villa 16, Dec 2025 + Jan 2026 | `T 16 D 2025 J 2026` |
| Villa 42/1, Aug 2026 | `T 42-1 A 2026` |

Month letters are `J F M A M J J A S O N D` (Jan → Dec). The leading letter is the **Reference prefix** in Settings (`T` for Triplex villas) — change it there and both the QR note and every receipt follow. Codes are generated by `paymentCode()` in `src/lib/format.ts` and covered by `tests/reference.test.ts`.

## 8. Design notes

- Palette straight from the logo: deep green `#0d7a4b` for actions, gold `#c8891a` for stamps and drives, warm paper `#f6f4ee`, ink `#10231a`.
- Type: Plus Jakarta Sans for UI, IBM Plex Mono for anything that must not be misread — amounts, UTRs, receipt numbers, dates on the receipt.
- The login screen is a receipt: your society header, "Member sign-in", a perforation, and the portal's own footer — so the first impression already says "your payment record".
- Skeleton loaders on every list, spinners on every submit, and toasts that always say what happened and what to do next (success, validation failure and permission refusal are worded differently on purpose).
- Respects `prefers-reduced-motion`, prints clean receipts (`@media print` hides navigation), and works from 360 px up.

---

## 9. Known limits / next steps

- Demo mode stores passwords as SHA-256 digests in `localStorage` — fine for a design preview, and never used when `NEXT_PUBLIC_DATA_MODE=firebase`.
- Payment proof images are compressed to ≤ 900 px JPEG before upload; Storage rules cap uploads at 8 MB and images only.
- Partial import rows (some months already recorded) are skipped rather than silently trimmed — split them in the sheet and import again.
- Family/tenant logins for a second person on the same villa are a small extension of the roles model (`users` already allows several mobiles per account).
- A Firebase Admin seeding script that bulk-creates all 51 auth users from `src/data/villas.json` is the natural next addition before launch.
