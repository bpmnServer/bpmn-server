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

test('designers only; a tab of the Modeler, not in the menu', async () => {
  assert.equal((await staff.get('/dashboard/playground')).status, 403);
  assert.equal((await evaluate(staff, { expression: '1' })).status, 403);
  const page = await designer.get('/dashboard/playground');
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /id="pg-run"/);
  assert.doesNotMatch(page.text, /href="\/dashboard\/playground"/, 'not in the menu: in the Modeler');
  const editor = await designer.get('/model/edit/' + MODEL);
  assert.equal(editor.status, 200, why(editor));
  assert.match(editor.text, /id="js-tab-playground"/, "the Modeler's Playground tab");
  assert.match(editor.text, /id="js-playground"/);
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

test('on a case and its step: read as its page reads it; the case is not changed; its page has no Playground', async () => {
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

  // the Modeler's tab: the model's cases, a case's steps
  const cases = JSON.parse((await designer.get('/dashboard/playground/cases?model=' + MODEL)).text).cases;
  assert.ok(cases.some(c => c.id === run.id), 'its case listed');
  const one = JSON.parse((await designer.get('/dashboard/playground/case/' + run.id)).text);
  assert.equal(one.data.days, 2);
  assert.ok(one.items.some(i => i.id === step.id), 'its steps');
  assert.equal((await staff.get('/dashboard/playground/cases?model=' + MODEL)).status, 403);
  const missing = await evaluate(designer, { expression: '1', instanceId: 'no-such-case' });
  assert.ok(missing.status >= 400, 'no such case');
  // a case's page has no Playground (3.9, every application): it is a designer's, opened from Design
  assert.doesNotMatch((await designer.get(`/instanceDetails?id=${run.id}`)).text, /\/dashboard\/playground\?instance=/);
});

test("a case's record: its save points (each step's data), its outbox and its inbox; designers only", async () => {
  const run = await web.bpmnServer.engine.start(MODEL, { days: 3 }, 'Requested', 'designer', { flags: { savePoints: true } });
  const step = (await web.bpmnServer.dataStore.findInstance({ id: run.id }, 'full')).items.find(i => i.status === 'wait');
  await web.bpmnServer.engine.invoke({ id: run.id, 'items.id': step.id }, { days: 4 }, 'designer').catch(() => null);
  const res = await designer.get(`/dashboard/playground/case/${run.id}/record`);
  assert.equal(res.status, 200, why(res));
  const r = JSON.parse(res.text);
  assert.equal(r.savePointsOn, true);
  assert.ok(r.savePoints.length >= 1, 'save points kept: ' + res.text.slice(0, 300));
  assert.ok(r.savePoints.every(p => p.label && p.data && typeof p.data === 'object'), 'each with its step and its data');
  assert.ok(r.savePoints.some(p => p.data.days === 3), 'the data as it was then');
  assert.ok(Array.isArray(r.outbox.pending) && Array.isArray(r.outbox.sent));
  assert.ok(Array.isArray(r.inbox));
  assert.equal((await staff.get(`/dashboard/playground/case/${run.id}/record`)).status, 403);
  assert.ok((await designer.get('/dashboard/playground/case/no-such-case/record')).status >= 400);
});
