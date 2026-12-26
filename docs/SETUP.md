# Setup and deployment

This takes about an hour the first time. Do the steps in order. You don't need to write any code.

You will create four free accounts: **GitHub**, **Supabase**, **Cloudflare** (for Turnstile) and **Resend** (for email), plus **Netlify** or **Vercel** for hosting.

Keep a private note of every key as you go. Never put a secret key in the code, the README or a chat.

---

## 1. Put the code on GitHub

1. Create a new repository on github.com (private is fine).
2. Upload the contents of this folder, or push it with Git.
3. Check that no `.env` file was uploaded. Only `.env.example` files should be there.

## 2. Create the Supabase project

1. Sign in at supabase.com and create a new project. Choose the region closest to Nigeria that is offered (for example Europe West). Save the database password somewhere safe.
2. Open **Project Settings → API Keys** and copy:
   - the **Project URL**, for example `https://abcd1234.supabase.co`
   - the **publishable key** (`sb_publishable_...`). On older projects this is called the **anon** key.
3. Do **not** copy the secret key or service_role key anywhere. The Edge Functions receive it automatically.

## 3. Create the database

**Option A, in the browser (simplest)**

1. Open **SQL Editor → New query**.
2. Paste the whole of `supabase/migrations/20261222000100_schema.sql` and click **Run**.
3. New query again: paste `supabase/migrations/20261222000200_functions_security.sql` and **Run**.
4. New query again: paste `supabase/migrations/20261223000100_matches_tags.sql` and **Run**. This adds instant matches, match alerts and QR tags.
5. New query again: paste `supabase/migrations/20261224000100_roles.sql` and **Run**. This adds the maintenance manager and analyst roles. It must run on its own, before the next one.
6. New query again: paste `supabase/migrations/20261224000200_issues_command.sql` and **Run**. This adds Campus Issues (switched off), the command-centre numbers and the new settings.
7. New query again: paste `supabase/migrations/20261225000100_blocks_reminders.sql` and **Run**. This adds the block list and the campus issue reminders.
8. New query again: paste `supabase/seed.sql` and **Run**.

Already set up before? Run only the files you haven't run yet, in order, then deploy the functions again (section 8, Edge Functions).

**Option B, with the Supabase CLI**

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

Then paste `supabase/seed.sql` into the SQL Editor and click **Run**.

Check: **Table Editor** should show `lf_reports`, `categories` (13 rows), `locations` (15 rows), `tags`, `issues` and the rest. **Storage** should show three buckets: `report-uploads` (private), `public-photos` (public) and `issue-uploads` (private).

## 4. Lock down sign-ups and set your address

1. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Only people you invite can get an account.
2. Keep **Email** sign-in on.
3. **Authentication → URL Configuration**:
   - **Site URL**: your live address, for example `https://afit-lostfound.netlify.app` (you can update this after step 9).
   - **Redirect URLs**: add `https://YOUR-SITE/admin/set-password` and, for testing, `http://localhost:5173/admin/set-password`.

## 5. Create the main administrator

1. **Authentication → Users → Add user → Create new user**. Enter your email and a strong password, and tick **Auto confirm user**.
2. Open **SQL Editor** and run, with your own name and email:

```sql
insert into public.admins (user_id, full_name, email, role)
select id, 'Muhammadmustapha Yusuf', email, 'admin'
from auth.users where email = 'your-email@example.com';
```

From now on, invite moderators from the dashboard (**Team → Invite someone**).

## 6. Cloudflare Turnstile (bot protection)

1. Sign in at dash.cloudflare.com, open **Turnstile → Add widget**.
2. Name it `AFIT Lost & Found Hub`. Add your hostnames: your Netlify or Vercel domain, and `localhost` for testing.
3. Widget mode: **Managed**.
4. Copy the **Site key** (public) and the **Secret key** (private).

For local testing you can use Cloudflare's test keys: site key `1x00000000000000000000AA` with secret key `1x0000000000000000000000000000000AA` (always passes).

## 7. Resend (email)

1. Sign up at resend.com and create an **API key**.
2. To email anyone, verify a domain you own under **Domains**, then use a sender like `AFIT Lost & Found Hub <noreply@yourdomain.com>`.
3. Without a domain, Resend only delivers to your own account email. The site still works; other emails are logged as failed in **Dashboard → Email log**.

## 8. Edge Functions (server logic)

Install nothing globally; `npx` downloads the Supabase CLI when needed.

1. Copy `supabase/functions/.env.example` to `supabase/functions/.env` and fill it in:
   - `SITE_URL`: your live address, no slash at the end
   - `ALLOWED_ORIGINS`: the same address (add more, comma separated, if needed)
   - `HASH_SECRET`: a long random string. Generate one with `openssl rand -base64 48`, or a password manager. **Never change it after launch**, or existing private links stop working.
   - `TURNSTILE_SECRET_KEY`: from step 6
   - `RESEND_API_KEY` and `EMAIL_FROM`: from step 7
   - `CRON_SECRET`: another long random string
2. Upload the secrets and deploy all seven functions:

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy
```

`supabase/config.toml` already sets `verify_jwt = false` for each function. That is intended: public functions check Turnstile and rate limits themselves, and staff functions check the signed-in user themselves.

Check: **Edge Functions** should list `submit-report`, `submit-claim`, `flag-report`, `manage-report`, `admin-action`, `admin-users`, `tags`, `issues` and `cron-daily`.

## 9. Host the website

**Netlify**

1. **Add new project → Import an existing project → GitHub**, choose the repository.
2. Build command `npm run build`, publish directory `dist` (already in `netlify.toml`).
3. **Site configuration → Environment variables**, add:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your publishable key (or `VITE_SUPABASE_ANON_KEY` for an anon key)
   - `VITE_TURNSTILE_SITE_KEY` = the Turnstile site key
4. Deploy. Then rename the project (for example `afit-lostfound`) so the address is easy to share.

**Vercel** works the same way: import the repository, add the same three environment variables, deploy. `vercel.json` handles routing and security headers.

If the address changed, update `SITE_URL` and `ALLOWED_ORIGINS` (step 8, then run `npx supabase secrets set --env-file supabase/functions/.env` again) and the Auth URLs (step 4).

## 10. Schedule the daily job

The daily job expires old posts, emails renewal reminders, and deletes personal data and photos once the retention period has passed.

**Option A, inside Supabase:** turn on the `pg_cron` and `pg_net` extensions (**Database → Extensions**), then edit and run `supabase/cron.sql.example` in the SQL Editor.

**Option B, any cron service:** send a daily `POST` to `https://YOUR-PROJECT-REF.supabase.co/functions/v1/cron-daily` with the header `x-cron-secret: YOUR-CRON-SECRET` and body `{}`.

## 11. Final checks

Open your site in a private browser window and:

- [ ] Post a found item with a photo. You get a reference code and private link, and an email if you gave one.
- [ ] Sign in at `/admin`. The post is under **Posts → To review**. Approve it.
- [ ] The post appears under **Browse**, with its photo.
- [ ] Claim it from another browser or phone. The claim appears under **Claims** with the hidden detail beside the answer.
- [ ] Approve the claim, then **Record handover**. The public post shows "Returned".
- [ ] Open the private link, edit and close a post.
- [ ] Check **Email log** for sent emails, and **Audit log** for your actions.
- [ ] In **Settings**, set the real contact email and WhatsApp number, and the safe handover places.
- [ ] In **Locations**, replace the starter list with real, well-known places on campus.
- [ ] Post a lost item with your email, then post and approve a matching found item. You get a "A found item may be yours" email.
- [ ] Make a QR tag at `/tags`, scan the sticker with another phone and send a message. You get a "Someone found your…" email.
- [ ] Print a poster from **Dashboard → Posters** and scan it. The found-item form opens with that place filled in.
- [ ] Start a report, switch on airplane mode, tap "Save to send later", switch it off, and finish sending from the notice.
- [ ] Invite one test account per role (moderator, maintenance manager, analyst) and check each sees only its own menu.
- [ ] Block a test claim from **Claims → Block this person**, check that phone gets the polite refusal, then lift it under **Blocked**.
- [ ] Leave **Settings → Campus Issues** off until AFIT formally approves it. When it is approved: set `emergency_contact`, give the maintenance team their accounts, then switch it on.

## Local development

```bash
npm install
cp .env.example .env.local     # fill in, or leave empty for demo mode
npm run dev
```

To run the functions locally you need Docker and `npx supabase start`, then `npx supabase functions serve --env-file supabase/functions/.env`.
