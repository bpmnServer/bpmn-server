// @features: catalog
// /catalog: the models, read-only: the list and its search, the diagram, Download; no new model, no editing. As on a
// catalog site: sign-in off, READ_ONLY.
import test from 'node:test';
import assert from 'node:assert/strict';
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
