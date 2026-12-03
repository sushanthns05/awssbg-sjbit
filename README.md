# AWS Student Builder Group — SJBIT, Bengaluru

Website and event-registration system for the AWS Student Builder Group at SJB Institute of Technology.

- **Public site:** Home, About, Projects, Events (+ event detail, registration, status), Team, Contact, Privacy
- **Registration:** two mandatory steps (apply here → RSVP on Meetup), admin-controlled seats, waitlist, QR tickets, `.ics` calendar
- **Admin (`/admin`):** dashboard with charts, applications table with bulk actions, seat limits, Meetup CSV import, CSV exports, QR check-in, contact inbox, team/projects/events editing, audit log, admin accounts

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
| `NEXT_PUBLIC_SITE_URL` | Public base URL, used in emails, QR links, SEO |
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

### Scheduled jobs

`GET /api/cron` with `Authorization: Bearer $CRON_SECRET` sends reminders and releases expired approvals. [`.github/workflows/cron.yml`](.github/workflows/cron.yml) calls it hourly. Superadmins can also run it from the dashboard (*Maintenance*).

## Deploying (Render + Supabase, with the Firebase URL redirecting)

The app needs a Node server and a database, so it runs on **Render**. **awssbg-sjbit.web.app** (Firebase Hosting, free plan) redirects to it.

### 1. Supabase (database)

1. Create a free project at [supabase.com](https://supabase.com) (region: Mumbai `ap-south-1` if offered).
2. **Project Settings → Database → Connection string**:
   - *Transaction pooler* (port **6543**) → `DATABASE_URL`, adding `?pgbouncer=true&connection_limit=5`
   - *Session pooler / direct* (port **5432**) → `DIRECT_URL`

### 2. Render (app)

1. Push this repo to GitHub (done: `sushanthns05/awssbg-sjbit`).
2. Render → **New → Blueprint** → select the repo. [`render.yaml`](render.yaml) creates the `awssbg-sjbit` web service.
3. Fill the prompted variables: `DATABASE_URL`, `DIRECT_URL`, `ADMIN_EMAILS`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, plus optional `RESEND_API_KEY` / `EMAIL_FROM`.
4. Each deploy runs `npm run build:render`: generates the Postgres client, applies migrations from `prisma/postgres/migrations`, runs the (idempotent) seed, then builds.
5. If Render gives you a URL other than `https://awssbg-sjbit.onrender.com`, update `NEXT_PUBLIC_SITE_URL` / `NEXTAUTH_URL` on Render and the URLs in `firebase.json` + `firebase-redirect/index.html`.

The free plan sleeps after ~15 minutes idle, so the first visit afterwards takes about a minute. Use a paid instance around registration day.

### 3. Firebase (awssbg-sjbit.web.app → Render)

```bash
firebase deploy --only hosting:awssbg-sjbit --project surya-4f39a
```

[`firebase.json`](firebase.json) redirects every path on the Firebase site to the same path on Render. No Blaze plan needed.

### 4. Cron

GitHub repo → Settings → Secrets → Actions: add `SITE_URL` (the Render URL) and `CRON_SECRET` (copy from Render).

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
```

## TODO before launch

- [ ] Real photos for team members (`public/team/`) and LinkedIn/GitHub links (Admin → Team)
- [ ] Co-Leads for each team, if any (none were listed in the roster)
- [ ] GitHub org and WhatsApp group links in `content/site.ts` (hidden until set)
- [ ] Group contact email in `content/site.ts` (`contactEmail`)
- [ ] Launch Event agenda and speakers (Admin → Events & seats); the agenda stays hidden until added
- [ ] Add the group's real projects (Admin → Projects); only this website is listed so far
- [ ] Confirm the postal address and map pin, and the data-retention period in the Privacy Policy
- [ ] Resend API key and a verified sending domain, so emails are actually delivered
- [ ] Logo: the current pixel-chip mark is in `components/site/logo.tsx` and `app/icon.svg`
