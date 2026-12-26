# Troubleshooting

| Problem | Likely cause | Fix |
| --- | --- | --- |
| The site shows "Demo mode" | The website's environment variables are missing | Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Netlify or Vercel, then redeploy. Variables only apply to new builds. |
| "The security check failed" on every form | Turnstile keys don't match, or the domain isn't on the widget | Check the site key (website) and secret key (function secrets) come from the same widget, and your domain is listed in the widget's hostnames. |
| "Something went wrong" when posting | A function secret is missing | In Supabase, **Edge Functions → submit-report → Logs**. "HASH_SECRET must be set" or "TURNSTILE_SECRET_KEY is not set" means step 8 of the setup was skipped. |
| Forms fail with a CORS error in the browser console | `SITE_URL` / `ALLOWED_ORIGINS` don't match the site's address | Set them to the exact address (with `https://`, no slash at the end) and run `npx supabase secrets set --env-file supabase/functions/.env` again. |
| Requests to functions return 401 | `verify_jwt` is on for that function | Deploy with the included `supabase/config.toml`, or switch off "Enforce JWT verification" for the function in the dashboard. |
| "You have sent too many requests today" | The daily limit was reached (often while testing) | Raise the limits in **Settings**, or wait until tomorrow. Limits reset every 24 hours. |
| Photos don't appear on approved posts | The category is marked sensitive, or the upload failed on a weak connection | Check the post in the dashboard: private photos show "Private". Sensitive categories (ID and bank cards) never show photos publicly, on purpose. |
| No emails arrive | Resend key missing, or the sending domain isn't verified | **Dashboard → Email log** shows "skipped" (no key) or "failed" with the reason. Without a verified domain, Resend only sends to your own address. |
| A moderator can't sign in | Their account isn't in the team list, or access was turned off | Main administrator: **Team** page. Invites expire, so send a new one if needed. |
| "This account does not have team access" | The user exists in Supabase Auth but not in the `admins` table | Invite them from **Team**, or for the first admin run the SQL in setup step 5. |
| Invite or reset email link opens the home page | Redirect URL not allowed | Add `https://YOUR-SITE/admin/set-password` under **Authentication → URL Configuration → Redirect URLs**. |
| Someone lost their private link | Links can't be recovered because only a hash is stored | Find the post by reference code in the dashboard and make the change for them, after checking it's really them (ask for details only they would know). |
| Posts never expire | The daily job isn't scheduled | Set up step 10 of the setup. Test it by sending the request once by hand. |
| Pages show 404 when refreshed | The host isn't sending all routes to `index.html` | Netlify uses `netlify.toml` and `public/_redirects`; Vercel uses `vercel.json`. Make sure they were uploaded. |
| Changes don't appear after a new deploy | The phone is showing the saved offline copy | The site updates itself on the next visit. Close the tab and open it again, or pull down to refresh twice. |
| The site doesn't work offline | It hasn't been opened online yet on that phone, or the browser is in private mode | Open the site once with a connection and wait for it to load fully. Private windows don't keep offline copies. |
| Nobody gets match alert emails | The lost post owner left no email or unticked alerts, the lost post isn't approved yet, or the match score is below the level in Settings | Check **Email log** for `match_alert` entries. Lower `match_alert_min_score` a little if real matches are missed. |
| Scanning a QR tag says it does not exist | The owner deleted the tag, or the sticker was printed from a different site address | Tags are tied to the address the sticker was printed from. Reprint stickers after moving to a new domain. |
| The "Share" button doesn't appear on the ticket or status card | The browser can't share files (most computers, some older phones) | Use **Save image**, then share the picture from the gallery. |
| Posters or stickers print too small or too large | The print settings scale the page | Print at 100% / "Actual size", not "Fit to page". |
| "A new version of the hub is ready" keeps showing | A new deploy is waiting for the phone to refresh | Tap **Refresh**. It only waits so nobody loses a half-filled form. |
| A draft disappeared | Browser data was cleared, or it was a private window | Drafts live only on that phone. Private windows don't keep them. |
| "Campus issue reporting is not switched on yet" | Campus Issues is off | Expected until AFIT approves it. The main administrator turns it on in **Settings**. |
| A team member sees "Your role does not include this" | Their role doesn't cover that page | Change their role in **Team**, for example to Maintenance manager for Campus Issues. |
| The public sees "We’ll be back shortly" | The temporary maintenance page is on | Turn it off in **Settings → Big switches**. |
| Someone says the site won’t accept anything from them | Their phone or email address is blocked | Check **Blocked**. If it was a mistake, choose **Lift block**. |
| No reminder emails about campus issues | Campus Issues is off, nothing is overdue, or the daily job isn’t scheduled | Check **Settings**, then that `cron-daily` runs (see `supabase/cron.sql.example`). |
| The menu briefly shows an old setting after a change | The phone uses its saved copy of the public settings until the fresh ones arrive | It corrects itself within a second. Nothing private is saved. |
