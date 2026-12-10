// @features: instance-page
// The instance page's filters: a type of element, then an element of it; the items (each with its what and why) and the
// logs show only their rows.
//   npm run test:ui
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, PASSWORD, FIXTURES, exitIfAlone } from '../support/webApp.mjs';

let web, browser, instanceId;
test.before(async () => {
    web = await startWebApp();
    browser = await chromium.launch();
    const { instance } = await web.bpmnServer.engine.start('leave-request', {});
    await web.bpmnServer.engine.invoke({ id: instance.id, 'items.elementId': 'Submit' }, { days: 10 }, 'admin');
    instanceId = instance.id;
});
test.after(async () => {
    await browser?.close();
    await web?.stop();
    exitIfAlone();
});

async function openInstance(id = instanceId) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
    await page.goto(`${web.base}/instanceDetails?id=${id}`);
    await page.click('#logs-heading');       // the logs, open: by their heading
    return { page, errors, close: () => context.close() };
}

const visible = (page, selector) => page.locator(selector).evaluateAll(trs => trs.filter(tr => !tr.hidden).map(tr => tr.dataset.element ?? tr.textContent));

const items = page => visible(page, '#dataTable tbody tr.item-row');

test('a type shows its elements in the items, and the log lines that name them; no Rationale of its own', async () => {
    const { page, errors, close } = await openInstance();
    assert.equal(await page.inputValue('#filter-type'), '');
    assert.equal(await page.locator('#filter-count').innerText(), '');
    const everything = await items(page);
    assert.ok(everything.length >= 7, everything.join());
    const columns = await page.locator('#dataTable thead th').count();
    assert.equal(await page.locator('#dataTable tbody tr.item-row').first().locator('td').count(), columns, 'a header for each column');
    const order = await page.locator('main section h2').allInnerTexts();
    assert.ok(!order.includes('Rationale'), 'its what and why are the items\': ' + order.join(' | '));
    assert.equal(await page.locator('#dataTable tbody tr.item-why').first().isVisible(), false, 'each item closed');

    await page.selectOption('#filter-type', 'bpmn:UserTask');
    assert.deepEqual(await items(page), ['Submit', 'Approve']);
    const options = await page.locator('#filter-element option').evaluateAll(os => os.filter(o => !o.hidden).map(o => o.value));
    assert.deepEqual(options, ['', 'Submit', 'Approve'], 'the elements of the type');
    assert.match(await page.locator('#filter-count').innerText(), /^2 of \d+ items$/);
    const logs = await visible(page, '#logs tr.log-row');
    assert.ok(logs.length > 0 && logs.every(l => /\bSubmit\b|\bApprove\b/.test(l)), 'only lines that name them');

    await page.selectOption('#filter-element', 'Submit');
    assert.deepEqual(await items(page), ['Submit']);
    assert.ok((await visible(page, '#logs tr.log-row')).every(l => /\bSubmit\b/.test(l) && !/'Approve'/.test(l)));

    await page.click('#filter-clear');
    const allItems = await items(page);
    assert.ok(allItems.length >= 7, allItems.join());
    assert.equal(await page.locator('#filter-count').innerText(), '');
    assert.deepEqual(errors, []);
    await close();
});

test('an item opens to what happened to it and why: a flow its condition and the value read; the filter keeps it with its item', async () => {
    const { page, errors, close } = await openInstance();
    await page.click('#filter-clear');
    const flow = page.locator('#dataTable tbody tr.item-row[data-element="ToApprove"]');
    const why = page.locator(`#why-${await flow.getAttribute('data-seq')}`);
    assert.equal(await why.isVisible(), false, 'closed');
    await flow.locator('.item-why-toggle').click();
    assert.equal(await why.isVisible(), true, 'opened by its toggle');
    assert.match(await why.innerText(), /taken[\s\S]*result: true \(days=10\)/);
    // a user task: who completed it, with what
    const submit = page.locator('#dataTable tbody tr.item-row[data-element="Submit"]');
    await submit.locator('.item-why-toggle').click();
    assert.match(await page.locator(`#why-${await submit.getAttribute('data-seq')}`).innerText(), /Invoke Item by admin\s*\{"days":10\}[\s\S]*completed by admin/);
    // the filter hides an open item with its what and why, and shows them again
    await page.selectOption('#filter-type', 'bpmn:UserTask');
    assert.equal(await why.isVisible(), false, 'hidden with its flow');
    await page.click('#filter-clear');
    assert.equal(await why.isVisible(), true, 'shown again, still open');
    await flow.locator('.item-why-toggle').click();
    assert.equal(await why.isVisible(), false, 'and closed');
    assert.deepEqual(errors, []);
    await close();
});

test('the diagram numbers its elements by their items\' seq, as the items table; Simulate shows the run as the editor does', async () => {
    const { page, errors, close } = await openInstance();
    // the shapes' items (a flow has no badge)
    const seqs = await page.locator('#dataTable tbody tr.item-row').evaluateAll(trs => trs
        .filter(tr => !/bpmn:SequenceFlow/.test(tr.innerText)).map(tr => tr.cells[1].innerText.trim()));
    await page.waitForSelector('[id^="seq_"]', { state: 'attached' });
    const badges = await page.locator('[id^="seq_"]').evaluateAll(els => els.map(e => e.id.slice(4)));
    assert.deepEqual([...badges].sort((a, b) => a - b), [...seqs].sort((a, b) => a - b), 'a badge per item, by its seq');
    const submit = await page.locator('#seq_3').evaluate(e => e.textContent.trim());
    assert.equal(submit, '3', "Submit's badge is its seq (from 1)");
    // Simulate, as the editor's: paused on the first change; Step; details from the Rationale; Play the rest; Stop
    await page.waitForSelector('#startSimulation:not([disabled])');
    await page.clock.install();     // Play's pauses (450ms a change) on the page's clock, moved on below
    await page.click('#startSimulation');
    const panel = page.locator('#simulation .test-sim-panel');
    assert.equal(await panel.isVisible(), true);
    assert.match(await panel.locator('.test-sim-text').innerText(), /^1 of \d+: .*started$/);
    assert.equal(await page.locator('[id^="seq_"]').evaluateAll(bs => bs.filter(b => b.style.display !== 'none').length), 1, 'the first item\'s number alone');
    assert.equal(await page.locator('.djs-element.test-started').count(), 1);
    await panel.locator('.test-sim-step').click();
    await panel.locator('.test-sim-step').click();
    assert.match(await panel.locator('.test-sim-text').innerText(), /^3 of \d+: /);
    await panel.locator('.test-sim-back').click();
    assert.match(await panel.locator('.test-sim-text').innerText(), /^2 of \d+: /);
    // Show details: what the Rationale says of the change shown
    assert.equal(await panel.locator('.test-sim-details').isVisible(), false);
    await panel.locator('.test-sim-details-on').check();
    assert.equal(await panel.locator('.test-sim-details').isVisible(), true);
    assert.ok((await panel.locator('.test-sim-details li').count()) > 0);
    assert.match(await panel.locator('.test-sim-details .test-sim-details-item').innerText(), /^#\d+ \S/, 'which item: its number first');
    // what it is at this change, not at the run's end: back at the first, the start event has only started
    await panel.locator('.test-sim-back').click();
    assert.match(await panel.locator('.test-sim-text').innerText(), /^1 of \d+: .*started$/);
    assert.match(await panel.locator('.test-sim-details .test-sim-details-item').innerText(), /· started$/, 'started, not done: it ends at a later change');
    await panel.locator('.test-sim-step').click();
    assert.match(await panel.locator('.test-sim-details .test-sim-details-item').innerText(), /· (done|taken)$/);
    await panel.locator('.test-sim-play').click();
    const end = panel.locator('.test-sim-text:text("End of the run (")');
    for (let i = 0; i < 300 && !(await end.count()); i++) await page.clock.runFor(1000);
    await end.waitFor({ timeout: 5000 });
    assert.ok(await page.locator('.djs-element.test-passed').count() > 0, 'done: green');
    assert.equal(await page.locator('.djs-element.test-waiting').count(), 1, 'Approve still waits: orange');
    await panel.locator('.test-sim-stop').click();
    assert.equal(await panel.isVisible(), false);
    assert.equal(await page.locator('.djs-element.test-passed, .djs-element.test-waiting, .djs-element.test-started').count(), 0, 'the diagram as it was');
    assert.deepEqual(errors, []);
    await close();
});

test('opened to be played (?simulate, the catalog\'s): it plays by itself, its details and close-ups on, for that page alone', async () => {
    const { page, errors, close } = await openInstance();
    await page.evaluate(() => { localStorage.setItem('bpmn-web.simulate.details', '0'); });
    await page.goto(`${web.base}/instanceDetails?id=${instanceId}&simulate`);
    const panel = page.locator('#simulation .test-sim-panel');
    await panel.waitFor({ state: 'visible' });
    assert.equal(await panel.locator('.test-sim-details-on').isChecked(), true, 'details on');
    assert.equal(await panel.locator('.test-sim-stage-on').isChecked(), true, 'close-ups on');
    await page.waitForFunction(() => /^[2-9]\d* of \d+: /.test(document.querySelector('#simulation .test-sim-text')?.textContent || ''), null, { timeout: 20000 });
    assert.equal(await panel.locator('.test-sim-details').isVisible(), true, 'the details shown as it plays');
    assert.equal(await page.evaluate(() => localStorage.getItem('bpmn-web.simulate.details')), '0', 'what this browser remembers is unchanged');
    assert.deepEqual(errors, []);
    await close();
});

test('Simulate moves: a flow taken draws itself and a token travels it, a started element glows; Back moves nothing; less motion, none', async () => {
    // a model drawn with its flows (Invoice), past its first task
    fs.copyFileSync(path.join(FIXTURES, 'Invoice.bpmn'), path.join(web.definitionsPath, 'Invoice.bpmn'));
    const started = await web.bpmnServer.engine.start('Invoice', {}, null, 'admin');
    const invoice = started.id ?? started.instance?.id;
    await web.bpmnServer.engine.invoke({ id: invoice, 'items.elementId': 'task_issue_invoice', 'items.status': 'wait' }, {}, 'admin');
    const { page, errors, close } = await openInstance(invoice);
    await page.waitForSelector('#startSimulation:not([disabled])');
    await page.click('#startSimulation');
    const panel = page.locator('#simulation .test-sim-panel');
    // a token comes and goes within a change: watched for as it is added
    await page.evaluate(() => {
        window.__tokens = 0;
        new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('sim-token')) window.__tokens++; })))
            .observe(document.querySelector('.instance-diagram'), { childList: true, subtree: true });
    });
    // step until a flow is taken: its line drawn as it goes, a token on it, gone when it arrives
    for (let i = 0; i < 8 && !(await page.evaluate(() => window.__tokens)); i++) {
        await panel.locator('.test-sim-step').click();
        await page.waitForTimeout(50);
    }
    assert.ok(await page.evaluate(() => window.__tokens) > 0, 'a token travels the flow taken');
    assert.ok(await page.locator('.djs-connection.sim-anim').count() > 0, 'the flow taken, drawn');
    await page.waitForFunction(() => !document.querySelector('.sim-token'), null, { timeout: 3000 });
    assert.ok(await page.locator('.djs-shape.sim-anim').count() > 0, 'the elements that changed, animated');
    // Back draws the changes before again, without moving them
    await page.evaluate(() => document.querySelectorAll('.sim-anim').forEach(e => e.classList.remove('sim-anim')));
    await panel.locator('.test-sim-back').click();
    assert.equal(await page.locator('.sim-anim, .sim-token').count(), 0, 'Back: nothing moves');
    await panel.locator('.test-sim-stop').click();
    assert.deepEqual(errors, []);
    await close();
    // less motion asked for: the changes show without moving
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const still = await context.newPage();
    await still.goto(web.base + '/login');
    await still.fill('#userName', 'admin');
    await still.fill('#password', PASSWORD);
    await Promise.all([still.waitForURL(url => !url.pathname.startsWith('/login')), still.click('button[type=submit]')]);
    await still.goto(`${web.base}/instanceDetails?id=${invoice}`);
    await still.waitForSelector('#startSimulation:not([disabled])');
    await still.click('#startSimulation');
    for (let i = 0; i < 5; i++) await still.locator('#simulation .test-sim-step').click();
    assert.equal(await still.locator('.sim-anim, .sim-token').count(), 0);
    assert.ok(await still.locator('.djs-element.test-passed').count() > 0, 'the changes still shown');
    await context.close();
});

test('the Model report and the logs open by their headings', async () => {
    const { page, errors, close } = await openInstance();
    assert.equal(await page.locator('#logs').isVisible(), true, 'opened by its heading');
    assert.equal(await page.locator('#docs').isHidden(), true);
    await page.click('#docs-heading');
    assert.equal(await page.locator('#docs').isVisible(), true);
    assert.equal(await page.locator('#showDoc').getAttribute('aria-expanded'), 'true');
    await page.click('#docs-heading');
    assert.equal(await page.locator('#docs').isHidden(), true);
    assert.deepEqual(errors, []);
    await close();
});

test('a click on an element of the diagram: its popup says what the Model report says of it, and what this run did', async () => {
    const { page, errors, close } = await openInstance();
    await page.waitForSelector('#model-report .report-element[data-element-id="Submit"]', { state: 'attached' });
    await page.locator('.instance-diagram .djs-element[data-element-id="Submit"]').click();
    const popup = page.locator('.report-popup-dialog .report-popup');
    await popup.waitFor();
    const reportSettings = await page.locator('#model-report .report-element[data-element-id="Submit"] .report-settings').first().evaluate(e => e.textContent);
    assert.equal(await popup.locator('.report-settings').first().evaluate(e => e.textContent), reportSettings, 'the report\'s settings');
    assert.match(await popup.locator('h3').first().innerText(), /Submit/);
    assert.match(await popup.locator('.report-popup-run').innerText(), /In this run: #3 ended/);
    assert.equal(await popup.locator('.report-flow').count(), 0, 'the popup leaves out its outgoing flows (the Model report keeps them)');
    // another element: the same popup, now of it
    await page.locator('.instance-diagram .djs-element[data-element-id="Approve"]').click();
    await page.waitForFunction(() => /#\d+ waits/.test(document.querySelector('.report-popup-run')?.textContent || ''));
    assert.equal(await page.locator('.report-popup-dialog').count(), 1);
    assert.deepEqual(errors, []);
    await close();
});
