// @features: policies
// The policy editor (/model/rules-policy/<Name>, modeler/src/policy/editor.js): one view, the reader's (the marks hidden,
// each element one piece); Source shows the marks; what may come next from the grammar (Ctrl+Space, the + at the cursor,
// the + of a line); the policy checked as it is typed; the vocabulary as a tree, New term… for the application to implement.
//   npm run test:ui
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startWebApp, PASSWORD, FIXTURES } from '../support/webApp.mjs';

let web, browser, page, context;
const errors = [];
test.before(async () => {
    web = await startWebApp();
    // testSampleApp's policies and the models that attach them
    fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
    for (const f of fs.readdirSync(path.join(FIXTURES, 'policies')))
        fs.copyFileSync(path.join(FIXTURES, 'policies', f), path.join(web.definitionsPath, 'policies', f));
    for (const f of ['Policy Leave.bpmn', 'Field Visit.bpmn', 'Leave by Department.bpmn']) fs.copyFileSync(path.join(FIXTURES, f), path.join(web.definitionsPath, f));
    browser = await chromium.launch();
    context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(web.base + '/login');
    await page.fill('#userName', 'designer');
    await page.fill('#password', PASSWORD);
    await Promise.all([page.waitForURL(url => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
});
test.after(async () => {
    await browser?.close();
    await web?.stop();
    setImmediate(() => process.exit(0));
});

const content = () => page.locator('.cm-content');
const options = () => page.locator('.cm-tooltip-autocomplete li').allInnerTexts();
/** The editor's text, as stored (with its marks). */
const stored = () => page.evaluate(() => window.policyEditor.text());
const toEnd = async () => { await content().click(); await page.keyboard.press('Control+End'); };
/** Waits for the completion menu to hold an option matching `re` (a source string); says what it holds if not. */
const offered = source => page.waitForFunction(re => [...document.querySelectorAll('.cm-tooltip-autocomplete li')].some(li => new RegExp(re).test(li.textContent)), source, { timeout: 8000 })
    .catch(async () => { throw new Error(`/${source}/ not offered: ${JSON.stringify(await options())}; the text ends ${JSON.stringify((await stored()).slice(-70))}`); });

test('the reader\'s view: the marks hidden, each element styled; Source shows them', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('.cm-content .pv-construct');
    const shown = await content().innerText();
    assert.match(shown, /Then assign to role HR/);
    assert.doesNotMatch(shown, /<assign>|role "HR"|'long leave'/);
    assert.ok(await page.locator('.cm-content .pv-var', { hasText: 'actors.requestor' }).count(), 'a variable without its ${ }');
    assert.ok(await page.locator('.cm-content .pv-concept', { hasText: 'long leave' }).count());
    assert.match(await page.locator('.cm-content .pv-construct', { hasText: 'assign' }).first().getAttribute('title'), /<assign>: action/);
    await page.waitForFunction(() => /rules?, no errors/.test(document.getElementById('policy-checked').textContent));

    await page.check('#policy-source');
    assert.match(await content().innerText(), /Then <assign> to role "HR"/);
    await page.uncheck('#policy-source');
    assert.doesNotMatch(await content().innerText(), /<assign>/);
});

test('what may come next: only what the grammar allows there; a choice that leaves more to say asks again', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('.cm-content .pv-construct');
    await toEnd();
    await page.keyboard.type('\n\nRule: Reminder\n  When ');
    await page.keyboard.press('Control+Space');
    await page.waitForSelector('.cm-tooltip-autocomplete');
    let list = await options();
    assert.ok(list.some(o => /task created/.test(o)) && list.some(o => /last working day of the month/.test(o)), list.join(' | '));
    assert.ok(!list.some(o => /^assign(?!ment)/.test(o)), 'no action after When');
    // typed: filtered
    await page.keyboard.type('<task cr');
    await page.waitForFunction(() => document.querySelectorAll('.cm-tooltip-autocomplete li').length === 1, null, { timeout: 5000 }).catch(async () => { throw new Error('OPTIONS ' + JSON.stringify(await options()) + ' TEXT ' + JSON.stringify((await stored()).slice(-60))); });
    await page.keyboard.press('Enter');
    assert.match(await stored(), /When <task created>$/);

    // the + of a line: the next step after it
    const lines = await page.locator('.cm-policy-plus .cm-gutterElement').count();
    await page.locator('.cm-policy-plus .cm-gutterElement').nth(lines - 1).click();
    await page.waitForSelector('.cm-tooltip-autocomplete');
    list = await options();
    assert.ok(list.some(o => /Then …/.test(o)) && list.some(o => /if …/.test(o)), list.join(' | '));
    await page.locator('.cm-tooltip-autocomplete li', { hasText: 'Then …' }).click();
    // Then asks again: the actions
    await offered('remind');
    list = await options();
    assert.ok(!list.some(o => /^allow/.test(o)), 'allow answers a request only');
    await page.locator('.cm-tooltip-autocomplete li', { hasText: /^remind/ }).click();
    await offered('actors\\.requestor');
    await page.locator('.cm-tooltip-autocomplete li', { hasText: 'actors.requestor' }).click();
    assert.match(await stored(), /Rule: Reminder\n  When <task created>\n  Then <remind> \$\{actors\.requestor\}$/);
    await page.waitForFunction(() => /\d+ rules, no errors/.test(document.getElementById('policy-checked').textContent));
    assert.match(await content().innerText(), /Then remind actors\.requestor/);
});

test('checked as it is typed: a problem on its line; the vocabulary tree inserts; New term… asks the application for a service', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('.cm-content .pv-construct');
    await toEnd();
    await page.keyboard.type('\n\nRule: Typo\n  When <task created>\n  Then asign to role "HR"');
    await page.waitForFunction(() => /did you mean <assign>/.test(document.getElementById('policy-problems').textContent));
    assert.ok(await page.locator('.cm-lint-marker-error').count(), 'marked in the gutter');
    await page.keyboard.press('Shift+Home');
    await page.keyboard.type('Then ');
    // the tree: a leaf inserts at the cursor
    await page.locator('#policy-vocabulary summary', { hasText: /^Work$/ }).click();
    await page.locator('#policy-vocabulary button', { hasText: /^assign$/ }).click();
    assert.match(await stored(), /Then <assign>/);

    // a term of our own: policies/vocabulary.json, shown requested in the tree, until the application implements it
    await page.click('#policy-new-term');
    await page.selectOption('#term-kind', 'property');
    await page.fill('#term-name', 'clearances');
    await page.fill('#term-takes', 'Clearance');
    await page.fill('#term-help', 'the security clearances a resource holds');
    await page.click('#term-save');
    await page.waitForFunction(() => /appServices\.clearances/.test(document.getElementById('policy-status').textContent));
    const designed = JSON.parse(fs.readFileSync(path.join(web.definitionsPath, 'policies', 'vocabulary.json'), 'utf8'));
    assert.ok(JSON.stringify(designed).includes('clearances'));
    await page.waitForSelector('#policy-vocabulary button:has-text("clearances") .badge', { state: 'attached' });
    assert.deepEqual(errors, []);
    fs.rmSync(path.join(web.definitionsPath, 'policies', 'vocabulary.json'));
});

test('its tests: Run one scenario, or Run all; each row keeps its last result', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('#policy-scenarios button[data-run]');
    const rows = page.locator('#policy-scenarios tbody tr:not(.sc-shared)');
    assert.ok(await rows.count() >= 8);
    assert.equal(await page.locator('#policy-scenarios tbody tr.sc-shared').count(), 2, 'the feature and its Background: a row each');
    const one = 'A long leave goes to HR, high priority';
    await page.click(`#policy-scenarios button[data-run="${one}"]`);
    await page.waitForFunction(name => document.getElementById('policy-status').textContent.includes(`“${name}”: 1 of 1 passes`), one);
    assert.equal(await page.locator('#policy-scenarios tr.success').count(), 1, 'that one only');
    // beside it, what it saw: the rule that did each thing, and why
    assert.match(await page.locator('#policy-scenarios tr.success').innerText(), /Who approves: if 'long leave'\s*assigned to HR/);
    assert.match(await page.locator('#policy-scenarios tr.success .sc-text').inputValue(), /Scenario: A long leave goes to HR/);
    // its checks: each Then step held
    const seen = await page.locator('#policy-scenarios tr.success').innerText();
    assert.match(seen, /Checks: (\d+) of \1 hold/);
    assert.match(seen, /✔ \w{3} \d+ \w{3} \d\d:\d\d\s*Then it is assigned to "HR"/);
    await page.click('#policy-test');
    await page.waitForFunction(() => /^\d+ of \d+ pass$/.test(document.getElementById('policy-status').textContent));
    assert.equal(await page.locator('#policy-scenarios tr.success').count(), await rows.count(), 'all of them, each passing');
    assert.deepEqual(errors, []);
});

test('a scenario edited in its row is the file saved and run; As one file edits it whole', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('#policy-scenarios button[data-run]');
    await page.click('#policy-add-scenario');
    const added = page.locator('#policy-scenarios textarea.sc-text').last();
    assert.match(await added.inputValue(), /Scenario: Scenario \d+/);
    await added.fill('  Scenario: Typed in its row\n    Given a task with "actors.requestor" = "Ann" and "days" = 3\n    When the task is created\n    Then it is assigned to "Bob"');
    await added.dispatchEvent('change');
    await page.click('#policy-scenarios button[data-run="Typed in its row"]');
    await page.waitForFunction(() => document.getElementById('policy-status').textContent.includes('“Typed in its row”: 1 of 1 passes'));
    await page.check('#policy-whole');
    assert.match(await page.locator('#policy-feature').inputValue(), /Feature: Approval policy[\s\S]*Background:[\s\S]*Scenario: Typed in its row/);
    assert.deepEqual(errors, []);
});

test('Then ?: run it, the checks that hold are proposed; Keep these puts them in its place and runs it again', async () => {
    await page.goto(`${web.base}/model/rules-policy/Approval`);
    await page.waitForSelector('#policy-scenarios button[data-run]');
    await page.click('#policy-add-scenario');
    const added = page.locator('#policy-scenarios textarea.sc-text').last();
    assert.match(await added.inputValue(), /Then \?$/m, 'a new scenario asks for its checks');
    await added.fill(['  Scenario: First time', '    Given a task with "actors.requestor" = "Ann" and "days" = 12', '    When the task is created', '    Then ?'].join(String.fromCharCode(10)));
    await added.dispatchEvent('change');
    await page.click('#policy-scenarios button[data-run="First time"]');
    await page.waitForSelector('#policy-scenarios .sc-proposal button[data-keep]');
    assert.match(await page.locator('#policy-scenarios .sc-proposal pre').innerText(), /Then it is offered to "HR"/);
    await page.click('#policy-scenarios .sc-proposal button[data-keep]');
    await page.waitForFunction(() => document.getElementById('policy-status').textContent.includes('“First time”: 1 of 1 passes'));
    const row = page.locator('#policy-scenarios tr', { has: page.locator('button[data-run="First time"]') });
    assert.match(await row.locator('.sc-text').inputValue(), / {4}Then it is offered to "HR"\n {4}And it is due Wednesday 7 January 09:00\n {4}And it is high\n/);
    assert.match(await row.innerText(), /Checks: (\d+) of \1 hold/);
    assert.deepEqual(errors, []);
});
