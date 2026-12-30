// @features: catalog
// The model catalog in a browser: filter it, see a model's problems, import it into the editor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startWebApp, testCatalog, PASSWORD, exitIfAlone } from '../support/webApp.mjs';

const CATALOG = testCatalog();
let web, browser;
test.before(async () => {
  web = await startWebApp({ env: { CATALOG_URL: CATALOG } });
  browser = await chromium.launch();
});
test.after(async () => {
  await browser?.close();
  await web?.stop();
  exitIfAlone();
});

test('filter the catalog, read a model\'s problems, import one into the editor', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('response', r => r.status() >= 400 && problems.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'designer');
  await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);

  await page.goto(web.base + '/dashboard/catalog');
  assert.equal(await page.locator('.catalog-entry:visible').count(), 2);
  await page.selectOption('#catalog-tag', 'test');
  assert.equal(await page.locator('.catalog-entry:visible').count(), 1);
  const badge = page.locator('#catalog-tampered .dash-badge.is-error');
  assert.ok(await badge.isVisible(), 'the error badge shows');
  assert.equal(await badge.innerText(), '1 error');
  await page.selectOption('#catalog-tag', '');
  await page.fill('#catalog-search', 'greeting');
  assert.equal(await page.locator('.catalog-entry:visible').count(), 1);

  await Promise.all([page.waitForURL(/\/model\/edit\/Hello$/), page.locator('#catalog-hello button[type=submit]').click()]);
  await page.waitForSelector('#js-canvas .djs-shape');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the shell\'s catalog: the most used keywords, the rest behind "+N more", the one chosen always shown', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'designer');
  await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  // the sample data (ui/fixtures/catalog.json): 11 keywords
  await page.goto(web.base + '/ui/?fixture#catalog');
  const chips = page.locator('.keywords .chip.kw');
  await page.waitForSelector('.keywords .chip.kw');
  assert.equal(await chips.count(), 8);
  assert.equal(await page.textContent('[data-act="keywords-more"]'), '+3 more');
  await page.click('[data-act="keywords-more"]');
  assert.equal(await chips.count(), 11);
  assert.equal(await page.getAttribute('[data-act="keywords-more"]', 'aria-expanded'), 'true');
  await page.click('[data-act="keywords-more"]');
  assert.equal(await chips.count(), 8, 'Fewer folds them again');
  // a keyword of a model's own (beside it), not among the eight: chosen, it is shown among them
  const own = await page.$$eval('.catalog-detail .chip.kw', (cs, shown) => cs.map((c) => c.dataset.id).find((k) => !shown.includes(k)) ?? null,
    await page.$$eval('.keywords .chip.kw', (cs) => cs.map((c) => c.dataset.id)));
  if (own) {
    await page.click(`.catalog-detail .chip.kw[data-id="${own}"]`);
    await page.waitForSelector(`.keywords .chip.kw.on[data-id="${own}"]`);
  }
  assert.deepEqual(problems, []);
  await context.close();
});
