// @features: handoff
// An application hands a person to a case (docs/docs/handoffs.md): its page as OWF draws it, in the application's frame, for an
// end user: the diagram and Simulate (with its close-ups), the steps and the items, but no logs, no tokens, no actions on items,
// no model report, and its data (the case's, each item's, each step's) only as the case's security policy lets them read it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY } from '../support/webApp.mjs';

// the person who asked sees the case in full, but of its data only `days`; a manager sees it as a line
const POLICY = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="default" namespace="t">
  <decision id="default" name="Leave cases"><decisionTable id="t" hitPolicy="COLLECT">
    <input id="i1" label="initiator"><inputExpression id="e1" typeRef="string"><text>actors.initiator</text></inputExpression></input>
    <input id="i2" label="groups"><inputExpression id="e2" typeRef="string"><text>user.userGroups</text></inputExpression></input>
    <output id="o1" name="see" typeRef="string" /><output id="o2" name="data" typeRef="string" />
    <rule id="r1"><description>whoever asked: their case, of its data only days</description>
      <inputEntry id="a1"><text>user.userName</text></inputEntry><inputEntry id="a2"><text>-</text></inputEntry>
      <outputEntry id="a3"><text>"full"</text></outputEntry><outputEntry id="a4"><text>"days"</text></outputEntry></rule>
    <rule id="r2"><description>managers: a line only</description>
      <inputEntry id="b1"><text>-</text></inputEntry><inputEntry id="b2"><text>"manager"</text></inputEntry>
      <outputEntry id="b3"><text>"summary"</text></outputEntry><outputEntry id="b4"><text></text></outputEntry></rule>
  </decisionTable></decision>
</definitions>`;

let web;
const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: token === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${token}` },
});
async function tokenFor(userName, groups) {
  const res = await v3('POST', '/tokens', 'service', { userName, groups });
  assert.equal(res.status, 201, why(res));
  return res.body.token;
}
const handoff = (userName, groups, id, extra = {}) => v3('POST', '/handoffs', 'service', { userName, groups, page: { type: 'instance', id }, returnTo: 'http://app.example:3200/hr/cases', ...extra });
const onSite = url => url.replace(/^https?:\/\/[^/]+/, '');
/** The page a person's browser gets from the link: the link, then the address it goes to. */
async function open(browser, url) {
  const arrived = await browser.get(onSite(url));
  assert.equal(arrived.status, 302, why(arrived));
  return browser.get(arrived.location);
}

let sam, id;
test.before(async () => {
  web = await startWebApp();
  fs.mkdirSync(path.join(web.definitionsPath, 'security'), { recursive: true });
  fs.writeFileSync(path.join(web.definitionsPath, 'security', 'default.dmn.xml'), POLICY);
  sam = await tokenFor('sam', ['staff']);
  const started = await v3('POST', '/processes/leave-request/start', sam, { data: { secret: 'sam-only' } });
  assert.equal(started.status, 201, why(started));
  assert.equal((await v3('POST', `/tasks/${started.body.task.id}/complete`, sam, { data: { days: 10, reason: 'holiday' } })).status, 200);
  id = started.body.instance.id;
});
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

test('a handoff to a case: asked for with the service key, the link is for that case', async () => {
  const res = await handoff('sam', ['staff'], id);
  assert.equal(res.status, 201, why(res));
  assert.match(res.body.url, new RegExp(`^${web.base}/owf/instance/${id}\\?handoff=bph_`));
  assert.deepEqual(res.body.page, { type: 'instance', id });
  assert.equal((await handoff('sam', ['staff'], '../x')).status, 400, 'a name that is not an id');
});

test('the person sees their case as the instance page draws it, for an end user: diagram and Simulate, no logs, tokens, actions or report', async () => {
  const { body: { url } } = await handoff('sam', ['staff'], id);
  const page = await open(new WebClient(web.base), url);
  assert.equal(page.status, 200, why(page));
  // what they are given
  assert.match(page.text, /Process diagram/);
  assert.match(page.text, /id="startSimulation"/, 'Simulate');
  assert.match(page.text, /id="rationaleSteps"/, 'the steps it plays');
  assert.match(page.text, /data-report-source/, 'the model, for the close-ups');
  assert.match(page.text, /id="dataTable"/, 'its items');
  // what is for those who work on the models
  assert.doesNotMatch(page.text, /Workbench|Sign out/, 'no menu of this server');
  assert.doesNotMatch(page.text, /Back to instances|How this process goes/, 'no way into its own pages');
  assert.doesNotMatch(page.text, /id="showTokens"|Show tokens/, 'no tokens');
  assert.doesNotMatch(page.text, /Instance logs|id="logs"/, 'no logs');
  assert.doesNotMatch(page.text, /Model report/, 'no report');
  assert.doesNotMatch(page.text, /\/invokeItem|\/assign\?|\/retryItem|>Action<|retry-form/, 'no action on an item');
});

test('its data is what the case security policy lets them read, everywhere on the page', async () => {
  const { body: { url } } = await handoff('sam', ['staff'], id);
  const page = await open(new WebClient(web.base), url);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /days/, 'what the policy gives');
  assert.doesNotMatch(page.text, /sam-only/, 'what it does not: not in the data, the items, the steps or what Simulate plays');
  assert.doesNotMatch(page.text, /holiday/, 'nor the reason entered in the form');
});

test('it is made for a frame of the application: its origin only, when the link was given a returnTo', async () => {
  const framed = await open(new WebClient(web.base), (await handoff('sam', ['staff'], id)).body.url);
  assert.equal(framed.headers.get('x-frame-options'), null, 'not refused to a frame');
  assert.equal(framed.headers.get('content-security-policy'), "frame-ancestors 'self' http://app.example:3200", 'the application origin and no other');
  const bare = await open(new WebClient(web.base), (await v3('POST', '/handoffs', 'service', { userName: 'sam', groups: ['staff'], page: { type: 'instance', id } })).body.url);
  assert.equal(bare.status, 200);
  assert.ok(bare.headers.get('x-frame-options'), 'no returnTo: no frame, as every other page');
});

test('a case they may not see is refused, and one seen as a line is a line, with nothing to follow', async () => {
  const refused = await open(new WebClient(web.base), (await handoff('zed', ['nobody'], id)).body.url);
  assert.equal(refused.status, 403, why(refused));
  assert.doesNotMatch(refused.text, /sam-only|Process diagram/);
  // the manager: the policy gives them a line only
  const mona = await tokenFor('manager', ['manager', 'staff']);
  const approve = (await v3('GET', '/tasks', mona)).body.items.find(t => t.instanceId === id && t.elementId === 'Approve');
  assert.ok(approve, 'offered to the manager');
  assert.equal((await v3('POST', `/tasks/${approve.id}/complete`, mona, { data: { approved: true } })).status, 200);
  const line = await open(new WebClient(web.base), (await handoff('manager', ['manager', 'staff'], id)).body.url);
  assert.equal(line.status, 200, why(line));
  assert.match(line.text, /You see this case as a summary/);
  assert.doesNotMatch(line.text, /Back to My work|sam-only|holiday|Process diagram/);
});

test('the session is for that case: no other case, and no other page of the server', async () => {
  const other = await v3('POST', '/processes/leave-request/start', sam, { data: { secret: 'other-case' } });
  const browser = new WebClient(web.base);
  assert.equal((await open(browser, (await handoff('sam', ['staff'], id)).body.url)).status, 200);
  assert.equal((await browser.get(`/owf/instance/${other.body.instance.id}`)).status, 401, 'another case');
  for (const p of ['/instanceDetails?id=' + id, '/dashboard', '/api/v3/instances/' + id]) {
    const res = await browser.get(p);
    assert.ok([302, 401, 403].includes(res.status), `${p}: ${res.status}`);
    assert.ok(res.status !== 302 || /login/.test(res.location), `${p} asks for a sign-in`);
  }
});
