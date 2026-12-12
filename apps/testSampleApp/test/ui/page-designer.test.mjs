// @features: page-json
// The page designer and a page's blocks in a browser (pages-decisions B17, B23, B26, B44, B45, B48): drawn and wired by
// design.js and blocks.js, their layout changes made by layout.js. Nothing saved: the product's page stays as it is.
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

async function signedIn() {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', e => problems.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);
    return { context, page, problems };
}
const centre = async loc => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
async function drag(page, from, to, steps = 12) {
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up();
}

test('the designer: a block split, undone and redone; a change over another block refused; moved; two swapped', async () => {
    const { context, page, problems } = await signedIn();
    await page.goto(web.base + '/ui/page/design.html?page=cases');
    await page.waitForSelector('#grid .blk');
    const blocks = page.locator('#grid > .blk'), note = page.locator('#bar .note');
    const n = await blocks.count();
    assert.ok(n >= 5, `the Cases page's blocks: ${n}`);

    // a block clicked: its pop-up; split one above the other: a block more, the new one empty (B45)
    const list = page.locator('#grid > .blk', { hasText: 'Case list' }).first();
    const at = await centre(list.locator('.mbody'));
    await page.mouse.click(at.x, at.y);
    await page.click('.pop button[data-split="b"]');
    await page.waitForFunction(k => document.querySelectorAll('#grid > .blk').length === k + 1, n);
    assert.match(await note.textContent(), /Split into 2/);
    assert.equal(await page.locator('#grid > .blk.empty').count(), 1);

    // undone and redone (B48)
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    await page.waitForFunction(k => document.querySelectorAll('#grid > .blk').length === k, n);
    assert.match(await note.textContent(), /Undone/);
    await page.keyboard.press('Control+y');
    await page.waitForFunction(k => document.querySelectorAll('#grid > .blk').length === k + 1, n);
    await page.keyboard.press('Control+z');
    await page.waitForFunction(k => document.querySelectorAll('#grid > .blk').length === k, n);

    // its right edge dragged over the block beside it: refused, the page stays whole
    const edge = await centre(list.locator('.edge-r'));
    const cell = (await page.locator('#grid').boundingBox()).width / 12;
    await drag(page, edge, { x: edge.x + 2 * cell, y: edge.y });
    assert.match(await note.textContent(), /Not done: .* would be over /);

    // moved into the empty row under the blocks (B44: fitted to the space when it does not fit as it is)
    // the Items block (its title exactly that: not Items Filter) dragged onto the empty row's cell under its middle
    const items = page.locator('#grid > .blk').filter({ has: page.locator('.mtitle', { hasText: /^Items$/ }) });
    const lastRow = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#grid .cell')].map(c => Number(c.dataset.cell.split(',')[1]))));
    await drag(page, await centre(items.locator('.mbody')), await centre(page.locator(`#grid .cell[data-cell="8,${lastRow}"]`)));
    assert.match(await note.textContent(), /^Moved/);

    // dropped onto another block: what is inside them changes places (B23)
    const listAt = await list.getAttribute('data-block'), head = page.locator('#grid > .blk').nth(2);
    const headAt = await head.getAttribute('data-block'), headTitle = (await head.locator('.mtitle').first().textContent()).trim();
    await drag(page, await centre(head.locator('.mbody')), await centre(page.locator(`#grid > .blk[data-block="${listAt}"] .mbody`)));
    assert.match(await note.textContent(), /changed places/);
    assert.equal((await page.locator(`#grid > .blk[data-block="${listAt}"] .mtitle`).first().textContent()).trim(), headTitle, 'the list\'s place holds what the other block held');
    assert.match(await page.locator(`#grid > .blk[data-block="${headAt}"] .mbar`).textContent(), /Case list/);

    // nothing saved: Discard takes it back
    await page.click('#bar [data-act="discard"]');
    assert.match(await note.textContent(), /discarded/);
    assert.deepEqual(problems, []);
    await context.close();
});

test('a page\'s blocks: a right edge dragged moves the boundary and is kept; a title bar dropped on another swaps their places', async () => {
    const { context, page, problems } = await signedIn();
    await page.goto(web.base + '/ui/page/cases');
    await page.waitForSelector('.blocks > .blk[data-panel="caseList"]');
    const grid = page.locator('.blocks');
    const before = await grid.evaluate(g => g.style.gridTemplateColumns);

    // B17: the boundary follows the pointer, kept by the browser
    const edge = page.locator('.blk[data-panel="caseList"] > .blk-resize');
    const e = await centre(edge);
    await drag(page, e, { x: e.x + 120, y: e.y });
    const after = await grid.evaluate(g => g.style.gridTemplateColumns);
    assert.notEqual(after, before, 'the columns\' widths changed');
    const split = await page.evaluate(() => JSON.parse(localStorage.getItem('owf.split.cases')));
    assert.ok(split.k === 5 && split.r > 0.1 && split.r < 0.9, JSON.stringify(split));
    await page.reload();
    await page.waitForSelector('.blocks > .blk[data-panel="caseList"]');
    // kept after a reload (the boundary is kept to 4 decimals: the widths alike to 0.01)
    const fr = t => [...t.matchAll(/([\d.]+)fr/g)].map(m => Number(m[1]));
    const reloaded = fr(await grid.evaluate(g => g.style.gridTemplateColumns));
    assert.ok(fr(after).every((w, c) => Math.abs(w - reloaded[c]) < 0.01), `kept after a reload: ${reloaded}`);

    // B23: a block's title bar dropped onto another: the two swap places, kept for this person
    const filters = page.locator('.blocks > .blk[data-panel="caseFilters"]'), list = page.locator('.blocks > .blk[data-panel="caseList"]');
    const was = await list.evaluate(b => b.style.gridColumn);
    // dropped near the list's top, not its centre: with the cases of a full run the list is taller than the window
    await filters.locator('.pctl').dragTo(list, { targetPosition: { x: 60, y: 12 } });
    await page.waitForFunction(() => !!localStorage.getItem('owf.places.cases'));
    await page.waitForFunction(w => document.querySelector('.blocks > .blk[data-panel="caseList"]')?.style.gridColumn !== w, was);
    const places = await page.evaluate(() => JSON.parse(localStorage.getItem('owf.places.cases')));
    assert.deepEqual(places.caseList, { x: 0, y: 0, w: 12, h: 1 }, 'the list took the filters\' place');

    await page.evaluate(() => { localStorage.removeItem('owf.places.cases'); localStorage.removeItem('owf.split.cases'); });
    assert.deepEqual(problems, []);
    await context.close();
});
