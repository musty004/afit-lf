# AFIT Lost & Found Hub

A mobile-first web app where students, staff and visitors at AFIT can report lost and found items, search what has been handed in, and get items back safely. No public accounts: people post with a few details and manage their post with a private link.

> A student project, designed and built by Muhammadmustapha Yusuf. This platform is not an official AFIT administrative system unless formally approved. It does not use the AFIT crest, seal or official logo anywhere.

## What it does

**For the public (no sign-in)**
- Report a lost item or a found item, with up to 3 photos (compressed on the phone before upload)
- Browse and search approved posts, with filters for lost or found, category, place, date and status
- Claim a found item ("This is mine") or tell the owner of a lost item "I found this"
- Report a suspicious post
- Share any post to WhatsApp
- Edit, close or renew their own post through a private link and reference code (for example `LF-4821`)

**For the team (signed in)**
- Overview of posts to review, claims, flagged posts, expiring posts and returns, with charts
- Approve, reject, hide, restore, edit, close or delete posts
- Compare each claim with the finder's hidden detail, then approve, reject or ask for more information
- Record handovers, with a required ID check (ID numbers are never stored)
- Manage categories, campus locations, team members, settings, and see the email and audit logs
- Export posts as CSV (public fields only)

Two roles: the **main administrator** (everything) and **moderators** (moderation, claims, handovers if allowed, stats).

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

## What makes it different

- **Instant matches.** While someone fills in a lost-item report, the form already shows found items that look like theirs. After posting they see possible matches, and if they leave an email they are alerted when a matching found item goes live. Scoring is in `supabase/migrations/20261223000100_matches_tags.sql` and mirrored in `_shared/logic.ts` (the tests check both give the same numbers).
- **QR tags.** Students print a free sticker for their things at `/tags`. A finder who scans it lands on `/t/TG-XXXXXX`, says where they found it, and the owner is emailed. Neither sees the other's details unless the finder chooses to share a contact. Owners manage tags from a private link.
- **Drop-point posters.** `/poster?location=ID` prints an A4 poster whose QR opens the found form with that place filled in.
- **Moments to share.** A boarding-pass claim ticket after posting, a 1080 × 1920 WhatsApp status card for every post, and a "Returned" stamp on returned items. All are drawn in the browser, so they work offline.

## Look, offline use and images

- **Dark mode first.** The site opens in dark mode. The sun and moon button in the header switches to light mode, and the choice is remembered on that phone.
- **Works offline.** After the first visit, the site is saved on the phone. Without a connection, people can still open the site and every item they have already viewed, with its photos. Posting and claiming need a connection, and a banner says so. On Android, people can also install it like an app (menu → "Install the app on this phone").
- **Images.** Posts without a photo show a drawing of their category, labelled "Illustration, no photo yet". In demo mode the sample posts use these drawings as photos, labelled "Sample image". The drawings are in `public/demo/`.

## Technology

| Part | Choice |
| --- | --- |
| Website | React 19, Vite, TypeScript, Tailwind CSS 4, React Router, Lucide icons, Recharts |
| Database | Supabase PostgreSQL with Row Level Security on every table |
| Server logic | 7 Supabase Edge Functions (Deno) |
| Storage | Supabase Storage: private uploads bucket, public bucket for approved photos |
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

Open http://localhost:5173. For the dashboard, go to `/admin` and sign in with any email and the password `demo`. Demo data is saved in your browser only.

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
`node e2e/demo-flow.mjs` (posting, claims, moderation, handovers) and `node e2e/features.mjs`
(matches, tickets, status cards, QR tags, posters). They need `playwright-core` and Chrome.

## More

- [docs/SETUP.md](docs/SETUP.md): full setup and deployment
- [docs/MODERATION.md](docs/MODERATION.md): privacy and moderation checklist for the team
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md): common problems and fixes
