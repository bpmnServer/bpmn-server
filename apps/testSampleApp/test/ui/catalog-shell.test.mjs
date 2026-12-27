// @features: catalog
// The shell's model catalog (/ui/#catalog) in Chromium: its list panel reads the folder's index (catalog-list.js), a
// part filters it, and the model chosen shows its scenarios by their logs: one with a log is played from it (nothing
// runs), one without is shown so and not played; its tests' text and its policy with its tests, read only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startWebApp, exitIfAlone } from '../support/webApp.mjs';
import { signedInPage } from '../support/signedIn.mjs';

const SHOTS = fileURLToPath(new URL('./screenshots/', import.meta.url));
fs.mkdirSync(SHOTS, { recursive: true });
const MODEL = 'CatalogShell';

let web, browser;
test.before(async () => {
  web = await startWebApp({ isolated: true });
  browser = await chromium.launch();
  const put = (file, content) => { fs.mkdirSync(path.dirname(path.join(web.definitionsPath, file)), { recursive: true }); fs.writeFileSync(path.join(web.definitionsPath, file), content); };
  put(`${MODEL}.bpmn`, `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="D" targetNamespace="t">
  <bpmn:process id="${MODEL}" name="A shell catalog model" owf:category="Zeta" owf:keywords="shell, catalog" isExecutable="true">
    <bpmn:documentation>Checked in the shell's catalog.</bpmn:documentation>
    <bpmn:startEvent id="S" /><bpmn:task id="T" name="Look" owf:policy="Shell check" /><bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="T" /><bpmn:sequenceFlow id="f2" sourceRef="T" targetRef="E" />
  </bpmn:process></bpmn:definitions>`);
  put(`${MODEL}.feature`, `Feature: ${MODEL}\n  Scenario: It ends\n    When @start process:${MODEL} as :i\n  Scenario: Not run yet\n    When @start process:${MODEL} as :i\n`);
  put('policies/Shell check.rules', 'Policy: Shell check\n');
  put('policies/Shell check.rules.feature', 'Feature: Shell check rules\n');
  // its tests ran where it is developed: one scenario's last run saved (test-cases/)
  const { saveTestCases } = await import('../../../../packages/bpmn-web/dist/testing/testCases.js');
  const started = await web.bpmnServer.engine.start(MODEL, {});
  await saveTestCases(web.definitionsPath, MODEL, [{ name: 'It ends', runs: [{ at: '2026-12-20T09:12:00.000Z', instanceId: started.id, ok: true }] }, { name: 'Not run yet', runs: [] }],
    id => web.bpmnServer.dataStore.findInstance({ id }, 'full'));
});
test.after(async () => {
  await browser?.close();
  await web?.stop();
  exitIfAlone();
});

test('the list reads the index; a scenario is played from its log, one without a log is not; the tests and the policy, read only', async () => {
  const { page, close } = await signedInPage(browser, web, 'designer', { viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const indexRead = page.waitForResponse(r => r.url().includes('/ui/data/catalog/index'));
  try {
    await page.goto(`${web.base}/ui/#catalog?category=Zeta`);
    assert.equal((await indexRead).status(), 200);
    const item = page.locator('.catalog-item', { hasText: 'A shell catalog model' });
    await item.waitFor();
    assert.match(await item.innerText(), /▶ 1 to simulate · 1 policy/, 'one scenario can be simulated; one policy');
    // the parts filter: "Can be simulated" keeps it
    await page.selectOption('select[data-filter="part"]', 'simulate');
    await page.locator('.catalog-item', { hasText: 'A shell catalog model' }).waitFor();
    await page.locator('.catalog-item', { hasText: 'A shell catalog model' }).click();
    // its scenarios, by their logs
    const played = page.locator('.model-view-run', { hasText: 'It ends' });
    const notRun = page.locator('.model-view-run', { hasText: 'Not run yet' });
    await played.waitFor();
    assert.match(await played.innerText(), /passed/);
    assert.match(await notRun.innerText(), /no log/);
    assert.equal(await notRun.isDisabled(), true, 'no log: not played');
    // read only: its tests' text, its policy with its tests
    await page.locator('pre[data-src="CatalogShell.feature"]', { hasText: 'Scenario: It ends' }).waitFor();
    await page.locator('pre[data-src="policies/Shell check.rules"]', { hasText: 'Policy: Shell check' }).waitFor();
    await page.locator('pre[data-src="policies/Shell check.rules.feature"]', { hasText: 'Feature: Shell check rules' }).waitFor();
    await page.screenshot({ path: SHOTS + 'catalog-shell-model.png' });
    // played from its log: its steps, nothing run
    const logRead = page.waitForResponse(r => r.url().includes(`/ui/data/catalog/log/${MODEL}/`));
    await played.click();
    assert.equal((await logRead).status(), 200);
    await page.locator('.catalog-run', { hasText: 'from its log' }).waitFor();
    const steps = await page.locator('.model-view-items .model-view-item').allInnerTexts();
    assert.ok(steps.some(s => /Look/.test(s)), steps.join(' | '));
    await page.screenshot({ path: SHOTS + 'catalog-shell-played.png' });
    assert.deepEqual(errors, []);
  }
  finally { await close(); }
});
