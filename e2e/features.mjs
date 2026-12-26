// End-to-end test of instant matches, claim tickets, status cards, the returned stamp, QR tags and posters (demo mode).
// Usage: npm run build && npx vite preview --port 4173, then: CHROME_PATH=/path/to/chrome node e2e/features.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const B = process.env.BASE_URL ?? 'http://localhost:4173';
const shots = process.env.SHOTS_DIR ?? 'e2e/screenshots';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
const results = [];
const ok = (name, cond) => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
const imgReady = (p, sel) => p.waitForFunction((s) => { const i = document.querySelector(s); return i && i.complete && i.naturalWidth > 0; }, sel, { timeout: 10000 }).then(() => true).catch(() => false);

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error') errors.push(`${p.url()} :: ${m.text()}`); });
p.on('pageerror', (e) => errors.push(`${p.url()} :: ${e.message}`));

// Home
await p.goto(B + '/'); await p.waitForSelector('text=Three ways the hub gets your things back');
ok('home shows the three features', await p.locator('#features-heading + ul > li').count() === 3);
ok('home shows a sticker', await imgReady(p, 'img[alt^="QR tag sticker"]'));
await p.screenshot({ path: `${shots}/f-home.png`, fullPage: true });

// Live matches while typing a lost report
await p.goto(B + '/report/lost'); await p.waitForSelector('text=Step 1 of 5');
await p.getByLabel('Item name').fill('Tecno phone');
await p.getByLabel('Category').selectOption({ label: 'Phone' });
await p.getByLabel('Description').fill('Black Tecno phone with a clear case.');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 2 of 5');
await p.getByLabel('Place on campus').selectOption({ label: 'Library' });
const live = await p.waitForSelector('text=1 found item looks like yours', { timeout: 6000 }).then(() => true).catch(() => false);
ok('live match appears while typing', live);
ok('live match is the found phone', await p.locator('a[href="/item/LF-4821"]').count() === 1);
await p.screenshot({ path: `${shots}/f-live-match.png`, fullPage: true });

// Submit a lost wallet with alerts on
await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('lfhub-local'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
await p.goto(B + '/report/lost'); await p.waitForSelector('text=Step 1 of 5');
await p.getByLabel('Item name').fill('Brown leather wallet');
await p.getByLabel('Category').selectOption({ label: 'Wallet or purse' });
await p.getByLabel('Colour').fill('Brown');
await p.getByLabel('Description').fill('Brown leather wallet with my student ID and some cash, lost near the mosque.');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 2 of 5');
await p.getByLabel('Place on campus').selectOption({ label: 'Mosque' });
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 3 of 5');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 4 of 5');
await p.getByLabel('Your name').fill('Wallet Owner');
await p.getByRole('textbox', { name: 'Email' }).fill('walletowner@example.com');
ok('match alerts ticked by default', await p.getByLabel(/Email me if a matching found item is posted/).isChecked());
await p.click('button[type=submit]:has-text("Review")'); await p.waitForSelector('text=Step 5 of 5');
await p.getByLabel(/I agree to the/).check();
await p.click('button:has-text("Send for review")');
await p.waitForSelector('text=Your report is in');
const walletRef = (await p.locator('strong.font-mono').first().textContent()).trim();
ok(`lost wallet posted ${walletRef}`, /^LF-\d{4}$/.test(walletRef));
ok('success promises a match email', await p.getByText('we will email you').count() > 0);
ok('claim ticket image drawn', await imgReady(p, 'img[alt^="Claim ticket"]'));
const tw = await p.locator('img[alt^="Claim ticket"]').evaluate((i) => i.naturalWidth);
ok('ticket is full size (1080px)', tw === 1080);
await p.screenshot({ path: `${shots}/f-ticket.png`, fullPage: true });

// Item page matches, status card, returned stamp
await p.goto(B + '/item/LF-6402'); await p.waitForSelector('h1');
ok('lost watch page lists the found watch', await p.waitForSelector('text=Found items that may be this one', { timeout: 5000 }).then(() => true).catch(() => false)
  && await p.locator('a[href="/item/LF-3615"]').count() > 0);
await p.screenshot({ path: `${shots}/f-item-matches.png`, fullPage: true });
await p.goto(B + '/item/LF-4821'); await p.waitForSelector('h1');
await p.click('button:has-text("Status card")');
ok('status card drawn', await imgReady(p, 'img[alt^="Status card"]'));
ok('status card is 1080 x 1920', await p.locator('img[alt^="Status card"]').evaluate((i) => i.naturalWidth === 1080 && i.naturalHeight === 1920));
ok('save button has the image', (await p.locator('a[download]').getAttribute('href'))?.startsWith('blob:'));
await p.screenshot({ path: `${shots}/f-status-card.png` });
await p.keyboard.press('Escape');
await p.goto(B + '/item/LF-2245'); await p.waitForSelector('h1');
ok('returned item is stamped', await p.locator('.stamp-in').count() === 1);

// QR tags: create, scan as a finder, see the scan as the owner
await p.goto(B + '/tags'); await p.waitForSelector('h1');
await p.getByLabel('Item name').fill('Casio fx-991 calculator');
await p.getByLabel('Note for the finder').fill('Please drop it at the library front desk. Thank you!');
await p.getByLabel('Your name').fill('Tag Owner');
await p.getByRole('textbox', { name: 'Email' }).fill('tagowner@example.com');
await p.getByLabel(/I agree to the/).check();
await p.click('button:has-text("Make my free tag")');
await p.waitForSelector('text=is ready');
const tagManage = (await p.locator('p.font-mono').textContent()).trim();
const code = tagManage.match(/\/tag\/(TG-[A-Z0-9]{6})#/)?.[1];
ok(`tag created ${code}`, Boolean(code));
ok('sticker image drawn', await imgReady(p, 'img[alt^="QR tag sticker"]'));
await p.screenshot({ path: `${shots}/f-tag-ready.png`, fullPage: true });

await p.goto(`${B}/t/${code}`); await p.waitForSelector('h1');
ok('finder sees the item name', (await p.locator('h1').textContent()).includes('Casio fx-991 calculator'));
ok('finder sees the owner note', await p.getByText('library front desk').count() > 0);
ok('finder never sees the owner email', (await p.content()).includes('tagowner@example.com') === false);
await p.getByLabel('Place on campus').selectOption({ label: 'Library' });
await p.getByLabel('Message to the owner').fill('I handed it to the library front desk at 3pm.');
await p.getByLabel('Phone, WhatsApp or email').fill('0803 000 0000');
await p.screenshot({ path: `${shots}/f-scan.png`, fullPage: true });
await p.click('button:has-text("Tell the owner")');
ok('finder message sent', await p.waitForSelector('text=The owner has been told', { timeout: 5000 }).then(() => true).catch(() => false));

await p.goto(tagManage); await p.waitForSelector('text=Scans');
ok('owner sees the scan with contact', await p.getByText('0803 000 0000').count() > 0);
await p.getByLabel(/Tag is on/).uncheck();
await p.click('button:has-text("Save changes")'); await p.waitForSelector('text=Saved.');
await p.goto(`${B}/t/${code}`); ok('switched-off tag says so', await p.waitForSelector('text=This tag is switched off').then(() => true).catch(() => false));
await p.goto(`${B}/t/TG-ZZZZZZ`); ok('unknown tag handled', await p.waitForSelector('text=We could not find this tag').then(() => true).catch(() => false));
await p.goto(`${B}/tag/${code}#t=${'x'.repeat(43)}`); ok('wrong tag link rejected', await p.waitForSelector('text=private link is not valid').then(() => true).catch(() => false));

// Poster pre-fills the place
await p.goto(B + '/poster?location=1'); await p.waitForSelector('text=You’re at: Library', { timeout: 5000 }).catch(() => {});
ok('poster shows place and QR', await p.getByText('You’re at: Library').count() > 0 && await p.locator('svg[aria-label="QR code"]').count() > 0);
await p.screenshot({ path: `${shots}/f-poster.png`, fullPage: true });
await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('lfhub-local'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
await p.goto(B + '/report/found?location=1'); await p.waitForSelector('text=Step 1 of 5');
await p.getByLabel('Item name').fill('Blue umbrella'); await p.getByLabel('Category').selectOption({ label: 'Other' });
await p.getByLabel('Public description').fill('Blue umbrella left by the entrance.');
await p.click('button[type=submit]:has-text("Next")'); await p.waitForSelector('text=Step 2 of 5');
ok('poster link pre-fills the place', await p.getByLabel('Place on campus').inputValue() === '1');

// Guide
await p.goto(B + '/how-it-works'); await p.waitForSelector('h1');
ok('guide covers every feature', (await p.locator('section[id] > h3').count()) >= 14);
await p.screenshot({ path: `${shots}/f-guide.png`, fullPage: true });

// Dashboard: approve the lost wallet, then the found wallet, and an alert is logged
const a = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
const KEY = 'lfhub-demo-v4';
a.on('pageerror', (e) => errors.push(`${a.url()} :: ${e.message}`));
await a.goto(B + '/'); await a.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, await p.evaluate((k) => localStorage.getItem(k), KEY)]);
await a.goto(B + '/admin/login'); await a.getByLabel(/email/i).fill('admin@example.com'); await a.getByLabel(/password/i).fill('demo');
await a.getByRole('button', { name: /sign in/i }).click(); await a.waitForSelector('nav[aria-label="Dashboard"]');
async function approve(ref) {
  await a.goto(B + '/admin/reports?status=pending'); await a.waitForSelector(`text=${ref}`);
  await a.click(`a:has-text("${ref}")`); await a.waitForSelector('button:has-text("Approve")');
  await a.click('button:has-text("Approve")');
  const confirm = a.locator('dialog[open] button:has-text("Approve")');
  if (await confirm.count()) await confirm.click();
  await a.waitForTimeout(600);
}
await approve(walletRef);
await approve('LF-9054');
await a.goto(B + '/admin/emails'); await a.waitForSelector('h1');
ok('match alert logged for the wallet owner', await a.getByText('A found item may be yours: Brown leather wallet').count() > 0);
ok('tag emails logged', await a.getByText('Someone found your Casio fx-991 calculator').count() > 0);
await a.goto(B + '/admin/tags'); await a.waitForSelector('text=TG-K7M3QX');
ok('dashboard lists tags', await a.locator('tbody tr').count() >= 2);
await a.screenshot({ path: `${shots}/f-admin-tags.png` });
await a.goto(B + '/admin/posters'); await a.waitForSelector('a[href^="/poster?location="]', { timeout: 5000 }).catch(() => {}); ok('dashboard poster list', await a.locator('a[href^="/poster?location="]').count() > 5);

console.log(results.join('\n'));
console.log('ERRORS:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
await browser.close();
