// End-to-end test of every main workflow, run against the site in demo mode.
// Usage: npm run build && npx vite preview --port 4173, then in another terminal:
//   npm i -D playwright-core && CHROME_PATH=/path/to/chrome node e2e/demo-flow.mjs
import { mkdirSync } from "node:fs";
import { chromium } from 'playwright-core';
const B = process.env.BASE_URL ?? 'http://localhost:4173';
const shots = process.env.SHOTS_DIR ?? 'e2e/screenshots';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
const results = [];
const ok = (name, cond) => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`); };

async function newPage(mobile = true) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${p.url()} :: ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`${p.url()} :: ${e.message}`));
  return { ctx, p };
}

// ---- Public, phone ----
const { ctx, p } = await newPage(true);
await p.goto(B + '/'); await p.waitForSelector('text=Recently found');
await p.screenshot({ path: `${shots}/m-home.png`, fullPage: true });
ok('home shows found items', await p.locator('a[href^="/item/LF-"]').count() > 0);

await p.goto(B + '/browse?kind=found'); await p.waitForSelector('text=posts');
await p.screenshot({ path: `${shots}/m-browse.png`, fullPage: true });
await p.fill('#browse-q', 'calculator'); await p.click('button:has-text("Search")');
await p.waitForTimeout(500);
ok('search filters to calculator', (await p.locator('a[href^="/item/"]').count()) === 1);

await p.goto(B + '/item/LF-4821'); await p.waitForSelector('h1');
await p.screenshot({ path: `${shots}/m-item.png`, fullPage: true });

// Report found: submit empty first
await p.goto(B + '/report/found'); await p.waitForSelector('text=Step 1 of 5');
await p.click('button[type=submit]:has-text("Next")');
await p.waitForSelector('[aria-invalid="true"]');
const invalid = await p.locator('[aria-invalid="true"]').count();
ok(`empty step shows field errors (${invalid})`, invalid >= 3);
await p.screenshot({ path: `${shots}/m-report-errors.png`, fullPage: true });

await p.getByLabel('Item name').fill('Grey Oraimo power bank');
await p.getByLabel('Category').selectOption({ label: 'Earphones or charger' });
await p.getByLabel('Colour').fill('Grey');
await p.getByLabel('Public description').fill('Grey power bank left on a desk in lecture theatre 2 after the morning class.');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 2 of 5');
await p.getByLabel('Place on campus').selectOption({ label: 'Lecture theatres' });
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 3 of 5');
await p.getByLabel('Hidden detail').fill('Has a small blue sticker underneath');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 4 of 5');
await p.getByLabel('Your name').fill('Test Finder');
await p.getByRole('textbox', { name: 'Email' }).fill('finder@example.com');
await p.click('button[type=submit]:has-text("Review")'); await p.waitForSelector('text=Step 5 of 5');
await p.getByLabel(/I agree to the/).check();
await p.click('button:has-text("Send for review")');
await p.waitForSelector('text=Your report is in');
await p.screenshot({ path: `${shots}/m-report-success.png`, fullPage: true });
const manageUrl = (await p.locator('p.font-mono').textContent()).trim();
const newRef = (await p.locator('strong.font-mono').first().textContent()).trim();
ok(`report submitted ${newRef}`, /^LF-\d{4}$/.test(newRef));

// Manage
await p.goto(manageUrl); await p.waitForSelector('text=Private, only you');
await p.screenshot({ path: `${shots}/m-manage.png`, fullPage: true });
await p.click('button:has-text("Edit my post")');
await p.getByLabel('Colour').fill('Dark grey');
await p.click('button:has-text("Save changes")');
await p.waitForSelector('text=Your changes are saved');
ok('manage edit works', true);
// bad token
await p.goto(manageUrl.replace(/#t=.{5}/, '#t=XXXXX')); await p.waitForSelector('text=couldn’t open');
ok('bad token rejected', true);

// Claim found item LF-4821
await p.goto(B + '/claim/LF-4821'); await p.waitForSelector('h1:has-text("Is this yours")');
await p.getByLabel('Describe your item in detail').fill('Black Tecno Spark with a clear case and a crack on the top left corner.');
await p.getByLabel('What detail would only the owner know?').fill('Lock screen is a red car');
await p.getByLabel('Your name').fill('Owner Person');
await p.getByRole('textbox', { name: 'Email' }).fill('owner@example.com');
await p.locator('input[type=checkbox]').check();
await p.click('button:has-text("Send my claim")');
await p.waitForSelector('text=we got your message');
await p.screenshot({ path: `${shots}/m-claim-success.png`, fullPage: true });
ok('claim submitted', true);

// Flag a post
await p.goto(B + '/item/LF-3307'); await p.waitForSelector('h1');
await p.click('button:has-text("Report this post")');
await p.click('button:has-text("Send report")');
await p.waitForSelector('text=Thank you');
ok('flag submitted', true);

await p.goto(B + '/safety'); await p.waitForSelector('h1');
await p.screenshot({ path: `${shots}/m-safety.png`, fullPage: true });
await p.goto(B + '/nope'); await p.waitForSelector('text=couldn’t find that page');
ok('404 page', true);

// ---- Staff, desktop, same browser storage ----
const desk = await ctx.browser().newContext({ viewport: { width: 1366, height: 900 }, storageState: await ctx.storageState() });
const d = await desk.newPage();
d.on('pageerror', (e) => errors.push(`${d.url()} :: ${e.message}`));
d.on('console', (m) => { if (m.type() === 'error') errors.push(`${d.url()} :: ${m.text()}`); });
await d.goto(B + '/admin'); await d.waitForSelector('text=Team sign-in');
await d.screenshot({ path: `${shots}/d-login.png` });
await d.getByRole('textbox', { name: 'Email' }).fill('admin@example.com');
await d.getByLabel('Password').fill('demo');
await d.click('button:has-text("Sign in")');
await d.waitForSelector('text=Posts to review');
await d.waitForTimeout(600);
await d.screenshot({ path: `${shots}/d-overview.png`, fullPage: true });

await d.goto(B + '/admin/reports'); await d.waitForSelector(`text=${newRef}`);
await d.screenshot({ path: `${shots}/d-reports.png`, fullPage: true });
await d.click(`a:has-text("${newRef}")`);
await d.waitForSelector('button:has-text("Approve and publish")');
await d.screenshot({ path: `${shots}/d-report-detail.png`, fullPage: true });
await d.click('button:has-text("Approve and publish")');
await d.waitForSelector('text=Approved. The post is now live.');
ok('admin approved report', true);

await d.goto(B + '/admin/claims'); await d.waitForSelector('text=CL-');
await d.screenshot({ path: `${shots}/d-claims.png`, fullPage: true });
const card = d.locator('div.rounded-2xl:has-text("Lock screen is a red car")').first();
await card.locator('button:has-text("It matches, approve")').click();
await d.click('button:has-text("Approve and connect")');
await d.waitForTimeout(500);

// record handover on LF-4821
await d.goto(B + '/admin/reports?status=handover_arranged'); await d.waitForSelector('text=Black Tecno phone');
await d.click('a:has-text("Black Tecno phone")');
await d.click('button:has-text("Record handover")');
await d.click('button:has-text("Mark as returned")');
const needId = await d.locator('text=You must check their ID').count();
ok('handover requires ID check', needId > 0);
await d.getByLabel('I saw their ID').check();
await d.getByLabel('Where').fill('In front of the library');
await d.click('button:has-text("Mark as returned")');
await d.waitForSelector('text=Handover recorded');
await d.screenshot({ path: `${shots}/d-after-handover.png`, fullPage: true });
ok('handover recorded', true);

const pub = await desk.newPage();
await pub.goto(B + '/item/LF-4821'); await pub.waitForSelector('text=returned to its owner');
ok('public shows returned', true);
await pub.goto(B + '/item/' + newRef); await pub.waitForSelector('h1');
ok('approved report public', (await pub.locator('h1').textContent()).includes('power bank'));

await d.goto(B + '/admin/settings'); await d.waitForSelector('text=Settings');
await d.screenshot({ path: `${shots}/d-settings.png`, fullPage: true });
await d.goto(B + '/admin/audit'); await d.waitForSelector('text=Audit log');
ok('audit has rows', (await d.locator('tbody tr').count()) > 0);

// Desktop public home
const { p: h } = await newPage(false);
await h.goto(B + '/'); await h.waitForSelector('text=Recently found');
await h.screenshot({ path: `${shots}/d-home.png`, fullPage: true });
await h.goto(B + '/item/LF-5190'); await h.waitForSelector('h1');
await h.screenshot({ path: `${shots}/d-item.png` });

console.log(results.join('\n'));
console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
await browser.close();
