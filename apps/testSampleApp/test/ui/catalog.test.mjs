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

test('the shell\'s catalog Simulate: a close-up card beside the step shown, and what the Rationale says of it', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  // the catalog's data: one model, its diagram, a recorded run of its scenario (made up, small)
  const model = { name: 'claim', title: 'Claim', description: 'A claim, approved.', category: 'Finance', keywords: [], features: [],
    scenarios: ['Approved'], policies: [], tested: {}, files: [] };
  const shape = (id, x) => `<g class="djs-element djs-shape" data-element-id="${id}" transform="translate(${x} 20)"><g class="djs-visual"><rect width="100" height="80"></rect></g></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 140" width="600" height="140">${shape('Start', 20)}${shape('Approve', 200)}${shape('Done', 380)}</svg>`;
  const items = [
    { seq: 1, elementId: 'Start', name: 'Claim made', type: 'bpmn:StartEvent', status: 'end', input: { amount: 40 } },
    { seq: 2, elementId: 'Flow_1', name: '', type: 'bpmn:SequenceFlow', status: 'end' },
    { seq: 3, elementId: 'Approve', name: 'Manager approves', type: 'bpmn:UserTask', status: 'end', candidateGroups: ['Manager'], input: { decision: 'approve' } },
    { seq: 4, elementId: 'Done', name: 'Repaid', type: 'bpmn:EndEvent', status: 'end' },
  ];
  const stories = { 3: { by: [{ label: 'Invoke Item', userName: 'mia', data: { decision: 'approve' } }],
    events: [{ word: 'started · waits', decisions: [{ action: 'offered: Manager', why: 'policy Line manager approval' }] }] } };
  const rationale = [
    { label: 'Start Process', data: { amount: 40 }, events: [{ id: 'Start', name: 'Claim made', seq: 1, word: 'started', decisions: [] }] },
    { label: 'Invoke Item', name: 'Manager approves', userName: 'mia', data: { decision: 'approve' },
      events: [{ id: 'Approve', name: 'Manager approves', seq: 3, word: 'completed by mia', decisions: [] }, { id: 'Done', name: 'Repaid', seq: 4, word: 'ended', decisions: [{ action: 'told: requester', why: 'policy Claim notice' }] }] },
  ];
  const json = body => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await context.route(url => /\/ui\/data\/catalog(\?|$)/.test(url.pathname + url.search), route => route.fulfill(json({ models: [model], policies: [], tryUrl: '' })));
  await context.route('**/ui/data/catalog/diagram/**', route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg }));
  await context.route('**/ui/data/catalog/simulate', route => route.fulfill(json({ runId: 'run-1', scenario: 'Approved', ok: true })));
  await context.route('**/ui/data/catalog/run/**', route => route.fulfill(json({ selectedRun: { items, stories, logs: [], rationale, timeline: {} } })));
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'designer');
  await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  await page.goto(web.base + '/ui/#catalog?model=claim');
  await page.locator('[data-act="simulate"]').first().click();
  // both on as the run opens; at its end, the last step's card
  await page.locator('.model-view-status').filter({ hasText: '4 of 4' }).waitFor();
  assert.ok(await page.locator('[data-act="run-option"][data-id="details"]').isChecked());
  assert.ok(await page.locator('[data-act="run-option"][data-id="close-up"]').isChecked());
  const card = page.locator('.catalog-figure .catalog-closeup');
  assert.match(await card.innerText(), /#4 Repaid/);
  // back to the task: its card shows who it was offered to, the data given there and why, beside the task's shape
  await page.locator('[data-act="run-control"][data-id="back"]').click();
  await page.locator('.model-view-status').filter({ hasText: '3 of 4' }).waitFor();
  const text = await card.innerText();
  assert.match(text, /#3 Manager approves/);
  assert.match(text, /offered to Manager/);
  assert.match(text, /decision\s+approve/);
  assert.match(text, /offered: Manager/);
  const [c, s] = [await card.boundingBox(), await page.locator('[data-element-id="Approve"] rect').boundingBox()];
  assert.ok(c.x >= s.x + s.width && c.x - (s.x + s.width) < 40, `the card is just right of the task (${c.x} vs ${s.x + s.width})`);
  // a flow taken: the step before it stays shown
  await page.locator('[data-act="run-control"][data-id="back"]').click();
  await page.locator('.model-view-status').filter({ hasText: '2 of 4' }).waitFor();
  assert.match(await card.innerText(), /#1 Claim made/);
  // Show details: the step and its Rationale, readable (the raw JSON folded away)
  const why = page.locator('.catalog-sim-why').first();
  assert.match(await why.innerText(), /#1 Claim made · done/);
  assert.equal(await page.locator('details:has(.model-view-data)').first().getAttribute('open'), null);
  // and the whole run's Rationale, step by step, open
  const whole = page.locator('details.catalog-rationale');
  assert.equal(await whole.getAttribute('open'), '');
  assert.match(await whole.innerText(), /Rationale: the whole run, step by step[\s\S]*Step 1 · Start Process[\s\S]*Step 2 · Invoke Item Manager approves by mia[\s\S]*told: requester policy Claim notice/);
  // Close-up off: no card; Show details off: no story
  await page.locator('[data-act="run-option"][data-id="close-up"]').uncheck();
  await page.waitForFunction(() => !document.querySelector('.catalog-closeup'));
  await page.locator('[data-act="run-option"][data-id="details"]').uncheck();
  await page.waitForFunction(() => !document.querySelector('.catalog-sim-why'));
  assert.deepEqual(problems, []);
  await context.close();
});
