// @features: dashboards, list-columns
// The dashboards in a browser: each opens without failed requests or page errors, and a process
// starts from the start form.   npm run test:ui
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { startWebApp, PASSWORD, exitIfAlone } from '../support/webApp.mjs';

const SHOTS = fileURLToPath(new URL('./screenshots/', import.meta.url));
let web, browser;
test.before(async () => {
  web = await startWebApp();
  browser = await chromium.launch();
  fs.mkdirSync(SHOTS, { recursive: true });
});
test.after(async () => {
  await browser?.close();
  await web?.stop();
  exitIfAlone();
});

async function signIn(userName, width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('response', r => r.status() >= 400 && problems.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.goto(web.base + '/login');
  await page.fill('#userName', userName);
  await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  return { page, problems, close: () => context.close() };
}

test('a user starts a process from the start form and finds its task', async () => {
  const { page, problems, close } = await signIn('staff');
  await page.goto(web.base + '/dashboard#start-events');
  await page.waitForLoadState('networkidle');
  problems.length = 0;
  const start = page.locator('#start-events details', { hasText: 'leave-request' }).first();
  await start.locator('summary').click();
  // staff is neither a designer nor an administrator: back to My work, where the new task is
  await Promise.all([page.waitForURL(url => url.pathname === '/dashboard'), start.locator('button[type=submit]').click()]);
  await page.waitForLoadState('networkidle');
  assert.match(await page.locator('#tasks tr.task-available').first().innerText(), /Submit request/);
  await page.screenshot({ path: path.join(SHOTS, 'dashboard-user.png'), fullPage: true });
  assert.deepEqual(problems, []);
  await close();
});

test("My work's columns move by their headings and resize by their edges", async () => {
  const { page, problems, close } = await signIn('staff');
  const keys = () => page.locator('#tasks table.list-table th[data-key]').evaluateAll(ths => ths.map(th => th.dataset.key));
  await page.goto(web.base + '/dashboard#tasks');
  assert.deepEqual(await keys(), ['@task', '@case', '@process', '@waiting', '@due']);
  // Due dragged onto Task's left half: first, in the address and for the session
  const heading = key => page.locator(`#tasks table.list-table th[data-key="${key}"]`);
  await Promise.all([page.waitForURL(url => url.searchParams.get('columns') === '@due,@task,@case,@process,@waiting'),
    heading('@due').dragTo(heading('@task'), { targetPosition: { x: 12, y: 6 } })]);
  assert.equal(new URL(page.url()).hash, '#tasks');
  assert.deepEqual(await keys(), ['@due', '@task', '@case', '@process', '@waiting']);
  await page.goto(web.base + '/dashboard');
  assert.deepEqual(await keys(), ['@due', '@task', '@case', '@process', '@waiting'], 'the session keeps the order');
  // Task's edge dragged 120px to the right: wider, and so again when the page opens (the browser keeps it)
  const width = () => heading('@task').evaluate(th => th.getBoundingClientRect().width);
  await heading('@task').scrollIntoViewIfNeeded();
  const before = await width();
  const grip = await heading('@task').locator('.list-grip').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 60, grip.y + 5, { steps: 4 });
  await page.mouse.move(grip.x + grip.width / 2 + 120, grip.y + 5, { steps: 4 });
  await page.mouse.up();
  const after = await width();
  assert.ok(Math.abs(after - before - 120) <= 3, `Task was ${before}px, now ${after}px`);
  assert.deepEqual(await keys(), ['@due', '@task', '@case', '@process', '@waiting'], 'resizing moves nothing');
  await page.reload();
  assert.ok(Math.abs(await width() - after) <= 3, 'the width kept');
  // a double-click on the edge: the default widths
  await heading('@task').locator('.list-grip').dblclick();
  assert.equal(await page.locator('#tasks table.list-table').evaluate(t => t.style.tableLayout), '');
  assert.equal(await page.evaluate(() => localStorage.getItem('owf.columnWidths.my-work')), null);
  // the cases' headings move too, by their own prefix
  await page.goto(web.base + '/dashboard#cases');
  const caseKeys = await page.locator('#cases table.list-table th[data-key]').evaluateAll(ths => ths.map(th => th.dataset.key));
  if (caseKeys.length > 1) {
    const [first, second] = caseKeys;
    await Promise.all([page.waitForURL(url => url.searchParams.get('case_columns')?.startsWith(second + ',' + first) ?? false),
      page.locator(`#cases th[data-key="${second}"]`).dragTo(page.locator(`#cases th[data-key="${first}"]`), { targetPosition: { x: 12, y: 6 } })]);
    assert.equal(new URL(page.url()).hash, '#cases');
    assert.ok(await page.locator('#cases').isVisible(), 'the Cases tab open');
  }
  assert.deepEqual(problems, []);
  await close();
});

test('the design and administration dashboards open', async () => {
  const { page, problems, close } = await signIn('admin');
  await page.goto(web.base + '/dashboard/design');
  assert.ok(await page.locator('#models tr').count() > 1, 'the models');
  await page.screenshot({ path: path.join(SHOTS, 'dashboard-design.png'), fullPage: true });
  await page.goto(web.base + '/dashboard/admin');
  assert.match(await page.locator('#users').innerText(), /admin/);
  await page.screenshot({ path: path.join(SHOTS, 'dashboard-admin.png'), fullPage: true });
  assert.deepEqual(problems, []);
  await close();
});

test('the dashboards fit a phone', async () => {
  const { page, problems, close } = await signIn('admin', 390);
  for (const url of ['/dashboard', '/dashboard/design', '/dashboard/admin']) {
    await page.goto(web.base + url);
    const overflow = await page.evaluate(() => document.querySelector('main.dash').scrollWidth - document.querySelector('main.dash').clientWidth);
    assert.ok(overflow <= 1, `${url} scrolls sideways by ${overflow}px`);
  }
  assert.deepEqual(problems, []);
  await close();
});
