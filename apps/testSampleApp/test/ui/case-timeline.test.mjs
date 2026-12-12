// @features: instance-page
// A case's timeline on its instance page (docs/design/case-timeline.md §3): a lane per step (or per person), a task
// waiting then worked on, by whom; the policies' marks; a bar's click says its step.
//   npm run test:ui
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startWebApp, PASSWORD, FIXTURES, exitIfAlone } from '../support/webApp.mjs';

let web, browser;
test.before(async () => {
    web = await startWebApp();
    browser = await chromium.launch();
    fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
    for (const f of fs.readdirSync(path.join(FIXTURES, 'policies'))) if (f !== 'vocabulary.json') fs.copyFileSync(path.join(FIXTURES, 'policies', f), path.join(web.definitionsPath, 'policies', f));
    fs.copyFileSync(path.join(FIXTURES, 'Policy Leave.bpmn'), path.join(web.definitionsPath, 'Policy Leave.bpmn'));
});
test.after(async () => {
    await browser?.close();
    await web?.stop();
    exitIfAlone();
});

test('the timeline: a lane per step, the task by who had it; a bar says its step; by person; nothing breaks', async () => {
    const srv = web.bpmnServer;
    const started = await srv.engine.start('Policy Leave', { days: 3 }, null, 'ann');
    const task = started.instance.items.find(i => i.elementId === 'Approve');
    await srv.engine.assign({ 'items.id': task.id }, {}, { assignee: 'bob' }, 'bob');
    await srv.engine.invoke({ 'items.id': task.id }, {}, 'bob');

    const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);
    await page.goto(`${web.base}/instanceDetails?id=${started.instance.id}`);
    await page.waitForSelector('#caseTimeline svg .tl-lane');

    const lanes = await page.locator('#caseTimeline .tl-lane').allTextContents();
    assert.ok(lanes.some(l => l.startsWith('Approve')), lanes.join(' | '));   // a lane's name, then its hover title
    assert.ok(!lanes.some(l => /^Flow_/.test(l)), 'the flows are not steps');
    assert.match(await page.locator('#caseTimeline .timeline-range').textContent(), /^\w{3} \d+ \w{3} \d\d:\d\d → /);
    // the task: someone had it (bob, who claimed it)
    assert.ok(await page.locator('#caseTimeline .tl-working, #caseTimeline .tl-instant').count());
    await page.locator('#caseTimeline .tl-working').first().click({ force: true }).catch(() => page.locator('#caseTimeline .tl-instant').first().click({ force: true }));
    await page.waitForSelector('#caseTimeline .timeline-detail-title');
    assert.match(await page.locator('#caseTimeline .timeline-said').textContent(), /started/);
    // by person: a lane for bob
    await page.click('#caseTimeline button:has-text("By person")');
    assert.ok((await page.locator('#caseTimeline .tl-lane').allTextContents()).some(l => l.startsWith('bob')));
    // the page's filter: the timeline follows it, as the items and the Rationale do
    await page.click('#caseTimeline button:has-text("By step")');
    await page.selectOption('#filter-element', 'Approve');
    const filtered = (await page.locator('#caseTimeline .tl-lane').allTextContents()).filter(l => l !== 'Policies');
    assert.deepEqual(filtered.map(l => l.replace(/^(.+?)\1$/, '$1')), ['Approve'], filtered.join(' | '));
    await page.click('#filter-clear');
    assert.ok((await page.locator('#caseTimeline .tl-lane').count()) > 2, 'cleared: every step again');
    // drag across the time: zoomed into it, the bars wider; Fit: all again
    const width = async () => Number(await page.locator('#caseTimeline rect.tl-bar').first().getAttribute('width') ?? 0);
    const before = await width();
    // the filter cleared draws the timeline again, and again when the page beside it changes size (its ResizeObserver):
    // its picture once it stays the same one, a few frames and a moment on (a slower runner measured the first one, gone)
    await page.waitForFunction(() => new Promise(done => {
        const svg = document.querySelector('#caseTimeline svg');
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() =>
            done(!!svg && svg.isConnected && svg === document.querySelector('#caseTimeline svg')), 250)));
    }));
    const box = await page.locator('#caseTimeline svg').boundingBox();
    await page.mouse.move(box.x + 200, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 420, box.y + 50, { steps: 5 });
    await page.mouse.up();
    assert.ok(await width() > before, `zoomed in: ${before} → ${await width()}`);
    await page.click('#caseTimeline button:has-text("Fit")');
    assert.equal(await width(), before, 'Fit: as it was');

    // Vertical: down the page, each step in time order under its day, who had it, how long; the browser keeps it
    await page.click('#caseTimeline button:has-text("Vertical")');
    await page.waitForSelector('#caseTimeline .timeline-list');
    assert.equal(await page.locator('#caseTimeline svg').count(), 0, 'no lanes');
    assert.match(await page.locator('#caseTimeline .timeline-day').first().textContent(), /^\w{3} \d+ \w{3} \d{4}$/);
    const approve = page.locator('#caseTimeline .timeline-task').filter({ hasText: 'Approve' }).first();
    assert.match(await approve.textContent(), /^\d\d:\d\d.*Approve · \w+.*bob[\s\S]*waited .* · worked /);
    await approve.locator('button').click();
    assert.match(await page.locator('#caseTimeline .timeline-detail-title').textContent(), /^Approve/, 'a click says its step');
    // it follows the filter, as the lanes do
    await page.selectOption('#filter-element', 'Approve');
    assert.deepEqual((await page.locator('#caseTimeline .timeline-entry:not(.timeline-mark) b').allTextContents()), ['Approve']);
    await page.click('#filter-clear');
    // kept: the page opened again draws it down; Horizontal back
    await page.reload();
    await page.waitForSelector('#caseTimeline .timeline-list');
    await page.click('#caseTimeline button:has-text("Horizontal")');
    await page.waitForSelector('#caseTimeline svg .tl-lane');
    assert.deepEqual(errors, []);
    await context.close();
});
