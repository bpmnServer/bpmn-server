// @features: playground
// The Modeler's Playground tab (modeler/src/playground): its box completes what a model's script has there: this (the
// step's fields), data (the working copy's names now, at any depth, and the model's), instance, log(); FEEL the names bare.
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
});
test.after(async () => {
    await browser?.close();
    await web?.stop();
    exitIfAlone();
});

test('the Playground box completes this, data (the working copy, nested), instance and log()', async () => {
    fs.copyFileSync(path.join(FIXTURES, 'leave-request.bpmn'), path.join(web.definitionsPath, 'Playground Completion.bpmn'));
    await web.bpmnServer.engine.install({ rebuild: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'admin');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
    await page.goto(`${web.base}/model/edit/Playground Completion`);
    await page.waitForSelector('#js-canvas .djs-element[data-element-id="Submit"]');
    await page.click('#js-tab-playground');
    await page.selectOption('.pg-where', '');
    await page.click('.pg-view:has-text("JSON")');
    await page.fill('.pg-data', JSON.stringify({ days: 8, employee: { name: 'Priya', grade: 3 } }));

    const box = page.locator('.pg-expression .cm-content');
    const options = () => page.locator('.cm-tooltip-autocomplete li').allInnerTexts();
    const typeIn = async text => { await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.type(text); await page.waitForSelector('.cm-tooltip-autocomplete'); };

    await typeIn('da');
    assert.ok((await options()).some(o => o.startsWith('data')), 'data at the top');
    await typeIn('data.');
    let got = (await options()).join('|');
    assert.match(got, /days/, 'the working copy names');
    assert.match(got, /employee/);
    await typeIn('data.employee.');
    got = (await options()).join('|');
    assert.match(got, /name/, 'at any depth');
    assert.match(got, /grade/);
    await typeIn('this.');
    got = (await options()).join('|');
    assert.match(got, /candidateGroups/, "the step's fields");
    assert.match(got, /assignee/);
    await typeIn('this.data.');
    assert.match((await options()).join('|'), /days/, 'this.data is data');
    await typeIn('lo');
    assert.ok((await options()).some(o => o.startsWith('log')), 'log()');

    // FEEL: the names bare
    await page.selectOption('.playground-panel select[aria-label=Language]', 'feel');
    await typeIn('emp');
    assert.ok((await options()).some(o => o.startsWith('employee')));

    // Ctrl+Enter still runs it
    await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
    await page.selectOption('.playground-panel select[aria-label=Language]', 'javascript');
    await page.keyboard.type('data.days * 2');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Enter');
    await page.waitForFunction(() => /= 16/.test(document.querySelector('.pg-out').textContent));

    // the copy as a table: a tree, a click on a name inserts its path
    await page.click('.pg-view:has-text("Table")');
    const rows = () => page.locator('table.pg-tree tbody tr').allInnerTexts();
    got = (await rows()).join('|');
    assert.match(got, /employee/);
    assert.match(got, /grade\s+3\s+number/, 'its children under it: ' + got);
    await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
    await page.click('table.pg-tree code.pg-name:text-is("grade")');
    assert.equal((await box.innerText()).trim(), 'data.employee.grade');
    await page.click('table.pg-tree tr:has(code:text-is("employee")) .pg-tree-arrow');
    got = (await rows()).join('|');
    assert.equal((await rows()).length, 2, 'closed: its children not listed: ' + got);
    // a run's changes shown in it
    await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
    await page.keyboard.type('data.days = 9');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Enter');
    await page.waitForSelector('table.pg-tree tr.pg-tree-changed');
    assert.match(await page.locator('table.pg-tree tr.pg-tree-changed').innerText(), /days\s+9/);
    assert.deepEqual(errors, []);
    await context.close();
});

test('the Playground as a debugger: a case, the element selected on the diagram: its last step (status, input, output); a flow: taken or not; its record', async () => {
  fs.copyFileSync(path.join(FIXTURES, 'leave-request.bpmn'), path.join(web.definitionsPath, 'Playground Focus.bpmn'));
  await web.bpmnServer.engine.install({ rebuild: true });
  const run = await web.bpmnServer.engine.start('Playground Focus', { days: 2 }, 'Requested', 'admin');
  await web.bpmnServer.engine.invoke({ id: run.id, 'items.elementId': 'Submit' }, { days: 12 }, 'admin');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'admin');
  await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  await page.goto(`${web.base}/model/edit/Playground Focus`);
  await page.waitForSelector('#js-canvas .djs-element[data-element-id="Submit"]');
  await page.click('#js-tab-playground');
  await page.waitForSelector(`.pg-where option[value="${run.id}"]`, { state: 'attached' });
  await page.selectOption('.pg-where', run.id);
  await page.waitForSelector('.pg-step:not([hidden])');
  const select = id => page.evaluate(id => {
    const registry = window.bpmnModeler.get('elementRegistry');
    window.bpmnModeler.get('selection').select(registry.get(id));
  }, id);

  await select('Submit');
  await page.waitForSelector('.pg-step-view:not([hidden]) table.pg-tree');
  const view = page.locator('.pg-step-view');
  assert.match(await view.locator('summary').innerText(), /This step: Submit/);
  const text = await view.innerText();
  assert.match(text, /status\s+"end"/, text);
  assert.match(text, /input/);
  assert.equal(await page.locator('.pg-step').inputValue() !== '', true, 'its step chosen for the run');

  // the fixture's diagram draws no flows: a flow focused as its selection would focus it
  const focusFlow = id => page.evaluate(id => window.bpmnModeler.get('playgroundPanel')._focus({ id, type: 'bpmn:SequenceFlow', businessObject: { name: id } }), id);
  await focusFlow('ToApprove');
  await page.waitForFunction(() => /ToApprove was taken \(step \d+\)/.test(document.querySelector('.pg-step-view').textContent));
  await focusFlow('ToAutoApprove');
  await page.waitForFunction(() => /was not taken/.test(document.querySelector('.pg-step-view').textContent));
  await select('AutoApproved');
  await page.waitForFunction(() => /has not run in this case/.test(document.querySelector('.pg-step-view').textContent));

  // its record: save points (none kept here, and it says why), outbox, inbox
  await page.click('.pg-record summary');
  assert.match(await page.locator('.pg-record').innerText(), /Save points \(0\)[\s\S]*Outbox[\s\S]*Inbox/);
  assert.deepEqual(errors, []);
  await context.close();
});
