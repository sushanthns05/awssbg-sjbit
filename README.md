# AWS Student Builder Group — SJBIT, Bengaluru

Website and event-registration system for the AWS Student Builder Group at SJB Institute of Technology.

- **Public site:** Home, About, Projects, Events (+ event detail, registration, status), Team, Contact, Privacy
- **Registration:** two mandatory steps (apply here → RSVP on Meetup), admin-controlled seats, waitlist, QR tickets, `.ics` calendar
- **Admin (`https://awssbg-sjbit.web.app/admin`, which redirects to the Render backend):** dashboard with charts, applications table with bulk actions, seat limits, Meetup CSV import, CSV exports, QR check-in, contact inbox, team/projects/events editing, audit log, admin accounts

> AWS Student Builder Groups are student-run communities; AWS and the AWS logo are trademarks of Amazon.com, Inc. This site does not claim AWS endorsement.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Radix UI · lucide-react · Prisma (SQLite locally, Supabase Postgres in production) · Zod + React Hook Form · NextAuth (credentials) · Resend (optional) · Vitest

## Quick start (local, zero setup)

Requires Node 20+.

```bash
npm install
cp .env.example .env          # then edit ADMIN_EMAILS / SEED_ADMIN_* (see below)
npx prisma migrate dev        # creates prisma/dev.db (SQLite)
npm run db:seed               # Launch Event, team roster, projects, first admin
npm run dev                   # http://localhost:3000
```

Without `RESEND_API_KEY`, emails are printed to the terminal instead of being sent, so the whole flow works offline.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `file:./dev.db?connection_limit=1` locally; Supabase pooled URL in production |
| `DIRECT_URL` | Production only: Supabase direct URL (used for migrations) |
| `NEXT_PUBLIC_SITE_URL` | Public site URL (the Firebase frontend in production), used in emails and SEO |
| `NEXT_PUBLIC_API_BASE` | Backend URL when the frontend is hosted separately (Render URL in production; empty locally) |
| `ALLOWED_ORIGINS` | Extra browser origins allowed to call the API (the Firebase domains) |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Admin session signing and base URL |
| `ADMIN_EMAILS` | Comma-separated **superadmin** emails. Every other active admin account is a **volunteer** |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin account, created by the seed if missing |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional transactional email (verify your sending domain in Resend) |
| `CRON_SECRET` | Protects `/api/cron` (reminders and expiry) |

### Creating admins

- First admin: set `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and run `npm run db:seed`, or run
  `npm run admin:create -- you@example.com "a-long-password" "Your Name"`.
- Put superadmin emails in `ADMIN_EMAILS`. Superadmins can add volunteer accounts from **Admin → Admin accounts**.
- **Volunteers** can only view applications and check people in. Everything else needs a superadmin.

## Editing content

All editable copy lives in [`content/`](content), with every unknown value marked `TODO`:

| File | What |
| --- | --- |
| `content/site.ts` | Name, address, map, socials, contact email, footer note |
| `content/launch-event.ts` | Official Launch Event details (seeded into the DB) |
| `content/team.ts` | Team roster: Student Leader, then five teams (Lead → Co-Lead → Members) |
| `content/projects.ts` | Seed projects (real projects only) |
| `content/home.ts`, `content/about.ts` | Home and About page copy |

After the first seed, **events, team members and projects are edited from the admin dashboard** (the DB is the source of truth). Team photos: put them in `public/team/` and set the photo path (e.g. `/team/kaustubh.jpg`) in **Admin → Team**.

## How registration works

1. **Step 1 — apply on the website.** Creates `PENDING_REVIEW`, or `WAITLISTED` when every seat is taken (if the waitlist is on). Validated with Zod on client and server. Duplicates are blocked (unique email + event, and USN + event); there's a honeypot field and DB-backed rate limiting.
2. **Admin approves** → `APPROVED`. This takes a seat. The applicant is emailed: *you are NOT confirmed until you RSVP on Meetup*.
3. **Step 2 — RSVP on Meetup.** When the RSVP is verified → `CONFIRMED`, a QR ticket is issued (status page + email) along with an `.ics` file.
4. **At the venue** → `CHECKED_IN` via `/admin/checkin`. Only `CONFIRMED` people can be checked in, only once; the time and admin are logged.

Other states: `WAITLISTED`, `REJECTED`, `CANCELLED`, `NO_SHOW`. Allowed transitions are in [`lib/domain/status.ts`](lib/domain/status.ts).

Applicants track progress at `/events/<slug>/status` with their email + application code (`SBG-XXXXXX`) or via the private link in their emails.

### Seat limits (admins)

**Admin → Events & seats → (event)**:

- **Total capacity** (default 180 for the Launch Event), editable any time.
- Optional **SJBIT** and **outside-college** quotas.
- Open/close registrations, optional open/close times (IST), and a waitlist on/off switch.
- **Meetup RSVP deadline** (hours after approval). Unconfirmed approvals then expire and the seat is freed; a reminder goes out after *Reminder after approval* hours.
- Lowering capacity below the seats already approved is **blocked** unless you tick *Override*. Nobody loses a seat; new approvals simply stop.

Seats used = `APPROVED + CONFIRMED + CHECKED_IN`. Seats are taken with a single conditional database update (`seatsTaken < capacity`) inside a transaction, so two admins can never both give away the last seat. This is covered by tests that run concurrent approvals. **Approve first N** on the applications page approves the oldest pending applications and stops when seats run out.

### Meetup visibility

Public Meetup links (footer, home call-to-action, About, Contact, event pages) are shown **only while registration is open** for at least one event. Applicants who are approved still see their own "RSVP on Meetup" step on their private status page and in emails, because they can't be confirmed without it.

### Meetup verification (limitation)

Meetup has **no free public API** for checking RSVPs, so verification works like this:

1. On Meetup: open the event → *Attendees* → download the CSV.
2. **Admin → Meetup import:** upload it and click **Preview**. Rows are matched by email, then by the Meetup name/email the applicant gave us, then by exact full name. Ambiguous names are never auto-confirmed.
3. Click **Apply**. Matched `APPROVED` applicants become `CONFIRMED` (QR ticket emailed). Matched pending/waitlisted applicants are stored as verified and are confirmed automatically the moment they're approved.
4. Resolve unmatched rows by hand: open the applicant and tick **Meetup RSVP verified**.

The logic sits behind a `MeetupVerifier` interface ([`lib/meetup/verifier.ts`](lib/meetup/verifier.ts)), so an API or webhook integration can replace the CSV import later.

### Deleting registrations (and Meetup)

Superadmins can permanently delete registrations: one at a time (applicant page → *Delete personal data*) or in bulk (select rows → **Delete**). The seat is freed, and the audit log keeps only the application code. Meetup offers no API to remove RSVPs, so after deleting, the dashboard lists each person's Meetup name with a link to Meetup. Remove them there by hand (event → *Attendees* → *Remove*).

### Scheduled jobs

`GET /api/cron` with `Authorization: Bearer $CRON_SECRET` sends reminders and releases expired approvals. [`.github/workflows/cron.yml`](.github/workflows/cron.yml) calls it hourly. Superadmins can also run it from the dashboard (*Maintenance*).

## Deploying

```
Browser ──► awssbg-sjbit.web.app   (Firebase Hosting: static public site)
              │  fetch / POST (CORS)
              ▼
            awssbg-sjbit.onrender.com   (Render: API + /admin dashboard)
              │
              ▼
            Supabase Postgres   (database)
```

- **Frontend:** the public pages, built as static files by `npm run build:frontend` and served by Firebase Hosting (free Spark plan).
- **Backend:** the same Next.js app on Render. It serves every `/api/*` route and the **admin dashboard at `https://<render-url>/admin`**.
- Seats, registration open/closed and Meetup-link visibility are fetched live from the backend in the browser. Event, team and project *text* is baked into the frontend at build time, so re-run `npm run deploy:frontend` after editing those in admin.

### Step 1: Supabase (database)

1. Go to [supabase.com](https://supabase.com) → **Start your project** → sign in with GitHub.
2. **New project** → Organization: yours → Name: `awssbg-sjbit` → set a strong **Database password** (save it in a password manager) → Region: **South Asia (Mumbai)** → **Create new project**. Wait about 2 minutes.
3. Click **Connect** (top bar) → **ORMs** tab → **Prisma**. You'll see two URLs:
   - `DATABASE_URL`: *Transaction pooler*, port **6543**. Append `&connection_limit=5` if it isn't there (it should already contain `?pgbouncer=true`).
   - `DIRECT_URL`: *Session pooler*, port **5432**.
   Replace `[YOUR-PASSWORD]` in both with your database password. Keep these private: they go into Render only, never into the repo or chat.
4. Nothing else to do in Supabase: Render creates the tables on its first deploy.

### Step 2: Render (backend + admin)

1. Go to [render.com](https://render.com) → sign up with GitHub → allow access to `sushanthns05/awssbg-sjbit`.
2. **New → Blueprint** → choose the `awssbg-sjbit` repo → Render reads [`render.yaml`](render.yaml) and proposes a web service named `awssbg-sjbit`.
3. Fill in the values it asks for:
   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | Supabase transaction-pooler URL (port 6543) |
   | `DIRECT_URL` | Supabase session-pooler URL (port 5432) |
   | `ADMIN_EMAILS` | Superadmin emails, comma-separated |
   | `SEED_ADMIN_EMAIL` | The first admin's email (should also be in `ADMIN_EMAILS`) |
   | `SEED_ADMIN_PASSWORD` | A strong password for that admin (12+ characters) |
   | `RESEND_API_KEY`, `EMAIL_FROM` | Optional, for real emails ([resend.com](https://resend.com), verify a domain). Leave empty to skip |
   `NEXTAUTH_SECRET` and `CRON_SECRET` are generated automatically.
4. **Apply**. The first build takes 5–10 minutes: it installs, creates the tables (`prisma migrate deploy`), seeds the Launch Event, team, projects and your admin, then builds.
5. When it's live, open `https://awssbg-sjbit.onrender.com/api/public/live`. You should see JSON with `"aws-launch-event"`. Then sign in at `https://awssbg-sjbit.onrender.com/admin`.
6. **If Render gave a different URL** (e.g. `awssbg-sjbit-abcd.onrender.com`): in the service's **Environment** tab, set `NEXT_PUBLIC_API_BASE` and `NEXTAUTH_URL` to it and redeploy. Then rebuild the frontend with `FRONTEND_API_BASE=<that URL> npm run deploy:frontend`.

Free-plan note: the service sleeps after ~15 minutes idle and takes 30–60 s to wake. The registration form says so while it waits. For registration week, consider the Starter plan (always on).

### Step 3: Firebase (frontend)

```bash
npm run deploy:frontend
```

This builds `firebase-public/` (content pulled from the backend) and deploys it to the `awssbg-sjbit` site in project `surya-4f39a`. Re-run it whenever you change event, team or project text in admin, or change code.

### Step 4: Scheduled reminders (GitHub Actions)

GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `SITE_URL` = your Render URL (e.g. `https://awssbg-sjbit.onrender.com`)
- `CRON_SECRET` = copy from Render → Environment

[`.github/workflows/cron.yml`](.github/workflows/cron.yml) then calls `/api/cron` hourly: it sends Meetup reminders and releases approvals whose Meetup deadline passed.

### Schema changes (Postgres)

`prisma/schema.prisma` is the single source of truth. After changing it:

```bash
npx prisma migrate dev --name <change>   # local SQLite migration
npm run db:pg:schema                     # regenerate prisma/postgres/schema.prisma
npx prisma migrate diff --from-migrations prisma/postgres/migrations --to-schema-datamodel prisma/postgres/schema.prisma --shadow-database-url "$SHADOW_URL" --script > prisma/postgres/migrations/<timestamp>_<change>/migration.sql
```

## Quality

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

The tests ([`tests/`](tests)) cover seat allocation under concurrent approvals, quotas, capacity overrides, every status transition, duplicate prevention (including races), Meetup CSV parsing and matching, check-in double-scan prevention, reminder/expiry jobs, Meetup-link visibility, and the IST calendar file.

Security: server-side Zod validation and role checks on every mutation; seat counts and statuses are never taken from the client; same-origin checks plus JSON-only bodies on public POSTs; server actions have built-in origin checks; DB-backed rate limits; honeypots; bcrypt passwords; httpOnly secure cookies; strict security headers (CSP, HSTS, frame-ancestors); CSV formula-injection protection; audit log of admin actions; admins can erase a person's data.

## Project structure

```
app/(site)/        public pages (layout with header, footer, cursor effects)
app/admin/         login + (panel)/ dashboard pages, actions.ts (server actions)
app/api/           public APIs (register, status, seats, ics, tickets, contact, cron) + admin APIs
components/        ui/, site/, home/, events/, admin/, motion/
content/           editable copy and seed data (TODOs live here)
lib/domain/        pure logic: statuses, seats, ids
lib/repo/          database access (repository layer)
lib/services/      registration workflow (submit, transitions, check-in, jobs)
lib/meetup/        CSV parsing/matching + MeetupVerifier
lib/email/         Resend sender + templates
prisma/            schema (SQLite), migrations, seed; prisma/postgres/ for production
tests/             Vitest suites
scripts/           build-frontend (static Firebase build), create-admin, postgres-schema
firebase.json      Firebase Hosting config for the static frontend
render.yaml        Render blueprint for the backend
```

## TODO before launch

- [ ] Real photos for team members (`public/team/`) and LinkedIn/GitHub links (Admin → Team)
- [ ] Co-Lead for Social Media, Marketing & Outreach (shown as an open position until decided)
- [ ] GitHub org link in `content/site.ts` (hidden until set)
- [ ] Group contact email in `content/site.ts` (`contactEmail`)
- [ ] Launch Event agenda and speakers (Admin → Events & seats); the agenda stays hidden until added
- [ ] Add the group's real projects (Admin → Projects); only this website is listed so far
- [ ] Confirm the postal address and map pin, and the data-retention period in the Privacy Policy
- [ ] Resend API key and a verified sending domain, so emails are actually delivered
- [ ] Logo: the current pixel-chip mark is in `components/site/logo.tsx` and `app/icon.svg`
