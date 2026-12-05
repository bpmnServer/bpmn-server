// @features: workload
// GET /api/v3/workload (docs/design/workload.md): a person's or a team's open tasks, claimed and offered, by due band, the
// oldest, the trend; no effort. Who may ask: themselves, a group they are in, administrators, or as the application says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, exitIfAlone, WebClient, API_KEY } from '../support/webApp.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">
  <bpmn:process id="Workload" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" />
    <bpmn:userTask id="Late" name="Late" camunda:candidateGroups="staff" camunda:dueDate="2020-01-01T00:00:00Z" />
    <bpmn:userTask id="Soon" name="Soon" camunda:assignee="staff" camunda:dueDate="$(new Date(Date.now() + 2 * 86400000).toISOString())" />
    <bpmn:userTask id="Undated" name="Undated" camunda:candidateUsers="staff" />
    <bpmn:userTask id="Managers" name="Managers" camunda:candidateGroups="manager" />
    ${flow('f0', 'S', 'G')}${flow('f1', 'G', 'Late')}${flow('f2', 'G', 'Soon')}${flow('f3', 'G', 'Undated')}${flow('f4', 'G', 'Managers')}
  </bpmn:process></bpmn:definitions>`;

let web, staff, manager;
test.before(async () => {
  web = await startWebApp({ isolated: true });
  fs.writeFileSync(path.join(web.definitionsPath, 'Workload.bpmn'), MODEL);
  await web.bpmnServer.engine.install({ rebuild: true });
  await web.bpmnServer.engine.start('Workload', {}, null, 'admin');
  // API v3 as a person: a token for them (the service key issues it), as an application would
  const tokenFor = async (userName, groups) => {
    const r = await new WebClient(web.base).request('POST', '/api/v3/tokens', { json: { userName, groups }, headers: { 'x-api-key': API_KEY } });
    assert.equal(r.status, 201, why(r));
    return JSON.parse(r.text).token;
  };
  [staff, manager] = await Promise.all([tokenFor('staff', ['staff']), tokenFor('manager', ['manager', 'staff'])]);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

const ask = async (token, query) => { const r = await new WebClient(web.base).request('GET', '/api/v3/workload?' + query, { headers: { authorization: `Bearer ${token}` } }); return { status: r.status, body: JSON.parse(r.text || '{}'), r }; };

test("a person's: claimed and offered, by due band, the oldest, the trend", async () => {
  const { status, body, r } = await ask(staff, 'user=staff');
  assert.equal(status, 200, why(r));
  assert.equal(body.open, 3, JSON.stringify(body));
  assert.equal(body.claimed, 1, 'Soon is theirs');
  assert.equal(body.offered, 2, 'Late (to their group) and Undated (to them)');
  assert.deepEqual(body.bands, { overdue: 1, thisWeek: 1, later: 0, noDate: 1 });
  assert.deepEqual(body.oldest.map(t => t.name).sort(), ['Late', 'Soon', 'Undated']);
  assert.ok(body.oldest.every(t => t.waitingDays === 0 && ['claimed', 'offered'].includes(t.held)));
  assert.equal(body.trend.length, 8, 'eight weeks');
  assert.equal(body.trend.at(-1).started, 3, 'this week');
});

test("a team's: what is offered to it, claimed or not, by member", async () => {
  const { status, body } = await ask(manager, 'group=staff');
  assert.equal(status, 200, 'a member of it');
  assert.equal(body.open, 1, JSON.stringify(body));
  assert.equal(body.unclaimed, 1);
  assert.deepEqual(body.members.sort(), ['manager', 'staff']);
  assert.ok(body.byMember.every(m => m.claimed === 0));
});

test('who may ask: themselves, a group they are in; or as the application says', async () => {
  assert.equal((await ask(staff, 'user=manager')).status, 403, "another person's");
  assert.equal((await ask(staff, 'group=manager')).status, 403, 'a group they are not in');
  assert.equal((await ask(staff, '')).status, 400, 'one of user= or group=');
  assert.equal((await ask(staff, 'user=staff&group=staff')).status, 400);
  const delegate = web.bpmnServer.appDelegate;      // an embedded engine's delegate (a host's user manager is asked first)
  delegate.mayViewWorkload = asker => asker.userName === 'staff' ? true : undefined;
  try {
    const { status, body } = await ask(staff, 'user=manager');
    assert.equal(status, 200, 'the application lets them');
    assert.equal(body.open, 2, 'Managers (their group manager) and Late (their group staff)');
  }
  finally { delete delegate.mayViewWorkload; }
});
