// @features: ai-links
// An open site (REQUIRE_AUTHENTICATION=false, a public trial): no one signs in, yet each visitor gets a link for their
// AI agent at /ai/key, as a visitor of their own (one per browser session). It designs: loads, checks and tests models
// and runs cases; it administers nothing. Revoking ends that visitor's links, not another's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, WebClient, exitIfAlone } from '../support/webApp.mjs';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d" targetNamespace="urn:test">
  <bpmn:process id="OpenSiteModel" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:endEvent id="End" />
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

let web;
test.before(async () => { web = await startWebApp({ env: { REQUIRE_AUTHENTICATION: 'false', ENFORCE_SECURITY: 'false', API_TRACE: '' } }); });
test.after(async () => { await web?.stop(); exitIfAlone(); });

/** A visitor's browser: its link (the key in it), as /ai/key gives it. */
async function visitor() {
  const browser = new WebClient(web.base);
  const res = await browser.get('/ai/key?format=json');
  assert.equal(res.status, 200, why(res));
  const key = /\/ai\/(bpt_[\w-]+)$/.exec(res.body.url)?.[1];
  assert.ok(key, res.body.url);
  return { browser, key, body: res.body };
}
const api = (key, method, url, body) => new WebClient(web.base).request(method, '/api/v3' + url, { json: body, headers: { authorization: `Bearer ${key}` } });

test('no sign-in: the menu has AI Agent, and /ai/key gives a design link to a visitor of their own', async () => {
  assert.match((await new WebClient(web.base).get('/dashboard')).text, /href="\/ai\/key">AI Agent</);
  const one = await visitor(), two = await visitor();
  assert.equal(one.body.level, 'design');
  assert.deepEqual(one.body.levels, ['work', 'design'], 'not administer');
  assert.match(one.body.userName, /^visitor-[0-9a-f]{8}$/);
  assert.notEqual(one.body.userName, two.body.userName, 'each browser its own visitor');
  assert.equal((await one.browser.get('/ai/key?format=json')).body.userName, one.body.userName, 'the same visitor while their session lasts');
});

test("the visitor's agent loads, checks and tests a model; it does not administer", async () => {
  const { key } = await visitor();
  const saved = await api(key, 'PUT', '/models/open-site-model', { source: XML });
  assert.equal(saved.status, 201, why(saved));
  const checked = await api(key, 'POST', '/models/open-site-model/verify', {});
  assert.equal(checked.status, 200, why(checked));
  const tested = await api(key, 'POST', '/models/open-site-model/test', {});
  assert.notEqual(tested.status, 403, why(tested));
  const settings = await api(key, 'GET', '/settings');
  assert.equal(settings.status, 403);
});

test("revoking ends this visitor's links, not another's", async () => {
  const mine = await visitor(), theirs = await visitor();
  const res = await mine.browser.post('/ai/revoke', {});
  assert.equal(res.status, 302, why(res));
  assert.equal((await api(mine.key, 'GET', '/me')).status, 401, 'revoked');
  assert.equal((await api(theirs.key, 'GET', '/me')).status, 200, "another visitor's link stays");
});
