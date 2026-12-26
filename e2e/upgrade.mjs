// End-to-end test of the upgrade: step-by-step reports, offline drafts, claims offline, browse, item timeline,
// QR tag PDF and recovery, Campus Issues with team roles, the maintenance page, and an accessibility scan.
// Usage: npm run build && npx vite preview --port 4173, then: CHROME_PATH=/path/to/chrome node e2e/upgrade.mjs
// The accessibility scan needs axe-core (npm i -D axe-core); it is skipped if missing.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
const B = process.env.BASE_URL ?? 'http://localhost:4173';
const shots = process.env.SHOTS_DIR ?? 'e2e/screenshots';
mkdirSync(shots, { recursive: true });
const require = createRequire(import.meta.url);
let axeSource = null;
try { axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* optional */ }

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
const results = [];
const ok = (name, cond) => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
const seen = (p, sel, timeout = 6000) => p.waitForSelector(sel, { timeout }).then(() => true).catch(() => false);
const watch = (p) => { p.on('pageerror', (e) => errors.push(`${p.url()} :: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') errors.push(`${p.url()} :: ${m.text()}`); }); };
const NEXT = 'button[type=submit]:has-text("Next")';

// ---------------------------------------------------------------------------
// Phone: report in steps, draft restore, offline save, send when back online
// ---------------------------------------------------------------------------
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
const p = await ctx.newPage(); watch(p);
await p.goto(B + '/report/lost'); await p.waitForSelector('text=Step 1 of 5');
await p.click(NEXT);
ok('step 1 blocks an empty form', (await p.locator('[aria-invalid="true"]').count()) >= 3 && await p.getByText('Step 1 of 5').count() === 1);
await p.getByLabel('Item name').fill('Brown leather wallet');
await p.getByLabel('Category').selectOption({ label: 'Wallet or purse' });
await p.getByLabel('Description').fill('Brown leather wallet with my student ID and some cash inside.');
await p.click(NEXT); await p.waitForSelector('text=Step 2 of 5');
ok('common places offered as quick picks', await p.locator('button[aria-pressed]').count() >= 3);
await p.getByLabel('Place on campus').selectOption({ label: 'Mosque' });
await p.click(NEXT); await p.waitForSelector('text=Step 3 of 5');
await p.waitForTimeout(900);
await p.reload();
ok('draft restored after reload', await seen(p, 'text=We restored your draft'));
ok('restored on the same step', (await p.locator('#step-heading').textContent()).includes('Step 3 of 5'));
await p.click(NEXT); await p.waitForSelector('text=Step 4 of 5');
await p.getByLabel('Your name').fill('Wallet Owner'); await p.getByRole('textbox', { name: 'Email' }).fill('w@example.com');
await p.click('button[type=submit]:has-text("Review")'); await p.waitForSelector('text=Step 5 of 5');
ok('review shows every section', await p.getByRole('button', { name: 'Edit' }).count() === 4);
await ctx.setOffline(true); await p.waitForTimeout(300);
await p.getByLabel(/I agree to the/).check();
ok('offline button says save, not send', (await p.locator('button[type=submit]').textContent()).includes('Save to send later'));
await p.click('button:has-text("Save to send later")');
ok('offline save is clearly not sent', await seen(p, 'text=Saved on this phone, not sent yet'));
ok('offline message as required', await p.getByText('Your draft is saved on this device and will be ready to submit when you reconnect').count() > 0);
await ctx.setOffline(false); await p.waitForTimeout(500);
ok('back-online notice', await p.getByText('You’re back online').count() > 0);
await p.goto(B + '/saved'); await p.waitForSelector('text=Drafts');
ok('saved page shows ready to send', await p.getByText('Ready to send').count() > 0);
await p.screenshot({ path: `${shots}/u-saved.png`, fullPage: true });
await p.click('a:has-text("Finish sending")'); await p.waitForSelector('text=Step 5 of 5');
await p.getByLabel(/I agree to the/).check(); await p.click('button:has-text("Send for review")');
ok('sent once online', await seen(p, 'text=Your report is in', 8000));
await p.goto(B + '/saved'); await p.waitForSelector('text=My posts');
ok('post kept on this phone, draft gone', await p.getByText('Brown leather wallet').count() > 0 && await p.getByText('Ready to send').count() === 0);

// Duplicate check: the same lost phone again is spotted before review
await p.goto(B + '/report/found'); await p.waitForSelector('text=Step 1 of 5');
await p.getByLabel('Item name').fill('Black Tecno phone'); await p.getByLabel('Category').selectOption({ label: 'Phone' });
await p.getByLabel('Colour').fill('Black');
await p.getByLabel('Public description').fill('Found a black Tecno phone in a clear case on the library steps.');
await p.click(NEXT); await p.getByLabel('Place on campus').selectOption({ label: 'Library' });
await p.click(NEXT); await p.getByLabel('Hidden detail').fill('A sticker on the back');
await p.click(NEXT); await p.getByLabel('Your name').fill('Finder'); await p.getByRole('textbox', { name: 'Email' }).fill('f@example.com');
await p.click('button[type=submit]:has-text("Review")');
ok('duplicate post spotted before sending', await seen(p, 'text=Is this already posted?'));
await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('lfhub-local'); q.onsuccess = () => { q.result.transaction('drafts', 'readwrite').objectStore('drafts').clear(); r(); }; }));

// Claim prepared offline
await p.goto(B + '/claim/LF-3615'); await p.waitForSelector('h1');
await ctx.setOffline(true);
await p.getByLabel('Describe your item in detail').fill('Silver watch with a black face and a scratch across the glass.');
await p.getByLabel('What detail would only the owner know?').fill('Scratch at 3 o’clock');
await p.getByLabel('Your name').fill('Watch Owner'); await p.getByRole('textbox', { name: 'Email' }).fill('o@example.com');
await p.getByLabel(/I agree to the/).check();
await p.click('button:has-text("Save to send later")');
ok('claim prepared offline, not sent', await seen(p, 'text=Your claim is saved on this device'));
await ctx.setOffline(false);

// Offline guide and pages that work without data
await p.goto(B + '/how-it-works'); await p.waitForSelector('h1');
await p.evaluate(() => navigator.serviceWorker.ready);
await p.goto(B + '/safety'); await p.waitForSelector('h1');
await ctx.setOffline(true);
await p.goto(B + '/how-it-works').catch(() => {});
ok('guide opens offline', await seen(p, 'text=How the hub works'));
await p.goto(B + '/offline').catch(() => {});
ok('offline page explains what works', await seen(p, 'text=Works offline') && await p.getByText('Needs a connection').count() > 0);
await ctx.setOffline(false);

// ---------------------------------------------------------------------------
// Browse, item timeline, related items
// ---------------------------------------------------------------------------
await p.goto(B + '/browse'); await p.waitForSelector('[role=tab]');
await p.click('[role=tab]:has-text("Returned")'); await p.waitForTimeout(500);
ok('returned tab shows the returned keys', await p.locator('a[href="/item/LF-2245"]').count() > 0);
await p.click('[role=tab]:has-text("Being claimed")'); await p.waitForTimeout(500);
ok('being-claimed tab shows the claimed calculator', await p.locator('a[href="/item/LF-5190"]').count() > 0);
await p.click('[role=tab]:has-text("Everything")');
await p.click('button:has-text("Filters")');
ok('filter drawer opens on phones', await seen(p, 'dialog[open] >> text=Filter and sort'));
await p.locator('dialog[open]').getByLabel('Only items with a strong possible match').click(); await p.waitForURL(/matched=1/);
await p.locator('dialog[open] button:has-text("Show")').click(); await p.waitForTimeout(600);
ok('strong-match filter finds the watch pair', await p.locator('a[href="/item/LF-6402"]').count() > 0 && await p.locator('a[href="/item/LF-3615"]').count() > 0);
await p.click('button[title="List"]');
ok('compact list view', await p.locator('ul li a[href^="/item/"]').count() > 0);
await p.screenshot({ path: `${shots}/u-browse-list.png`, fullPage: true });
await p.goto(B + '/item/LF-2245'); await p.waitForSelector('text=Where it stands');
ok('returned item timeline complete', await p.locator('[aria-current="step"] >> text=Returned').count() === 1);
await p.goto(B + '/item/LF-6402'); await p.waitForSelector('h1');
ok('related items listed', await seen(p, 'text=More lost items'));

// ---------------------------------------------------------------------------
// QR tag: PDF sheet, scan, "I got it back"
// ---------------------------------------------------------------------------
await p.goto(B + '/tags'); await p.waitForSelector('h1');
await p.getByLabel('Item name').fill('Scientific calculator');
await p.getByLabel(/^Category/).selectOption({ label: 'Calculator' });
await p.getByLabel('Your name').fill('Tag Owner'); await p.getByRole('textbox', { name: 'Email' }).fill('t@example.com');
await p.getByLabel(/I agree to the/).check(); await p.click('button:has-text("Make my free tag")');
await p.waitForSelector('text=is ready');
const manage = (await p.locator('p.font-mono').textContent()).trim();
const code = manage.match(/(TG-[A-Z0-9]{6})/)[1];
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Download PDF sheet")')]);
const pdf = readFileSync(await dl.path());
ok(`PDF sticker sheet downloads (${Math.round(pdf.length / 1024)} KB)`, pdf.subarray(0, 5).toString() === '%PDF-' && pdf.includes(Buffer.from('/DCTDecode')) && pdf.includes(Buffer.from('%%EOF')));
await p.goto(`${B}/t/${code}`); await p.waitForSelector('h1');
await p.getByLabel('Place on campus').selectOption({ label: 'Library' });
await p.getByLabel('Message to the owner').fill('Left at the library desk.');
await p.click('button:has-text("Tell the owner")'); await p.waitForSelector('text=The owner has been told');
await p.goto(manage); await p.waitForSelector('text=Scans');
await p.click('button:has-text("I got it back")');
ok('owner can mark the item recovered', await seen(p, 'text=you got it back once'));
await p.goto(B + '/saved'); ok('tag kept on this phone', await seen(p, `text=${code}`));

// ---------------------------------------------------------------------------
// Desktop: Campus Issues and team roles, maintenance page
// ---------------------------------------------------------------------------
const d = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); watch(d);
await d.goto(B + '/issues');
ok('issues hidden while switched off', await seen(d, 'text=coming soon'));
async function login(email) {
  await d.goto(B + '/admin/login'); await d.getByLabel(/email/i).fill(email); await d.getByLabel(/password/i).fill('demo');
  await d.getByRole('button', { name: /sign in/i }).click(); await d.waitForSelector('nav[aria-label="Dashboard"]');
}
async function logout() { await d.goto(B + '/admin'); await d.locator('button:has-text("Sign out")').first().click(); await d.waitForSelector('text=Team sign-in'); }
await login('admin@example.com');
ok('admin sees the full menu', await d.locator('nav[aria-label="Dashboard"] a').count() >= 15);
await d.goto(B + '/admin/settings'); await d.getByRole('switch', { name: 'Campus Issues' }).click(); await d.waitForTimeout(400);
ok('Campus Issues switched on', (await d.getByRole('switch', { name: 'Campus Issues' }).getAttribute('aria-checked')) === 'true');
await d.goto(B + '/report/issue'); await d.waitForSelector('text=Is someone in danger right now?');
await d.click('label:has-text("Broken light")'); await d.getByLabel('Short title').fill('Light out at the main gate');
await d.getByLabel('What did you see?').fill('The flood light at the main gate has been off for two nights.');
await d.click('label:has-text("Critical")'); await d.getByLabel('Place on campus').selectOption({ label: 'Main gate' }).catch(async () => d.getByLabel('Place on campus').selectOption({ index: 1 }));
await d.getByLabel(/I agree to the/).check();
await d.click('button:has-text("Send to the maintenance team")');
ok('issue reported', await seen(d, 'text=The maintenance team has it', 8000));
const issueRef = (await d.locator('strong.font-mono').textContent()).trim();
await d.goto(B + '/issues'); await d.waitForSelector('a[href^="/issues/IS-"]');
ok('reviewed issues are public', await d.locator('a[href^="/issues/IS-"]').count() >= 1);
ok('new unreviewed issue not public yet', await d.getByText('Light out at the main gate').count() === 0);
await logout();
await login('maintenance@example.com');
const maintNav = await d.locator('nav[aria-label="Dashboard"] a').allTextContents();
ok('maintenance sees only Overview and Campus issues', maintNav.join('|') === 'Overview|Campus issues');
await d.goto(B + '/admin/issues'); await d.waitForSelector('text=Critical:');
ok('critical alert at the top', await d.getByText('Light out at the main gate').count() > 0);
await d.click('a:has-text("Light out at the main gate") >> nth=0'); await d.waitForSelector('text=Update the status');
await d.getByLabel('New status').selectOption('in_progress'); await d.getByLabel('Public note').fill('An electrician is on the way.');
await d.click('button:has-text("Update status")'); await d.waitForSelector('text=Status updated');
await d.getByLabel('Note for the team').fill('Bulb and fuse needed'); await d.click('button:has-text("Add note")'); await d.waitForSelector('text=Note added');
await d.getByLabel('Assigned to').selectOption({ label: 'Demo Maintenance Manager' }); await d.waitForSelector('text=Assigned');
await d.screenshot({ path: `${shots}/u-issue-admin.png`, fullPage: true });
await d.goto(B + '/admin/reports');
ok('maintenance cannot open lost-and-found posts', await d.waitForURL((u) => u.pathname === '/admin', { timeout: 5000 }).then(() => true).catch(() => false));
await d.goto(`${B}/issues/${issueRef}`); await d.waitForSelector('text=Progress');
ok('public timeline shows the public note', await d.getByText('An electrician is on the way.').count() === 1);
ok('internal note never public', await d.getByText('Bulb and fuse needed').count() === 0);
await logout();
await login('analyst@example.com');
ok('analyst sees numbers only', (await d.locator('nav[aria-label="Dashboard"] a').allTextContents()).join('|') === 'Overview');
await logout();
await login('moderator@example.com');
await d.goto(B + '/admin/issues'); await d.waitForSelector('h1');
await d.click('a:has-text("Light out at the main gate") >> nth=0'); await d.waitForSelector('text=Visibility');
ok('moderator cannot change issue status', await d.getByText('Update the status').count() === 0);
ok('moderator does not see reporter contacts', await d.getByText('Visible to the maintenance team only').count() === 1);
await logout();
await login('admin@example.com');
await d.goto(B + '/admin/matches'); ok('possible matches page', await seen(d, 'text=LF-6402'));
await d.goto(B + '/admin/scans'); ok('QR scans page', await seen(d, `text=${code}`).catch(() => false) || await seen(d, 'text=No scans yet'));
await d.goto(B + '/admin/settings'); await d.getByRole('switch', { name: 'Temporary maintenance page' }).click(); await d.waitForTimeout(400);
await d.goto(B + '/');
ok('maintenance page shown to the public', await seen(d, 'text=We’ll be back shortly'));
await d.goto(B + '/admin'); ok('dashboard still works while paused', await seen(d, 'nav[aria-label="Dashboard"]'));
await d.goto(B + '/admin/settings'); await d.getByRole('switch', { name: 'Temporary maintenance page' }).click(); await d.waitForTimeout(400);
await d.goto(B + '/'); ok('site back after unpausing', await seen(d, 'text=Lost something on campus? Start here.'));
ok('home shows sample-data label in demo', await d.getByText('Sample data.').count() === 1);
ok('home shows recovery stories', await seen(d, 'text=Recently returned'));
ok('home shows strong matches', await seen(d, 'text=Strong possible matches'));
await d.goto(B + '/how-it-works'); await d.waitForSelector('#path-issue', { timeout: 5000 }).catch(() => {});
const nPaths = await d.locator('article[id^="path-"]').count(); const nTopics = await d.locator('section[id] > h3').count();
ok(`guide covers every situation and topic (${nPaths} paths, ${nTopics} topics)`, nPaths >= 7 && nTopics >= 14);
ok('guide FAQ has 14+ questions', (await d.locator('#faq details').count()) >= 14);
await d.goto(B + '/no-such-page'); ok('404 page', await seen(d, 'text=We couldn’t find that page'));

// ---------------------------------------------------------------------------
// Accessibility scan (serious and critical problems only)
// ---------------------------------------------------------------------------
if (axeSource) {
  const pages = ['/', '/browse', '/item/LF-4821', '/report/lost', '/tags', '/how-it-works', '/issues', '/report/issue', '/saved', '/offline', '/safety'];
  const problems = [];
  for (const theme of ['dark', 'light']) {
    const ac = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ac.addInitScript((t) => localStorage.setItem('lfhub-theme', t), theme);
    const ap = await ac.newPage();
    await ap.goto(B + '/'); await ap.evaluate(([k, s]) => localStorage.setItem(k, s), ['lfhub-demo-v4', await d.evaluate(() => localStorage.getItem('lfhub-demo-v4'))]);
    for (const path of pages) {
      await ap.goto(B + path, { waitUntil: 'networkidle' }); await ap.waitForTimeout(900);
      await ap.addScriptTag({ content: axeSource });
      const r = await ap.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target?.join(' ')}`));
      for (const x of r) problems.push(`${theme} ${path} ${x}`);
    }
    await ac.close();
  }
  ok(`accessibility: no serious or critical problems on ${pages.length} pages in both themes`, problems.length === 0);
  if (problems.length) console.log('ACCESSIBILITY\n' + problems.slice(0, 30).join('\n'));
}

console.log(results.join('\n'));
console.log('ERRORS:', errors.length ? errors.slice(0, 10).join('\n') : 'none');
await browser.close();
