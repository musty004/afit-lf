# AFIT Lost & Found Hub

A mobile-first web app where students, staff and visitors at AFIT can report lost and found items, search what has been handed in, and get items back safely. No public accounts: people post with a few details and manage their post with a private link.

> A student project, designed and built by Muhammadmustapha Yusuf. This platform is not an official AFIT administrative system unless formally approved. It does not use the AFIT crest, seal or official logo anywhere.

## What it does

**For the public (no sign-in)**
- Report a lost or found item in five short steps (item, place and time, photos and private details, contact, review), with auto-saved drafts, quick-pick places, a duplicate check before sending, photo compression and an upload progress bar
- See matching items while typing, on the confirmation page, on every item page, and by email later
- Browse with Lost, Found, Being claimed and Returned tabs; filter by category, place, date and strong matches; sort by newest, recently updated, oldest or strongest match; card or compact list view; a filter drawer on phones
- Item pages with a "where it stands" timeline, possible matches, related items, WhatsApp sharing, a status card picture and safety reminders
- Claim a found item ("This is mine") or tell the owner of a lost item "I found this"; claims can be prepared offline
- Free QR tags with a PNG sticker, a printable A4 PDF sheet, scan history, a category, "I got it back", and an on/off switch
- Campus Issues (switched off until approved): report broken lights, plumbing, unsafe areas and more, anonymously if wanted, with photos or a short video, and follow each issue's public timeline
- "On this phone": drafts, posts, QR tags and issue reports made on that phone, available offline

**For the team (signed in)**, with four roles:

| Role | Can do |
| --- | --- |
| Main administrator | Everything, including settings, the team, categories, locations and the audit log |
| Moderator | Posts, claims, possible matches, flags, expiring posts, handovers, QR tags and scans, posters, email log, the block list; can hide spam issues |
| Maintenance manager | Campus Issues only: status, assignment, urgency, internal notes, resolution photos, duplicates. Never sees lost-and-found contact details |
| Read-only analyst | Dashboard numbers and charts only. Never sees names or contact details |

- A command-centre overview: what needs attention, Campus Issues performance (open, critical, time to first response, time to fix), recovery numbers (returns, approval rate, average days to return, QR scans and recoveries) and charts
- Big switches in Settings: **Campus Issues** (off by default) and a **temporary maintenance page** for the public
- Record handovers with a required ID check (ID numbers are never stored); export posts as CSV (public fields only)
- **Block list for repeat offenders.** Every claim, post and campus issue shows what else came from the same phone (for example "3 claims, 2 rejected"). Moderators can block that phone, and its email address, for 7, 30 or 90 days or until lifted. Blocked people get a polite refusal; networks are never blocked. Lift blocks under **Blocked**.
- **Reminders for campus issues nobody has answered.** Issues waiting more than 48 hours for a first response (12 hours if critical) are listed on the dashboard, and the maintenance team gets one email each morning about them. Change the hours in Settings (`issue_reminder_hours`).

## How fraud and spam are kept down without logins

- Nothing is public until a moderator approves it
- Cloudflare Turnstile on every public form, plus a hidden honeypot field
- Daily limits per device and per network (only hashes are stored, never raw IP addresses)
- Required fields and minimum description lengths; public text that looks like a phone number or email is blocked
- Finders add a hidden detail that only the owner would know; claimants must answer it, and only staff see both
- Handovers in person, with an ID check recorded in the dashboard
- Three reports from different devices hide a post automatically until reviewed
- Posts expire after 60 days unless renewed
- Private links are 43 random characters; only a salted SHA-256 hash is stored
- Every team action is written to the audit log
- Each team role reads only what it needs, enforced by Row Level Security in the database, not just by hiding buttons
- Phones and email addresses that keep sending fake claims or posts can be blocked. Only salted hashes are kept; the team sees counts, never the hashes

## What makes it different

- **Instant matches.** While someone fills in a lost-item report, the form already shows found items that look like theirs. After posting they see possible matches, and if they leave an email they are alerted when a matching found item goes live. Scoring is in `supabase/migrations/20261223000100_matches_tags.sql` and mirrored in `_shared/logic.ts` (the tests check both give the same numbers).
- **QR tags.** Students print a free sticker for their things at `/tags`. A finder who scans it lands on `/t/TG-XXXXXX`, says where they found it, and the owner is emailed. Neither sees the other's details unless the finder chooses to share a contact. Owners manage tags from a private link.
- **Drop-point posters.** `/poster?location=ID` prints an A4 poster whose QR opens the found form with that place filled in.
- **Moments to share.** A boarding-pass claim ticket after posting, a 1080 × 1920 WhatsApp status card for every post, and a "Returned" stamp on returned items. All are drawn in the browser, so they work offline.

## Offline first

- The app shell, How it works, the safety page and every page and photo already opened work without data. It installs like an app.
- Reports, claims and campus issues are saved on the phone as people type (IndexedDB). Offline, the button says "Save to send later" and the form says: "You are offline. Your draft is saved on this device and will be ready to submit when you reconnect." Nothing is shown as sent until it is.
- When the connection returns, a notice says the draft is ready, and one tap finishes sending. Sending is a deliberate tap rather than silent background sync, because every public submission must pass a fresh bot check.
- When a new version is deployed, a "new version ready, Refresh" notice appears instead of reloading under someone's half-filled form.
- Private team data and other people's details are never cached on phones.

## Look, offline use and images

- **Dark mode first.** The site opens in dark mode. The sun and moon button in the header switches to light mode, and the choice is remembered on that phone.
- **Works offline.** After the first visit, the site is saved on the phone. Without a connection, people can still open the site and every item they have already viewed, with its photos. Posting and claiming need a connection, and a banner says so. On Android, people can also install it like an app (menu → "Install the app on this phone").
- **Images.** Posts without a photo show a drawing of their category, labelled "Illustration, no photo yet". In demo mode the sample posts use these drawings as photos, labelled "Sample image". The drawings are in `public/demo/`.

## Technology

| Part | Choice |
| --- | --- |
| Website | React 19, Vite, TypeScript, Tailwind CSS 4, React Router, Lucide icons, Recharts |
| Database | Supabase PostgreSQL with Row Level Security on every table |
| Server logic | 9 Supabase Edge Functions (Deno), with a daily job for expiry, reminders and clean-up |
| Storage | Supabase Storage: private report uploads, public approved photos, private Campus Issues uploads |
| Offline | Service worker (Workbox via vite-plugin-pwa), IndexedDB drafts |
| Staff sign-in | Supabase Auth (public sign-ups switched off) |
| Bot protection | Cloudflare Turnstile |
| Email | Resend |
| Hosting | Netlify or Vercel |

## Try it now (demo mode)

With no Supabase settings, the site runs entirely in your browser with sample data.

```bash
npm install
npm run dev
```

Open http://localhost:5173. For the dashboard, go to `/admin` and use the password `demo` with one of these emails to see each role:

| Email | Role |
| --- | --- |
| `admin@example.com` | Main administrator |
| `moderator@example.com` | Moderator |
| `maintenance@example.com` | Maintenance manager |
| `analyst@example.com` | Read-only analyst |

To preview Campus Issues, sign in as the administrator and turn it on in Settings. Demo data is saved in your browser only. The home page's activity numbers are labelled as sample data in demo mode.

## Going live

Follow **[docs/SETUP.md](docs/SETUP.md)**, step by step. It takes about an hour. You will need to provide:

| Value | Where it goes |
| --- | --- |
| Supabase project URL and publishable key | Netlify or Vercel environment variables |
| Turnstile site key | Netlify or Vercel environment variables |
| Turnstile secret key | Supabase function secrets |
| Resend API key and sender address | Supabase function secrets |
| Your website address | Supabase function secrets and Auth settings |
| Two long random strings (`HASH_SECRET`, `CRON_SECRET`) | Supabase function secrets |
| Main administrator's email | Supabase Auth, then one SQL line |
| Agreed campus locations and contact details | The dashboard (Locations and Settings) |
| Campus security or emergency number (only if you turn on Campus Issues) | The dashboard (Settings, `emergency_contact`) |

## Project layout

```
src/                      the website
  pages/                  public pages
  pages/admin/            the team dashboard (loaded only when opened)
  components/             shared UI
  lib/api/                live (Supabase) and demo data layers behind one interface
supabase/
  migrations/             database tables, security rules, functions, storage buckets
  seed.sql                starter categories, locations and settings
  functions/              Edge Functions and their shared code
  functions/_shared/      validation and rules shared by the website and the server
  config.toml             function settings for the Supabase CLI
  cron.sql.example        optional daily job scheduled inside Supabase
tests/                    unit tests for validation and status rules
docs/                     setup guide, moderation checklist, troubleshooting
```

## Checks

```bash
npm run typecheck        # TypeScript for the website
npm test                 # unit tests (validation, status rules, match scoring, tags)
npm run build            # production build
npm run lint:functions   # type-check the Edge Functions (needs Deno)
```

Browser tests run against the demo build: `npm run build && npx vite preview --port 4173`, then
`node e2e/demo-flow.mjs` (posting, claims, moderation, handovers), `node e2e/features.mjs`
(matches, tickets, status cards, QR tags, posters), `node e2e/upgrade.mjs` (step-by-step reports,
offline drafts, browse, Campus Issues, roles, the maintenance page, and an accessibility scan with axe-core)
and `node e2e/blocking.mjs` (block list, overdue issue reminders, saved settings).
They need `playwright-core`, `axe-core` and Chrome.

## More

- [docs/SETUP.md](docs/SETUP.md): full setup and deployment
- [docs/MODERATION.md](docs/MODERATION.md): privacy and moderation checklist for the team
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md): common problems and fixes
