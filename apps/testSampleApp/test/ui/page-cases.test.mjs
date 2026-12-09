// @features: page-json
// @features: page-json
// The Cases and Instance Details pages in a browser: the cases, the one chosen (read once, kept when chosen again), its
// steps; read again after work done on the page; a case opened by its address (?case=<id>).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startWebApp, PASSWORD, exitIfAlone } from '../support/webApp.mjs';

let web, browser;
test.before(async () => {
    web = await startWebApp();
    browser = await chromium.launch();
});
test.after(async () => {
    await browser?.close();
    await web?.stop();
    exitIfAlone();
});

test('Cases: the list, a case chosen and its steps, the first case again not read twice; nothing breaks', async () => {
    const srv = web.bpmnServer;
    const first = (await srv.engine.start('leave-request', { note: 'first' }, null, 'admin')).instance.id;
    const second = (await srv.engine.start('leave-request', { note: 'second' }, null, 'admin')).instance.id;

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const problems = [], reads = [];
    page.on('pageerror', e => problems.push(e.message));
    page.on('response', r => r.status() >= 400 && problems.push(`${r.status()} ${new URL(r.url()).pathname}`));
    page.on('request', r => { const m = /\/data\/case\/([^/?#]+)$/.exec(new URL(r.url()).pathname); if (m) reads.push(decodeURIComponent(m[1])); });
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);

    await page.goto(web.base + '/ui/page/cases');
    await page.waitForSelector(`tr[data-case="${first}"]`);
    assert.ok(await page.locator(`tr[data-case="${second}"]`).count(), 'both cases listed');

    // a case chosen: it is read, its steps drawn (the items view), the title bar's count from them
    await page.click(`tr[data-case="${first}"]`);
    await page.waitForSelector(`tr.on[data-case="${first}"]`);
    const items = page.locator('section[data-panel="items"]');
    await items.waitFor();
    await page.waitForFunction(() => /Submit request/.test(document.querySelector('section[data-panel="items"]')?.textContent ?? ''));
    assert.ok(Number(await items.getAttribute('data-count')) > 0, 'the steps counted');

    // the other, then the first again: the first not read a second time
    await page.click(`tr[data-case="${second}"]`);
    await page.waitForSelector(`tr.on[data-case="${second}"]`);
    await page.waitForFunction(id => /Submit request/.test(document.querySelector('section[data-panel="items"]')?.textContent ?? '') && location.hash.includes(id), second);
    await page.click(`tr[data-case="${first}"]`);
    await page.waitForSelector(`tr.on[data-case="${first}"]`);
    assert.equal(reads.filter(id => id === first).length, 1, `read once: ${reads.join(', ')}`);
    assert.equal(reads.filter(id => id === second).length, 1, `read once: ${reads.join(', ')}`);

    // work done elsewhere on the page (a small panel's owf:work): the list and the chosen case read again
    await srv.engine.invoke({ id: first, 'items.elementId': 'Submit' }, {}, 'admin').catch(() => null);
    await page.evaluate(() => window.dispatchEvent(new Event('owf:work')));
    await page.waitForFunction(n => performance.getEntriesByType('resource').filter(e => e.name.includes('/data/case/')).length > n, 2);
    assert.equal(reads.filter(id => id === first).length, 2, `read again after the work: ${reads.join(', ')}`);

    assert.deepEqual(problems, []);
    await context.close();
});

test('Instance Details: a case by its address, its steps drawn; a case not there says so; nothing breaks', async () => {
    const id = (await web.bpmnServer.engine.start('leave-request', { note: 'viewer' }, null, 'admin')).instance.id;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', e => problems.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);

    await page.goto(`${web.base}/ui/page/case-viewer?case=${encodeURIComponent(id)}`);
    await page.waitForFunction(() => /Submit request/.test(document.querySelector('section[data-panel="items"]')?.textContent ?? ''));
    await page.goto(`${web.base}/ui/page/case-viewer?case=no-such-case`);
    await page.waitForFunction(() => !/Reading the case/.test(document.body.textContent) && document.querySelector('p.note'));
    assert.ok((await page.locator('p.note').textContent()).length > 0, 'it says the case cannot be shown');
    assert.deepEqual(problems, []);
    await context.close();
});
