// @features: api-v3, conditional-event
// API v3's instances (routes/api/instances.ts): a user sees the instances the engine's rules let them see, one with its items,
// and why it went the way it did (the Rationale by step); paged by an opaque cursor. Deleting is an administrator's,
// messages, signals and changing a case's data the system's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BPMNAPI, SecureUser } from 'bpmn-server';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';

let web, sam, olga, requestId;
const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: token === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${token}` },
});
async function tokenFor(userName, groups) {
  const res = await v3('POST', '/tokens', 'service', { userName, groups });
  assert.equal(res.status, 201, why(res));
  return res.body.token;
}
/** The service account in the SYSTEM group, for this call. */
async function asSystem(fn) {
  const groups = process.env.API_SERVICE_USER_GROUPS;
  process.env.API_SERVICE_USER_GROUPS = 'SYSTEM';
  try { return await fn(); } finally { process.env.API_SERVICE_USER_GROUPS = groups; }
}

test.before(async () => {
  web = await startWebApp();
  sam = await tokenFor('sam', ['staff']);
  olga = await tokenFor('olga', ['finance']);
  const started = await v3('POST', '/processes/leave-request/start', sam, {});
  requestId = started.body.instance.id;
  await v3('POST', `/tasks/${started.body.task.id}/complete`, sam, { data: { days: 6, reason: 'holiday' } });
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('one instance: its data and items; its Rationale, step by step', async () => {
  const one = await v3('GET', `/instances/${requestId}`, sam);
  assert.equal(one.status, 200, why(one));
  assert.equal(one.body.name, 'leave-request');
  assert.equal(one.body.data.days, 6);
  const byElement = Object.fromEntries(one.body.items.map(i => [i.elementId, i.status]));
  assert.equal(byElement.Submit, 'end');
  assert.equal(byElement.Approve, 'wait');

  const why_ = await v3('GET', `/instances/${requestId}/rationale`, sam);
  assert.equal(why_.status, 200, why(why_));
  assert.ok(Array.isArray(why_.body.steps) && why_.body.steps.length > 0, 'steps');
});

test("a user sees the instances the engine's rules let them see, no more; an unknown one is a 404", async () => {
  // the rules are BPMNAPI's (SecureUser.qualifyInstances): v3 lists what they give, for each user
  const api = new BPMNAPI(web.bpmnServer);
  for (const [token, userName, groups] of [[sam, 'sam', ['staff']], [olga, 'olga', ['finance']]]) {
    const listed = await v3('GET', '/instances?limit=200', token);
    assert.equal(listed.status, 200, why(listed));
    const allowed = (await api.data.findInstances({}, new SecureUser({ userName, userGroups: groups }, { enforceSecurity: true }), 'summary'))
      .filter(i => !String(i.id).startsWith('test-')).map(i => i.id).sort();
    assert.deepEqual(listed.body.items.map(i => i.id).sort(), allowed, userName);
  }
  assert.ok((await v3('GET', '/instances?limit=200', sam)).body.items.some(i => i.id === requestId), 'sam sees his request');
  const unknown = await v3('GET', '/instances/no-such-id', sam);
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'INSTANCE_NOT_FOUND');
  assert.equal((await v3('GET', '/instances/test-anything', sam)).status, 404, "never a test run's");
});

test('instances come a page at a time, newest first; next is absent on the last page', async () => {
  for (let i = 0; i < 3; i++) await v3('POST', '/processes/leave-request/start', sam, {});
  const seen = [];
  let cursor, last, pages = 0;
  do {
    last = await v3('GET', `/instances?name=leave-request&limit=2${cursor ? `&cursor=${cursor}` : ''}`, sam);
    assert.equal(last.status, 200, why(last));
    seen.push(...last.body.items.map(i => i.id));
    cursor = last.body.next;
    pages++;
  } while (cursor && pages < 100);
  assert.ok(seen.length >= 4 && pages >= 2);
  assert.equal(new Set(seen).size, seen.length, 'no instance twice');
  assert.ok(!('next' in last.body));
  assert.equal((await v3('GET', '/instances?limit=0', sam)).body.error.code, 'BAD_LIMIT');
});

test('deleting is an administrator\'s; messages and signals the system\'s', async () => {
  assert.equal((await v3('DELETE', `/instances/${requestId}`, sam)).body.error.code, 'ADMIN_REQUIRED');
  assert.equal((await v3('POST', '/messages/anything', sam, {})).body.error.code, 'SYSTEM_REQUIRED');
  assert.equal((await v3('POST', '/signals/anything', 'service', {})).body.error.code, 'SYSTEM_REQUIRED', 'the service account is not SYSTEM here');

  await asSystem(async () => {
    const message = await v3('POST', '/messages/nothing-waits-for-this', 'service', { data: {} });
    assert.equal(message.status, 200, why(message));
    assert.deepEqual(message.body, { instance: null });
    const deleted = await v3('DELETE', `/instances/${requestId}`, 'service');
    assert.deepEqual(deleted.body, { deleted: requestId });
    const after = await v3('GET', `/instances/${requestId}`, 'service');
    assert.equal(after.status, 404, JSON.stringify(after.body).slice(0, 600));
  });
});

test('a restart needs the item', async () => {
  const started = await v3('POST', '/processes/leave-request/start', sam, {});
  const res = await v3('POST', `/instances/${started.body.instance.id}/restart`, sam, {});
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'BAD_ITEM');
});

test("changing a case's data is the system's or an administrator's: the data changes, no step is invoked", async () => {
  const started = await v3('POST', '/processes/leave-request/start', sam, {});
  const id = started.body.instance.id;
  const refused = await v3('POST', `/instances/${id}/data`, sam, { data: { note: 'mine' } });
  assert.equal(refused.status, 403, why(refused));
  assert.equal(refused.body.error.code, 'ADMIN_REQUIRED');

  await asSystem(async () => {
    assert.equal((await v3('POST', `/instances/${id}/data`, 'service', {})).body.error.code, 'BAD_DATA');
    assert.equal((await v3('POST', `/instances/no-such-id/data`, 'service', { data: { a: 1 } })).status, 404);
    const changed = await v3('POST', `/instances/${id}/data`, 'service', { data: { note: 'checked' } });
    assert.equal(changed.status, 200, why(changed));
    assert.equal(changed.body.instance.id, id);
  });
  const after = await v3('GET', `/instances/${id}`, sam);
  assert.equal(after.body.data.note, 'checked');
  assert.equal(Object.fromEntries(after.body.items.map(i => [i.elementId, i.status])).Submit, 'wait', 'no step was invoked');
});

test("evaluating conditions is the system's or an administrator's; none holds, none starts", async () => {
  const refused = await v3('POST', '/conditions/evaluate', sam, { data: { stock: 1 } });
  assert.equal(refused.status, 403, why(refused));
  assert.equal(refused.body.error.code, 'ADMIN_REQUIRED');
  await asSystem(async () => {
    assert.equal((await v3('POST', '/conditions/evaluate', 'service', { data: [] })).body.error.code, 'BAD_DATA');
    assert.equal((await v3('POST', '/conditions/evaluate', 'service', { data: {}, models: 'one' })).body.error.code, 'BAD_MODELS');
    const none = await v3('POST', '/conditions/evaluate', 'service', { data: { nothingStartsOnThis: true }, models: ['no-such-model'] });
    assert.equal(none.status, 200, why(none));
    assert.deepEqual(none.body, { instances: [] });
  });
});

test("stuck joins: the running instances held at a join nothing can reach any more; the system's or an administrator's", async () => {
  // Pick goes straight to Join by default, or through Review first: straight, Join's other flow never gets a token
  const NAME = 'v3-stuck-joins';
  const source = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:process id="${NAME}" isExecutable="true">
  <bpmn:startEvent id="Start"/><bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Pick"/>
  <bpmn:exclusiveGateway id="Pick" default="direct"/>
  <bpmn:sequenceFlow id="direct" sourceRef="Pick" targetRef="Join"/>
  <bpmn:sequenceFlow id="viaReview" sourceRef="Pick" targetRef="Review"><bpmn:conditionExpression>data.review == true</bpmn:conditionExpression></bpmn:sequenceFlow>
  <bpmn:userTask id="Review"/><bpmn:sequenceFlow id="f2" sourceRef="Review" targetRef="Join"/>
  <bpmn:parallelGateway id="Join" name="Both"/><bpmn:sequenceFlow id="f3" sourceRef="Join" targetRef="End"/><bpmn:endEvent id="End"/>
</bpmn:process></bpmn:definitions>`;
  const { Tokens } = await import('../../../../packages/bpmn-web/dist/routes/api/tokens.js');
  const admin = (await new Tokens(web.bpmnServer).issue({ userName: 'stuck-admin', groups: ['ADMIN'] }, 'stuck-admin', { own: true })).token;
  const saved = await v3('PUT', `/models/${NAME}`, admin, { source, force: true });
  assert.ok(saved.status < 300, why(saved));
  const ids = [];
  try {
    const stuck = (await web.bpmnServer.engine.start(NAME, {})).id;
    const atReview = (await web.bpmnServer.engine.start(NAME, { review: true })).id;
    ids.push(stuck, atReview);

    const found = await v3('GET', `/instances/stuck-joins?name=${NAME}`, admin);
    assert.equal(found.status, 200, why(found));
    assert.deepEqual(found.body.items.map(s => s.instanceId), [stuck], 'one waiting at a step is not stuck');
    assert.equal(found.body.items[0].name, NAME);
    assert.deepEqual(found.body.items[0].joins.map(j => [j.elementId, j.name]), [['Join', 'Both']]);
    assert.ok(!Number.isNaN(Date.parse(found.body.items[0].joins[0].since)), 'since when');
    assert.ok(!(await v3('GET', '/instances/stuck-joins?name=leave-request', admin)).body.items.length, 'by model');

    await asSystem(async () => {
      const bySystem = await v3('GET', `/instances/stuck-joins?name=${NAME}`, 'service');
      assert.equal(bySystem.status, 200, why(bySystem));
      assert.deepEqual(bySystem.body.items.map(s => s.instanceId), [stuck]);
    });
    const refused = await v3('GET', `/instances/stuck-joins?name=${NAME}`, sam);
    assert.equal(refused.status, 403, why(refused));
    assert.equal(refused.body.error.code, 'ADMIN_REQUIRED');
    assert.equal((await v3('GET', '/instances/stuck-joins?name=..%2Fescape', admin)).body.error.code, 'BAD_NAME');
  }
  finally {
    for (const id of ids) await v3('DELETE', `/instances/${id}`, admin);
    await v3('DELETE', `/models/${NAME}`, admin);
  }
});
