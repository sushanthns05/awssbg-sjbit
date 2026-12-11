# AWS Student Builder Group — SJBIT, Bengaluru

Website and event-registration system for the AWS Student Builder Group at SJB Institute of Technology.

- **Public site:** Home, About, Projects, Events (+ event detail, registration, status), Team, Contact, Privacy
- **Registration:** two mandatory steps (apply here → RSVP on Meetup), admin-controlled seats, waitlist, QR tickets, `.ics` calendar
- **Admin (`https://awssbg-sjbit.web.app/admin`, which redirects to the Render backend):** dashboard with charts, applications table with bulk actions, seat limits, Meetup CSV import, CSV exports, QR check-in, contact inbox, team/projects/events editing, audit log, admin accounts

> AWS Student Builder Groups are student-run communities; AWS and the AWS logo are trademarks of Amazon.com, Inc. This site does not claim AWS endorsement.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Radix UI · lucide-react · Cloud Firestore in production / Prisma + SQLite locally (one `DataStore` interface, two implementations) · Zod + React Hook Form · NextAuth (credentials) · Brevo (transactional email) · Vitest

## Quick start (local, zero setup)

Requires Node 20+.

```bash
npm install
cp .env.example .env          # then edit ADMIN_EMAILS / SEED_ADMIN_* (see below)
npx prisma migrate dev        # creates prisma/dev.db (SQLite)
npm run db:seed               # Launch Event, team roster, projects, first admin
npm run dev                   # http://localhost:3000
```

Without `BREVO_API_KEY`, emails are printed to the terminal instead of being sent, so the whole flow works offline.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATA_BACKEND` | `sqlite` locally, `firestore` in production |
| `FIREBASE_SERVICE_ACCOUNT` | Production: Firebase service-account JSON (raw or base64) |
| `FIRESTORE_PREFIX` | Collection-name prefix in Firestore (default `sbg_`) |
| `DATABASE_URL` | SQLite file for local dev, `file:./dev.db?connection_limit=1` |
| `NEXT_PUBLIC_SITE_URL` | Public site URL (the Firebase frontend in production), used in emails and SEO |
| `NEXT_PUBLIC_API_BASE` | Backend URL when the frontend is hosted separately (Render URL in production; empty locally) |
| `ALLOWED_ORIGINS` | Extra browser origins allowed to call the API (the Firebase domains) |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Admin session signing and base URL |
| `ADMIN_EMAILS` | Comma-separated **superadmin** emails. Every other active admin account is a **volunteer** |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin account, created by the seed if missing |
| `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Transactional email over Brevo's HTTPS API (free, 300/day; can send from a verified Gmail address). The confirmation email carries the QR ticket and an `.ics` file as attachments |
| `BREVO_WEBHOOK_SECRET` | Secret in the Brevo webhook URL; hard bounces and spam complaints are then never emailed again |
| `EMAIL_DAILY_CAP` | Emails per UTC day before the rest wait for tomorrow (default 280) |
| `EMAIL_OUTBOX` | `off` sends directly with no queue or retries (rollback switch) |
| `CRON_SECRET` | Protects `/api/cron` (reminders and expiry) and `/api/cron/waitlist` (smart-waitlist job) |
| `CLAIM_TOKEN_SECRET` | Optional. Signs waitlist claim links; defaults to a key derived from `NEXTAUTH_SECRET` |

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
| `content/agenda.ts`, `content/speakers.ts`, `content/faq.ts` | Draft agenda, speakers and FAQ, seeded once (then edit in the admin) |
| `content/volunteer.ts` | What each volunteer team does (TODO until filled in) |
| `content/team.ts` | Team roster: Student Leader, then five teams (Lead → Co-Lead → Members) |
| `content/projects.ts` | Seed projects (real projects only) |
| `content/home.ts`, `content/about.ts` | Home and About page copy |

After the first seed, **events, team members and projects are edited from the admin dashboard** (the DB is the source of truth). Team photos: drop the originals in the `Pictures/` folder named like `Rohan K[Member, Technical Team].jpeg` (the part before `[` is the member's name; small spelling differences are fine), then run `npm run team:photos` (also run by `npm run deploy:frontend`). It writes square web copies to `public/team/` and `content/team-photos.json`; commit both. `Pictures/` itself is git-ignored because originals are large and can carry phone location data. A photo path set in **Admin → Team** overrides the one from `Pictures/`. If a crop misses the face, add the member to `CROPS` in `scripts/team-photos.ts`.

## How registration works

1. **Step 1 — apply on the website.** Creates `PENDING_REVIEW`, or `WAITLISTED` when every seat is taken (if the waitlist is on). Validated with Zod on client and server. Duplicates are blocked (unique email + event, and USN + event); there's a honeypot field and DB-backed rate limiting.
2. **Admin approves** → `APPROVED`. This takes a seat. The applicant is emailed: *you are NOT confirmed until you RSVP on Meetup*.
3. **Step 2 — RSVP on Meetup.** When the RSVP is verified → `CONFIRMED`, a QR ticket is issued (status page + email) along with an `.ics` file.
4. **At the venue** → `CHECKED_IN` via `/admin/checkin`. Only `CONFIRMED` people can be checked in, only once; the time and admin are logged.

Other states: `WAITLISTED`, `OFFERED` (a freed seat held for a waitlisted applicant to claim), `EXPIRED` (offer not claimed in time), `REJECTED`, `CANCELLED`, `NO_SHOW`. Allowed transitions are in [`lib/domain/status.ts`](lib/domain/status.ts). Every status change is written to the audit log (who, what, when).

Applicants track progress at `/events/<slug>/status` with their email + application code (`SBG-XXXXXX`) or via the private link in their emails.

### Seat limits (admins)

**Admin → Events & seats → (event)**:

- **Total capacity** (default 180 for the Launch Event), editable any time.
- Optional **SJBIT** and **outside-college** quotas.
- Open/close registrations, optional open/close times (IST), and a waitlist on/off switch.
- **Meetup RSVP deadline** (hours after approval). Unconfirmed approvals then expire and the seat is freed; a reminder goes out after *Reminder after approval* hours.
- Lowering capacity below the seats already approved is **blocked** unless you tick *Override*. Nobody loses a seat; new approvals simply stop.

Seats used = `OFFERED + APPROVED + CONFIRMED + CHECKED_IN`. Seats are taken with a single conditional database update (`seatsTaken < capacity`) inside a transaction, so two admins can never both give away the last seat. This is covered by tests that run concurrent approvals. **Approve first N** on the applications page approves the oldest pending applications and stops when seats run out.

### Smart waitlist

Per event, in **Admin → Events & seats → Smart waitlist** (all off by default, so an event behaves exactly as before until you switch them on):

| Setting | What it does |
| --- | --- |
| **Auto-offer freed seats** | When a seat frees up (attendee release, rejection/cancellation/removal by an admin, capacity raised, offer expired), the first person on the waitlist becomes `OFFERED`: the seat is held for them for the **claim window** (default 120 min, never past the event start) and they get an email with a signed claim link. |
| **"Release my seat"** | Approved/confirmed attendees get a *Can't make it? Release my seat* button on their status page (with a confirmation dialog) until the start. The QR ticket stops working immediately, the registration becomes `CANCELLED`, and the seat is offered on. |
| **Event-day no-show release** | At the set time (blank = 15 minutes after the start), `CONFIRMED` attendees who haven't checked in become `NO_SHOW`. Their seats go to people waiting at the venue: on **Check-in**, waitlisted/offered/expired/no-show people get an **Admit (free seat)** button, which checks them in only while a seat is free. Runs once per event. |

Rules:

- **Order:** the waitlist is first come, first served by application time. Applicants see *You're #N on the waitlist (M waiting)* on their status page, which refreshes itself every 30 seconds.
- **Claiming:** *Claim my seat* on the status page (countdown included). A Meetup-verified applicant becomes `CONFIRMED` and gets the QR ticket; otherwise `APPROVED`, and the usual Meetup RSVP step still applies.
- **Expiry and cascade:** an unclaimed offer becomes `EXPIRED` (short email) and the seat is offered to the next person. 30 minutes before an offer ends, a reminder email goes out.
- **Offers stop 10 minutes before the start.** From then on, freed seats are for people at the venue.
- **Claim links** are `<registration>.<nonce>.<HMAC>`: they can't be forged, work once (the nonce is cleared when the offer ends), and are checked on the server inside the same transaction that changes the status. An admin can extend an offer without the emailed link going stale.
- **Safety:** an offered seat counts as taken, and every move goes through the store's atomic transition (conditional SQL update / Firestore transaction), so simultaneous releases, claims or job runs can't exceed capacity or offer one seat twice. Tests cover this ([`tests/waitlist.test.ts`](tests/waitlist.test.ts)).

**Admin → Waitlist** lists the queue in order (with *Offer seat*), live offers (*+30 min*, *+2 h*, *Cancel offer*) and expired offers (*Back on the waitlist*), plus *Offer all free seats now* and *Run waitlist job now*. With auto-offer on, *Promote next from waitlist* on Applications sends a timed offer instead of approving directly.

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

### Form questions and corrections

**Admin → Forms** (superadmins) edits the public registration and volunteer forms without a deploy: reword any question (label, help text, placeholder), delete questions you don't need (and restore them later), change the *How did you hear about us?* and *Areas of interest* choices, and add up to 15 extra questions (short answer, paragraph, one choice or several choices; required or not). Every change saves automatically; open forms pick up changes within a minute. Questions that check-in, emails, seat categories or the Meetup match rely on (name, email, phone, college/USN, Meetup identifier; volunteer team) are locked: they can be reworded but not deleted. A deleted question's past answers stay on each submission and are stored blank for new ones. Settings live in the site settings `form.registration` and `form.volunteer`.

Answers to extra questions are stored on each submission with the question's wording at the time (`customAnswers`), shown on the applicant page and the volunteer list, and exported as one CSV column per question. Removing a question keeps the answers already given.

To correct what someone submitted, open **Edit details** on the applicant page or under a volunteer. Status, seat, ticket and the SJBIT/other-college category don't change; a new email or USN is checked against the one-per-event rule, and the audit log records which fields changed (not the values).

### Door check-in (separate login)

The people scanning tickets at the entrance use **`https://awssbg-sjbit.web.app/checkin`** (it forwards to the Render backend, like `/admin`) with one shared login ID and password, not an admin account. A superadmin sets it in **Admin → Settings → Door check-in login** (only a bcrypt hash is stored, in the site setting `checkin.login`). That login opens only the scanner: scan a QR ticket, search by name or code (results show name, code, college and status, no contact details) and check in or admit into a free seat. It can't open `/admin` or any admin API. Check-ins are recorded as `<login ID> (door check-in)`. Sessions last 16 hours; **Sign out all door devices** or changing the password ends them at once, and **Turn off door login** disables the page.

### Scheduled jobs

`GET /api/cron` with `Authorization: Bearer $CRON_SECRET` sends reminders, releases expired approvals and runs the waitlist job. [`.github/workflows/cron.yml`](.github/workflows/cron.yml) calls it hourly. Superadmins can also run it from the dashboard (*Maintenance*).

`GET` or `POST /api/cron/waitlist` (same header) runs only the smart-waitlist job: expire unclaimed offers and offer the seat on, send "30 minutes left" reminders, run the event-day no-show release, then send queued emails. It is idempotent (running it twice, or twice at once, changes nothing extra), so call it **every 5 minutes**:

- [`.github/workflows/waitlist-cron.yml`](.github/workflows/waitlist-cron.yml) does this with the existing `SITE_URL` and `CRON_SECRET` repository secrets. GitHub may start scheduled runs a few minutes late.
- For tighter timing, also add a free job on [cron-job.org](https://cron-job.org): URL `https://<render-url>/api/cron/waitlist`, method POST, every 5 minutes, header `Authorization: Bearer <CRON_SECRET>`. Both can run; the job is safe to repeat.
- Claims are always checked against the offer's deadline on the server, so a late job never lets someone claim an expired offer; it only delays passing the seat on.

## Launch Event features

All of these are edited in the admin dashboard (superadmins only; every change is validated with Zod on the server and written to the audit log). Public sections stay hidden until something is published.

| Feature | Public | Admin |
| --- | --- | --- |
| **Agenda** | Animated vertical timeline on the event page (IST), compact version on home; the current slot is highlighted as “Happening now” on the day | **Agenda**: add/edit/remove slots (HH:MM in IST), move earlier/later, publish; overlaps and slots outside the event window are rejected |
| **Speakers** | Grid on home and the event page, larger card for the featured speaker, bio dialog with links and the speaker's agenda slot | **Speakers**: add/edit/remove, photo upload (JPG/PNG/WebP ≤ 4 MB, cropped to a 480 px WebP), publish |
| **FAQ** | Accordion on `/faq` (with FAQPage structured data), home (first six) and the event page (Event and Registration questions) | **FAQ**: question, answer, category, order, publish |
| **Add to calendar** | Menu on the home hero and the event page: Google Calendar link, or an `.ics` file for Apple Calendar/Outlook with reminders 1 day and 1 hour before | Uses the event's own title, times, venue and description |
| **Registration QR** | `/events/<slug>/qr`: poster with a QR to the register form (`?utm_source=qr&utm_medium=poster`), PNG/SVG download and A4 print layout; small QR on the event page for desktop visitors. Not the attendee ticket QR | **Overview** shows visits by `utm_source` and a “Download promo QR” link |
| **Volunteer** | `/volunteer` form (one application per email, honeypot, rate limit, confirmation email), linked from home, team, event page and footer | **Volunteers**: search, filters, status (New/Shortlisted/Accepted/Rejected), notes, CSV export. **Settings**: open/close applications |

Tagged visits (any link with `utm_source`) are counted once per browser session by source and medium; nothing personal is stored.

## Deploying

```
Browser ──► awssbg-sjbit.web.app        (Firebase Hosting: static public site)
              │  fetch / POST (CORS)
              ▼
            awssbg-sjbit.onrender.com   (Render: API + /admin dashboard)
              │  Firebase Admin SDK
              ▼
            Cloud Firestore, project "Surya" (collections prefixed sbg_)
```

- **Frontend:** the public pages, built as static files by `npm run build:frontend` and served by Firebase Hosting (free Spark plan).
- **Backend:** the same Next.js app on Render (free plan). It serves every `/api/*` route and the **admin dashboard (`https://awssbg-sjbit.web.app/admin` redirects there)**.
- **Data:** Cloud Firestore in the existing Firebase project *Surya* (free Spark quota: 50k reads / 20k writes per day). All collections start with `sbg_` so they never mix with the project's other apps. Only the server talks to Firestore, through the Admin SDK. This setup never deploys Firestore rules or indexes, so the other apps' settings are untouched.
- Seats, registration open/closed and Meetup-link visibility are fetched live in the browser. Everything else (events, team, photos uploaded in admin, projects, agenda, speakers, FAQ) is baked into the frontend at build time and **republished automatically** by `.github/workflows/publish-site.yml`: right after an admin save (when `GITHUB_DEPLOY_TOKEN` is set on Render), every 10 minutes if the content changed, and on every push to `main`. It compares a fingerprint of the content with `/content-version.txt` on the live site, so unchanged content isn't rebuilt.
  - **One-time setup.** GitHub repo → Settings → Secrets and variables → Actions → add `FIREBASE_SERVICE_ACCOUNT` (the same service-account JSON as on Render; if its deploy fails with a permission error, give that account the *Firebase Hosting Admin* role, or add `FIREBASE_TOKEN` from `firebase login:ci` instead). For instant publishing, on Render add `GITHUB_DEPLOY_TOKEN`: a fine-grained GitHub token for this repository with *Actions: Read and write*.
  - `npm run deploy:frontend` still works for a manual publish.

### Step 1: Firebase service account (lets Render use Firestore)

1. [Firebase console](https://console.firebase.google.com) → project **Surya** → ⚙️ **Project settings** → **Service accounts** tab.
2. Under *Firebase Admin SDK*, click **Generate new private key** → **Generate key**. A `.json` file downloads.
3. Keep it private: don't commit it, share it in chat, or email it. You'll paste its contents into Render in the next step, then you can delete the file.
4. Check who else can read Firestore: **Firestore Database → Rules**. If the rules allow everyone (for example `allow read, write: if true;` or a "test mode" date rule), any website could read this site's `sbg_` collections. Ask whoever owns the Surya apps to restrict the rules. Our server doesn't need any rule to allow it.

### Step 2: Render (backend + admin)

1. [render.com](https://render.com) → sign in with GitHub → **New → Blueprint** → choose the `awssbg-sjbit` repo. [`render.yaml`](render.yaml) sets everything up.
2. Fill in the values it asks for:
   | Key | Value |
   | --- | --- |
   | `FIREBASE_SERVICE_ACCOUNT` | Open the downloaded `.json` in Notepad, select all, copy, paste |
   | `ADMIN_EMAILS` | Superadmin emails, comma-separated |
   | `SEED_ADMIN_EMAIL` | The first admin's email (also in `ADMIN_EMAILS`) |
   | `SEED_ADMIN_PASSWORD` | A strong password for that admin (12+ characters) |
   | `BREVO_API_KEY`, `EMAIL_FROM` | For real emails (application received, approved, confirmed with QR ticket). See **Email** below. Leave empty to skip |
3. **Apply**. The build (5–10 min) seeds the Launch Event, team and projects into Firestore (only the first time; later deploys leave them alone) and creates your admin. On every deploy the first admin's password is reset to `SEED_ADMIN_PASSWORD`, so to recover the login, change it on Render and redeploy.
   **Email (Brevo, free):** sign up at [brevo.com](https://www.brevo.com) with the group's Gmail → **Senders, domains & dedicated IPs → Senders → Add a sender** with that Gmail address and click the link Brevo emails you → **SMTP & API → API keys → Generate a new API key**. On Render set `BREVO_API_KEY` to that key and `EMAIL_FROM` to `AWS SBG SJBIT <that-address@gmail.com>`. Render's free plan blocks SMTP ports, so Gmail SMTP / app passwords will not work there; Brevo's API does. Ask participants to check Spam/Promotions for the first email.
   **How sending works:** every email is stored in an outbox (`sbg_emails`) and tried straight away. If Brevo fails it is retried after 1, 2, 4 and 8 minutes (5 attempts); a 429 waits as long as Brevo asks. Retries run from the hourly job, from `POST /api/internal/send-emails` (Bearer `CRON_SECRET`) and whenever an admin opens the panel. At most `EMAIL_DAILY_CAP` emails go out per UTC day. **Admin → Emails** shows every email with its status and error, and has Resend, Retry failed and "Send test email to me" buttons. Stored emails are deleted after 30 days.
   **Bounces (recommended):** set `BREVO_WEBHOOK_SECRET` on Render to a long random string. In Brevo → **Transactional → Settings → Webhook → Add a new webhook**, URL `https://<render-app>/api/webhooks/brevo?token=<that secret>`, events **Hard bounce**, **Spam**, **Invalid email**, **Blocked**, **Unsubscribed**. Those addresses go on the suppression list in Admin → Emails.
4. Check `https://awssbg-sjbit.onrender.com/api/public/live` shows JSON, then sign in at **https://awssbg-sjbit.web.app/admin**.
5. If Render gave a different URL: in **Environment**, set `NEXT_PUBLIC_API_BASE` and `NEXTAUTH_URL` to it and redeploy, then run `FRONTEND_API_BASE=<that URL> npm run deploy:frontend` and update the `/admin` redirect in `firebase.json`.

The free Render plan sleeps after ~15 minutes idle (the first request then takes 30–60 s; the form tells people to wait). Data is safe in Firestore regardless.

### Step 3: Firebase Hosting (frontend)

```bash
npm run deploy:frontend
```

### Step 4: Scheduled reminders (GitHub Actions)

GitHub repo → **Settings → Secrets and variables → Actions**: add `SITE_URL` (the Render URL) and `CRON_SECRET` (copy from Render → Environment). [`.github/workflows/cron.yml`](.github/workflows/cron.yml) calls `/api/cron` hourly (reminders, expiries and email retries).

## Quality

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run test:firestore   # same suite against the Firestore emulator (needs Java 21 + firebase-tools)
```

The tests ([`tests/`](tests)) cover seat allocation under concurrent approvals, quotas, capacity overrides, every status transition, duplicate prevention (including races), Meetup CSV parsing and matching, check-in double-scan prevention, reminder/expiry jobs, Meetup-link visibility, the IST calendar file and Google link, agenda overlap/window rules and reordering, speaker photo checks, FAQ seeding and TODO hiding, volunteer applications (duplicates, open/close, filters, CSV) and visit counting.

Security: server-side Zod validation and role checks on every mutation; seat counts and statuses are never taken from the client; same-origin checks plus JSON-only bodies on public POSTs; server actions have built-in origin checks; DB-backed rate limits; honeypots; bcrypt passwords; httpOnly secure cookies; strict security headers (CSP, HSTS, frame-ancestors); CSV formula-injection protection; audit log of admin actions; admins can erase a person's data.

## Project structure

```
app/(site)/        public pages (layout with header, footer, cursor effects)
app/admin/         login + (panel)/ dashboard pages, actions.ts (server actions)
app/api/           public APIs (register, status, seats, ics, tickets, contact, volunteer, track, cron) + admin APIs
components/        ui/, site/, home/, events/, admin/, motion/
content/           editable copy and seed data (TODOs live here)
lib/domain/        pure logic: statuses, seats, ids
lib/repo/          database access (repository layer)
lib/services/      registration workflow, agenda, speakers, FAQ, volunteers, visit tracking
lib/meetup/        CSV parsing/matching + MeetupVerifier
lib/email/         Resend sender + templates
lib/data/          DataStore interface + Firestore (production) and Prisma/SQLite (local) stores
prisma/            SQLite schema, migrations, seed (the seed writes to whichever store is active)
tests/             Vitest suites
scripts/           build-frontend (static Firebase build), create-admin
firebase.json      Firebase Hosting config for the static frontend
render.yaml        Render blueprint for the backend
```

## Pre-launch checklist

Everything below is a `TODO` placeholder today. Sections with nothing published stay hidden, so the site never shows made-up content.

**Launch Event content**

- [ ] **Agenda** (Admin → Agenda): eight draft slots were seeded (1:30–4:30 PM IST) with `TODO` titles. Replace the titles and descriptions (Opening, Session 1, Session 2, Closing, check-in process, networking format), link speakers, then publish each slot. The agenda section appears on the event page and home page once one slot is published.
- [ ] **Speakers** (Admin → Speakers): Thejashree Chandrakumara (Solutions Architect, AWS) is a draft until confirmed. Add her photo, bio and talk title, then publish. Add any other speakers the same way.
- [ ] **FAQ answers** (Admin → FAQ): three questions are drafts until confirmed: *Who can attend?* (eligibility: other colleges, year or branch limits), *Is it free?* (cost) and *Do I need AWS experience?*. Edit the answer, remove the `TODO`, then publish. Anything still containing `TODO` is never shown.
- [ ] **Venue hall**: the event config says “CSE Seminar Hall, CSE and ISE Block” (Admin → Events & seats → Hall / room). Confirm it; it appears in the FAQ, calendar files and the Registration QR poster.
- [ ] **Volunteer roles**: describe what Technical, Corporate and Creatives volunteers do, plus example sub-roles, in `content/volunteer.ts` (hidden while `TODO`). Close applications in Admin → Settings if you are not recruiting yet (they are open by default).
- [ ] Print the Registration QR poster (Admin → Overview → Download promo QR) once the details above are final.

**Site**

- [x] Photos for every team member (new ones: upload in Admin → Team, or add to `Pictures/`)
- [ ] LinkedIn/GitHub links (Admin → Team)
- [ ] Co-Lead for Social Media, Marketing & Outreach (shown as an open position until decided)
- [ ] GitHub org link in `content/site.ts` (hidden until set)
- [ ] Group contact email in `content/site.ts` (`contactEmail`)
- [ ] Add the group's real projects (Admin → Projects); only this website is listed so far
- [ ] Confirm the postal address and map pin, and the data-retention period in the Privacy Policy
- [ ] Resend API key and a verified sending domain, so emails are actually delivered
- [ ] Logo: the current pixel-chip mark is in `components/site/logo.tsx` and `app/icon.svg`
