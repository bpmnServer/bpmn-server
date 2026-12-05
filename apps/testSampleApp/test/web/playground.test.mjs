// @features: playground
// Dashboard › Playground (3.9): designers try an expression or a script on data given, or on a case and one of its
// steps; nothing is changed. Others are refused; a case is read as its page reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

let web, designer, staff;
const MODEL = 'leave-request';

test.before(async () => {
  web = await startWebApp({ isolated: true });
  designer = await web.login('designer');
  staff = await web.login('staff');
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

const evaluate = (client, body) => client.request('POST', '/dashboard/playground', { json: body });

test('designers only; it is in the menu', async () => {
  assert.equal((await staff.get('/dashboard/playground')).status, 403);
  assert.equal((await evaluate(staff, { expression: '1' })).status, 403);
  const page = await designer.get('/dashboard/playground');
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /id="pg-run"/);
  assert.match(page.text, /href="\/dashboard\/playground"/, 'the menu links it');
});

test('on data given: JavaScript, FEEL, a script\'s changes; a bad request says why', async () => {
  const js = await evaluate(designer, { expression: "data.days > 5 ? 'HR' : 'manager'", data: '{"days": 8}' });
  assert.equal(js.status, 200, why(js));
  assert.equal(JSON.parse(js.text).value, 'HR');
  const feel = JSON.parse((await evaluate(designer, { expression: 'days > 5', language: 'feel', data: { days: 3 } })).text);
  assert.equal(feel.value, false);
  const script = JSON.parse((await evaluate(designer, { expression: 'data.days = 9', kind: 'script', data: { days: 8 } })).text);
  assert.deepEqual(script.changes, [{ name: 'days', before: 8, after: 9 }]);
  assert.equal((await evaluate(designer, { expression: '' })).status, 400);
  const notJson = await evaluate(designer, { expression: '1', data: '{days' });
  assert.equal(notJson.status, 400);
  assert.match(JSON.parse(notJson.text).error, /not JSON/);
});

test('on a case and its step: read as its page reads it; the case is not changed; its page links the Playground', async () => {
  const run = await web.bpmnServer.engine.start(MODEL, { days: 2 }, 'Requested', 'designer');
  const instance = await web.bpmnServer.dataStore.findInstance({ id: run.id }, 'full');
  const step = instance.items.find(i => i.status === 'wait');

  const page = await designer.get(`/dashboard/playground?instance=${run.id}&item=${step.id}`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, new RegExp(`value="${step.id}" selected`));

  const r = JSON.parse((await evaluate(designer, { expression: 'data.days = 99', kind: 'script', instanceId: run.id, itemId: step.id })).text);
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changes, [{ name: 'days', before: 2, after: 99 }]);
  assert.match(r.place, /^item /);
  assert.equal((await web.bpmnServer.dataStore.findInstance({ id: run.id }, 'full')).data.days, 2, 'not applied');

  const missing = await evaluate(designer, { expression: '1', instanceId: 'no-such-case' });
  assert.ok(missing.status >= 400, 'no such case');
  assert.match((await designer.get(`/instanceDetails?id=${run.id}`)).text, new RegExp(`/dashboard/playground\\?instance=${run.id}`));
});
