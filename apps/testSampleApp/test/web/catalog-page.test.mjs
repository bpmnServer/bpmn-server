// @features: catalog
// /catalog: the models, read-only: the list and its search, the diagram, Download; no new model, no editing. As on a
// catalog site: sign-in off, READ_ONLY.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, exitIfAlone } from '../support/webApp.mjs';

let web;
test.before(async () => { web = await startWebApp({ env: { REQUIRE_AUTHENTICATION: 'false', ENFORCE_SECURITY: 'false', READ_ONLY: 'true' } }); });
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the catalog lists the models, read-only, each with its diagram and its download', async () => {
  const res = await fetch(web.base + '/catalog');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<h1>Catalog<\/h1>/);
  assert.match(html, /<option value="leave-request">leave-request<\/option>/);
  assert.match(html, /id="model-search"/);
  assert.match(html, /id="downloadLink"/);
  for (const editing of ['href="/model/new"', 'id="modelLink"', 'id="deleteLink"', 'id="renameLink"', 'href="/model/import"'])
    assert.ok(!html.includes(editing), `no ${editing}`);
  assert.match(html, /\/model\/getSVg\//, 'the diagram');
  const file = await fetch(web.base + '/model/download/' + encodeURIComponent('leave-request.bpmn'));
  assert.equal(file.status, 200);
  assert.match(await file.text(), /<(\w+:)?definitions/);
});

test("a model's documentation and its test scenarios, under the diagram, from its files", async () => {
  const html = await (await fetch(web.base + '/catalog')).text();
  assert.match(html, /id="catalog-doc"/);
  assert.match(html, /id="catalog-scenarios"/);
  assert.match(html, /id="catalog-run"/, 'Run the tests: each scenario then opens its case, to Simulate');
  fs.writeFileSync(path.join(web.bpmnServer.configuration.definitionsPath, 'leave-request.feature'), 'Feature: leave-request\n  Scenario: Three days\n');
  const tests = await fetch(web.base + '/model/download/' + encodeURIComponent('leave-request.feature'));
  assert.equal(tests.status, 200);
  assert.match(await tests.text(), /Scenario: Three days/);
});

test("its history: the saved versions, read-only", async () => {
  assert.match(await (await fetch(web.base + '/catalog')).text(), /id="catalog-versions"/);
  const history = await fetch(web.base + '/model/history/leave-request');
  assert.equal(history.status, 200);
  assert.ok(Array.isArray((await history.json()).versions));
});
