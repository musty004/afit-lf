// End-to-end test of the block list, overdue campus issue reminders and the saved public settings.
// Usage: npm run build && npx vite preview --port 4173, then: CHROME_PATH=/path/to/chrome node e2e/blocking.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const B = process.env.BASE_URL ?? 'http://localhost:4173';
const shots = process.env.SHOTS_DIR ?? 'e2e/screenshots';
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
const results = [];
const ok = (name, cond) => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
const seen = (p, sel, timeout = 6000) => p.waitForSelector(sel, { timeout }).then(() => true).catch(() => false);
const watch = (p) => { p.on('pageerror', (e) => errors.push(`${p.url()} :: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${p.url()} :: ${m.text()}`); }); };

// One browser holds both the team dashboard and the public site, so the demo data is shared.
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const d = await ctx.newPage(); watch(d);
async function login(email) {
  await d.goto(B + '/admin/login'); await d.getByLabel(/email/i).fill(email); await d.getByLabel(/password/i).fill('demo');
  await d.getByRole('button', { name: /sign in/i }).click(); await d.waitForSelector('nav[aria-label="Dashboard"]');
}
async function logout() { await d.goto(B + '/admin'); await d.locator('button:has-text("Sign out")').first().click(); await d.waitForSelector('text=Team sign-in'); }
async function makeTag(label) {
  await d.goto(B + '/tags'); await d.waitForSelector('h1');
  await d.getByLabel('Item name').fill(label);
  await d.getByLabel('Your name').fill('Tag Owner');
  await d.getByRole('textbox', { name: 'Email' }).fill('owner@example.com');
  await d.getByLabel(/I agree to the/).check();
  await d.click('button:has-text("Make my free tag")');
  return Promise.race([
    d.waitForSelector('text=is ready', { timeout: 8000 }).then(() => 'made'),
    d.waitForSelector('text=We can’t accept this from you', { timeout: 8000 }).then(() => 'blocked'),
  ]).catch(() => 'nothing');
}

// --- Moderator: history and blocking from a claim ---
await login('moderator@example.com');
ok('Blocked page in the moderator menu', await d.locator('nav[aria-label="Dashboard"] a:has-text("Blocked")').count() === 1);
await d.goto(B + '/admin/claims'); await d.waitForSelector('text=From this phone');
ok('claims show what else came from the same phone', await d.getByText(/From this phone: \d+ claim/).count() > 0);
await d.screenshot({ path: `${shots}/b-claim-history.png`, fullPage: true });
await d.getByRole('button', { name: 'Block this person' }).first().click();
await d.waitForSelector('text=Networks are never blocked');
ok('block dialog explains what happens', await d.getByText('What they already sent is not changed').count() === 1);
await d.getByLabel('Reason (team only)').fill('no');
await d.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
ok('a reason is required', await seen(d, 'text=Write a short reason'));
await d.getByLabel('Reason (team only)').fill('Third false claim this month');
await d.getByLabel('For how long').selectOption('7');
await d.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
ok('claim shows Blocked after blocking', await seen(d, 'text=Blocked. They will be told'));
await d.goto(B + '/admin/blocked'); await d.waitForSelector('text=Third false claim this month');
ok('Blocked page lists it with who and how long', await d.getByText(/by Demo Moderator .* ends /).count() === 1);
await d.screenshot({ path: `${shots}/b-blocked.png`, fullPage: true });
await d.getByRole('button', { name: 'Lift block' }).click();
await d.waitForSelector('text=Nobody is blocked');
await d.getByRole('button', { name: /Everything/ }).click();
ok('lifted block kept in history', await d.getByText('Lifted', { exact: true }).count() === 1);

// --- Moderator blocks the phone of a post this browser sent; the public site refuses it ---
await logout();
const before = await makeTag('Blue water bottle');
ok('QR tag works before any block', before === 'made');
await d.goto(B + '/report/found'); await d.waitForSelector('text=Step 1 of 5');
await d.evaluate(() => {
  // Shortcut for the test: put a post from this phone into the demo data, as the form would.
  const s = JSON.parse(localStorage.getItem('lfhub-demo-v4'));
  const dev = localStorage.getItem('lfhub-device');
  const id = crypto.randomUUID();
  const t = new Date().toISOString();
  s.reports.unshift({ id, ref_code: 'LF-7777', kind: 'found', status: 'pending', title: 'Suspicious found phone', category_id: 1,
    description: 'A post written only to test blocking from the dashboard.', colour: null, brand: null, location_id: 1, location_detail: null,
    occurred_on: t.slice(0, 10), occurred_time: 'unknown', approved_at: null, expires_at: null, returned_at: null, created_at: t,
    rejection_reason: null, status_before_hidden: null, token: 'x'.repeat(43),
    private: { contact_name: 'Test', contact_email: 'spam@example.com', contact_phone: null, preferred_contact: 'email', private_details: null, hidden_detail: 'x' }, photos: [] });
  (s.devices ??= {})[`report:${id}`] = dev;
  localStorage.setItem('lfhub-demo-v4', JSON.stringify(s));
});
await login('moderator@example.com');
await d.goto(B + '/admin/reports?status=pending'); await d.click('text=Suspicious found phone');
await d.waitForSelector('text=From this phone');
ok('post shows its phone history', await d.getByText('From this phone: 1 post').count() === 1);
await d.getByRole('button', { name: 'Block this person' }).click();
await d.getByLabel('For how long').selectOption('forever');
await d.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
await d.waitForSelector('text=Blocked. They will be told');
await logout();
const blocked = await makeTag('Red umbrella');
ok('blocked phone is refused politely', blocked === 'blocked');
await d.screenshot({ path: `${shots}/b-refused.png`, fullPage: true });
await login('admin@example.com');
await d.goto(B + '/admin/blocked'); await d.getByRole('button', { name: 'Lift block' }).click(); await d.waitForSelector('text=Nobody is blocked');
await d.goto(B + '/admin/audit');
ok('blocks and lifts are in the audit log', await seen(d, 'text=unblock') && await d.getByText('block', { exact: true }).count() >= 1);
await logout();
ok('lifting the block lets them post again', await makeTag('Red umbrella') === 'made');

// --- Overdue campus issues ---
await login('maintenance@example.com');
await d.goto(B + '/admin/issues');
ok('overdue issues listed for maintenance', await seen(d, 'text=still waiting for a first response'));
ok('overdue issue named with its wait', await d.getByText(/IS-2063\), waiting 3 days/).count() === 1);
ok('maintenance cannot block', await d.getByRole('button', { name: 'Block this person' }).count() === 0);
await d.screenshot({ path: `${shots}/b-overdue.png`, fullPage: true });
await d.click('a:has-text("Blocked drain near the cafeteria")'); await d.waitForSelector('text=Update the status');
ok('maintenance issue page has no block panel', await d.getByText('From this phone').count() === 0);
await logout();
await login('moderator@example.com');
await d.goto(B + '/admin/issues');
await d.click('a:has-text("Blocked drain near the cafeteria")'); await d.waitForTimeout(800);
ok('moderator can block from an issue', await d.getByRole('button', { name: 'Block this person' }).count() === 1);
await logout();
await login('analyst@example.com');
ok('analyst overview has no issue titles', await d.getByText('still waiting for a first response').count() === 0 && await d.getByText('Blocked drain').count() === 0);
ok('analyst has no Blocked page', await d.locator('nav[aria-label="Dashboard"] a:has-text("Blocked")').count() === 0);
await logout();

// --- Saved public settings: the menu is right from the first frame ---
await login('admin@example.com');
await d.goto(B + '/admin/settings'); await d.getByRole('switch', { name: 'Campus Issues' }).click(); await d.waitForTimeout(400);
await d.goto(B + '/admin');
ok('overdue issues on the overview once Campus Issues is on', await seen(d, 'text=still waiting for a first response'));
await d.goto(B + '/'); await d.waitForSelector('a:has-text("Campus issues")');
ok('public settings saved on the phone', await d.evaluate(() => Boolean(localStorage.getItem('lfhub-config-demo'))));
// A new tab reads the saved copy before the fresh settings arrive.
const fresh = await ctx.newPage(); watch(fresh);
await fresh.goto(B + '/', { waitUntil: 'domcontentloaded' });
await fresh.waitForSelector('header');
const early = await fresh.locator('header a:has-text("Campus issues"), nav a:has-text("Campus issues")').count();
ok('menu shows saved settings straight away', early > 0);
await fresh.close();

ok('no page or console errors', errors.length === 0);
console.log(results.join('\n'));
if (errors.length) console.log('ERRORS:\n' + errors.join('\n')); else console.log('ERRORS none');
await browser.close();
