// @features: api-v3
// GET /api/v3/instances/{id}/diagram: the model's picture of a case, for an application to mark what ran on it: the SVG with each
// element's data-element-id (the elementId of the case's items), the model's colours and never a run's, nothing executable in it,
// and only for whoever sees the case fully.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';
import { safeSvg } from '../../../../packages/bpmn-web/dist/routes/api/instances.js';

// the person who asked sees their case in full; a manager sees it as a line only
const POLICY = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="default" namespace="t">
  <decision id="default" name="Leave cases"><decisionTable id="t" hitPolicy="COLLECT">
    <input id="i1" label="initiator"><inputExpression id="e1" typeRef="string"><text>actors.initiator</text></inputExpression></input>
    <input id="i2" label="groups"><inputExpression id="e2" typeRef="string"><text>user.userGroups</text></inputExpression></input>
    <output id="o1" name="see" typeRef="string" /><output id="o2" name="data" typeRef="string" />
    <rule id="r1"><description>whoever asked: their case</description>
      <inputEntry id="a1"><text>user.userName</text></inputEntry><inputEntry id="a2"><text>-</text></inputEntry>
      <outputEntry id="a3"><text>"full"</text></outputEntry><outputEntry id="a4"><text>"all"</text></outputEntry></rule>
    <rule id="r2"><description>managers: a line only</description>
      <inputEntry id="b1"><text>-</text></inputEntry><inputEntry id="b2"><text>"manager"</text></inputEntry>
      <outputEntry id="b3"><text>"summary"</text></outputEntry><outputEntry id="b4"><text></text></outputEntry></rule>
  </decisionTable></decision>
</definitions>`;

let web, sam, id;
const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: token === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${token}` },
});
async function tokenFor(userName, groups) {
  const res = await v3('POST', '/tokens', 'service', { userName, groups });
  assert.equal(res.status, 201, why(res));
  return res.body.token;
}

test.before(async () => {
  web = await startWebApp({ isolated: true });
  fs.mkdirSync(path.join(web.definitionsPath, 'security'), { recursive: true });
  fs.writeFileSync(path.join(web.definitionsPath, 'security', 'default.dmn.xml'), POLICY);
  sam = await tokenFor('sam', ['staff']);
  const started = await v3('POST', '/processes/leave-request/start', sam, { data: {} });
  assert.equal(started.status, 201, why(started));
  id = started.body.instance.id;
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the picture of a case: its model as SVG, each element with the id its items and Rationale name', async () => {
  const res = await v3('GET', `/instances/${id}/diagram`, sam);
  assert.equal(res.status, 200, why(res));
  assert.equal(res.body.id, id);
  assert.equal(res.body.name, 'leave-request');
  assert.match(res.body.svg, /^\s*<(\?xml|svg)/, 'an SVG document');
  const items = (await v3('GET', `/instances/${id}`, sam)).body.items;
  assert.ok(items.length > 0);
  for (const item of items.filter(i => i.type !== 'bpmn:SequenceFlow'))
    assert.ok(res.body.svg.includes(`data-element-id="${item.elementId}"`), `${item.elementId} is on the picture`);
  assert.doesNotMatch(res.body.svg, /class="[^"]*\btest-/, 'the model\'s own colours, not a run\'s');
});

test('a case the person sees as a line or not at all has no picture: the same 404 as no such case', async () => {
  const mona = await tokenFor('manager', ['manager', 'staff']);
  assert.equal((await v3('GET', `/instances/${id}/diagram`, mona)).status, 404, 'seen as a line');
  const stranger = await tokenFor('zed', ['nobody']);
  assert.equal((await v3('GET', `/instances/${id}/diagram`, stranger)).status, 404, 'not seen');
  assert.equal((await v3('GET', '/instances/no-such-case/diagram', sam)).status, 404);
  assert.equal((await new WebClient(web.base).request('GET', `/api/v3/instances/${id}/diagram`)).status, 401, 'no credential');
});

test('nothing executable goes to an application\'s page: no script, no event handler, no javascript: address, no foreignObject', () => {
  const hostile = '<svg><script>alert(1)</script><g onclick="steal()" data-element-id="A" ONLOAD=\'x()\'><a href="javascript:evil()">x</a>' +
    '<foreignObject><div onmouseover="x()">html</div></foreignObject><rect data-element-id="B"/></g></svg>';
  const clean = safeSvg(hostile);
  assert.doesNotMatch(clean, /<script|onclick|onload|javascript:|foreignObject|onmouseover/i);
  assert.match(clean, /data-element-id="A"/, 'what marks an element stays');
  assert.match(clean, /data-element-id="B"/);
  assert.equal(safeSvg('<svg><g data-element-id="X"/></svg>'), '<svg><g data-element-id="X"/></svg>', 'a clean picture is as it was');
});
