// @features: api-v3, model-import
// The API's models and their tests (routes/api/models.ts; /api2 has the same operations): read by anyone the door lets
// in; saved (checked first, laid out without a diagram), tested, renamed and deleted by a designer's token or the
// service key; a staff token is refused, with v3's errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';

const MODEL = 'v3-approval';
const XML = (end = '<bpmn:endEvent id="Done" />') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="d" targetNamespace="urn:test">
  <bpmn:process id="V3Approval" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:userTask id="Approve" name="Approve" camunda:candidateGroups="manager">
      <bpmn:documentation>A manager decides</bpmn:documentation>
      <bpmn:extensionElements><camunda:formData><camunda:formField id="approved" label="Approved" type="boolean" /></camunda:formData></bpmn:extensionElements>
    </bpmn:userTask>
    ${end}
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Approve" />
    <bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="Done" />
  </bpmn:process>
</bpmn:definitions>`;
const FEATURE = `Feature: ${MODEL}
  Scenario: approved
    When user:mia @login with role of "manager"
      And @start process:${MODEL} as :a
      And @invoke element:Approve in :a
        | approved | true |
    Then @check :a status is "end"
`;

let web, designer, staff;
const v3 = (method, url, credential, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: credential === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${credential}` },
});
const tokenFor = async (userName, groups) => (await v3('POST', '/tokens', 'service', { userName, groups })).body.token;

test.before(async () => {
  web = await startWebApp({ env: { APP_ENV: 'development', API_TRACE: '' } });
  // a designer's token is the person's own (the page's, or their AI link): issued here as the pages issue it
  const { Tokens } = await import('../../../../packages/bpmn-web/dist/routes/api/tokens.js');
  designer = (await new Tokens(web.bpmnServer).issue({ userName: 'dee', groups: ['DESIGNER'] }, 'dee', { own: true })).token;
  staff = await tokenFor('sam', ['staff']);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('a designer saves a model: checked, laid out, read back; one with errors is refused with its check', async () => {
  const bad = await v3('PUT', `/models/${MODEL}`, designer, { source: XML('<bpmn:endEvent id="Done"><bpmn:timerEventDefinition><bpmn:timeDuration>soon</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:endEvent>') });
  assert.equal(bad.status, 422, why(bad));
  assert.equal(bad.body.error.code, 'MODEL_INVALID');
  assert.ok(bad.body.error.details.errors.length > 0);

  const saved = await v3('PUT', `/models/${MODEL}`, designer, { source: XML() });
  assert.equal(saved.status, 201, why(saved));
  assert.deepEqual([saved.body.created, saved.body.laidOut, saved.body.valid], [true, true, true]);
  assert.match(saved.body.url, new RegExp(`/model/edit/${MODEL}$`));
  assert.equal((await v3('PUT', `/models/${MODEL}`, designer, { source: XML() })).status, 200, 'changed: 200');

  const read = await v3('GET', `/models/${MODEL}`, staff);
  assert.equal(read.status, 200, why(read));
  assert.match(read.body.source, /BPMNDiagram/);
  assert.ok((await v3('GET', '/models', staff)).body.items.some(m => m.name === MODEL));
  assert.equal((await v3('POST', `/models/${MODEL}/verify`, staff, {})).body.valid, true);
});

test('an element: its type, documentation, assignment and form', async () => {
  const el = await v3('GET', `/models/${MODEL}/elements/Approve`, staff);
  assert.equal(el.status, 200, why(el));
  assert.equal(el.body.type, 'bpmn:UserTask');
  assert.equal(el.body.documentation, 'A manager decides');
  assert.deepEqual(el.body.assignment.candidateGroups, ['manager']);
  assert.deepEqual(el.body.form.fields.map(f => f.id), ['approved']);
  assert.equal((await v3('GET', `/models/${MODEL}/elements/Nothing`, staff)).body.error.code, 'ELEMENT_NOT_FOUND');
});

test('its tests: written, run, each scenario\'s result', async () => {
  const written = await v3('PUT', `/models/${MODEL}/feature`, designer, { text: FEATURE });
  assert.equal(written.status, 200, why(written));
  assert.match((await v3('GET', `/models/${MODEL}/feature`, staff)).body.text, /Scenario: approved/);
  const run = await v3('POST', `/models/${MODEL}/test`, designer, {});
  assert.equal(run.status, 200, why(run));
  assert.deepEqual([run.body.passed, run.body.failed], [1, 0], JSON.stringify(run.body));
});

test('staff may read, not change: 403 DESIGN_REFUSED; the service key may', async () => {
  for (const [method, url, body] of [['PUT', `/models/${MODEL}`, { source: XML() }], ['PUT', `/models/${MODEL}/feature`, { text: FEATURE }],
    ['POST', `/models/${MODEL}/test`, {}], ['DELETE', `/models/${MODEL}`], ['POST', `/models/${MODEL}/rename`, { newName: 'x' }]]) {
    const res = await v3(method, url, staff, body);
    assert.equal(res.status, 403, `${method} ${url}`);
    assert.equal(res.body.error.code, 'DESIGN_REFUSED');
  }
  assert.equal((await v3('PUT', `/models/${MODEL}`, 'service', { source: XML() })).status, 200);
});

test('renamed, then deleted', async () => {
  const renamed = await v3('POST', `/models/${MODEL}/rename`, designer, { newName: `${MODEL}-2` });
  assert.equal(renamed.status, 200, why(renamed));
  assert.equal((await v3('GET', `/models/${MODEL}`, staff)).body.error.code, 'MODEL_NOT_FOUND');
  assert.deepEqual((await v3('DELETE', `/models/${MODEL}-2`, designer)).body, { deleted: `${MODEL}-2` });
  assert.equal((await v3('GET', `/models/${MODEL}-2`, staff)).status, 404);
  assert.equal((await v3('PUT', '/models/..%2Fescape', designer, { source: XML() })).status, 400, 'a name that is not a file name');
});

test('a model tested before it is saved: its XML with the tests, for that run alone; nothing saved @spec:draft-start-events @never:draft-start-events', async () => {
  const DRAFT = 'v3-draft';
  const draft = XML().replace('V3Approval', 'V3Draft');
  const feature = FEATURE.replaceAll(MODEL, DRAFT);
  assert.equal((await v3('POST', `/models/${DRAFT}/test`, designer, { source: feature })).body.scenarios[0].status, 'failed', 'not saved, no model');
  const run = await v3('POST', `/models/${DRAFT}/test`, designer, { source: feature, model: draft });
  assert.equal(run.status, 200, why(run));
  assert.deepEqual([run.body.passed, run.body.failed], [1, 0], JSON.stringify(run.body));
  assert.equal((await v3('GET', `/models/${DRAFT}`, designer)).status, 404, 'still not saved');

  // a saved model of the same name stays as it is, for everyone else: the run had its own copy
  assert.equal((await v3('PUT', `/models/${MODEL}`, designer, { source: XML() })).status < 300, true);
  // the draft has no Approve, so its run fails; the saved model's passes, and is unchanged
  const other = XML().replaceAll('Approve', 'Review');
  assert.equal((await v3('POST', `/models/${MODEL}/test`, designer, { source: FEATURE, model: other })).body.failed, 1, 'the run read the draft');
  assert.equal((await v3('POST', `/models/${MODEL}/test`, designer, { source: FEATURE })).body.passed, 1, 'the saved model, as it was');
  assert.doesNotMatch((await v3('GET', `/models/${MODEL}`, designer)).body.source, /Review/);

  assert.equal((await v3('POST', `/models/${DRAFT}/test`, designer, { source: feature, model: 42 })).body.error.code, 'BAD_MODEL');
  assert.equal((await v3('POST', `/models/${DRAFT}/test`, designer, { source: feature, models: { '../x': draft } })).body.error.code, 'BAD_MODEL');
});

const LANES = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d" targetNamespace="urn:test">
  <bpmn:process id="Lanes" name="In lanes" isExecutable="true">
    <bpmn:laneSet id="ls">
      <bpmn:lane id="clerkLane" name="Clerk"><bpmn:flowNodeRef>s</bpmn:flowNodeRef><bpmn:flowNodeRef>enter</bpmn:flowNodeRef><bpmn:flowNodeRef>fix</bpmn:flowNodeRef><bpmn:flowNodeRef>e</bpmn:flowNodeRef></bpmn:lane>
      <bpmn:lane id="managerLane" name="Manager"><bpmn:flowNodeRef>approve</bpmn:flowNodeRef><bpmn:flowNodeRef>ok</bpmn:flowNodeRef></bpmn:lane>
    </bpmn:laneSet>
    <bpmn:startEvent id="s" />
    <bpmn:userTask id="enter" name="Enter" />
    <bpmn:userTask id="approve" name="Approve" />
    <bpmn:exclusiveGateway id="ok" name="OK?" default="no" />
    <bpmn:userTask id="fix" name="Fix" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="enter" />
    <bpmn:sequenceFlow id="f2" sourceRef="enter" targetRef="approve" />
    <bpmn:sequenceFlow id="f3" sourceRef="approve" targetRef="ok" />
    <bpmn:sequenceFlow id="yes" name="Yes" sourceRef="ok" targetRef="e"><bpmn:conditionExpression>data.ok == true</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="no" name="No" sourceRef="ok" targetRef="fix" />
    <bpmn:sequenceFlow id="back" sourceRef="fix" targetRef="enter" />
  </bpmn:process>
</bpmn:definitions>`;

test("saved without a diagram, a process in lanes is drawn in them: its pool, each lane, each element in its own lane", async () => {
  const saved = await v3('PUT', '/models/v3-lanes', designer, { source: LANES });
  assert.ok(saved.status < 300, why(saved));
  assert.equal(saved.body.laidOut, true);
  const source = (await v3('GET', '/models/v3-lanes', designer)).body.source;
  assert.match(source, /<bpmn:collaboration id="Collaboration_Lanes"><bpmn:participant id="Participant_Lanes" name="In lanes" processRef="Lanes" \/>/);
  const box = id => { const m = new RegExp(`bpmnElement="${id}"[^>]*>\\s*<dc:Bounds x="(\\d+)" y="(\\d+)" width="(\\d+)" height="(\\d+)"`).exec(source); assert.ok(m, id); return m.slice(1).map(Number); };
  const inside = (id, lane) => { const [, y, , h] = box(id), [, ly, , lh] = box(lane); return y >= ly && y + h <= ly + lh; };
  for (const id of ['s', 'enter', 'fix', 'e']) assert.ok(inside(id, 'clerkLane'), `${id} in Clerk`);
  for (const id of ['approve', 'ok']) assert.ok(inside(id, 'managerLane'), `${id} in Manager`);
  assert.match(source, /bpmnElement="Participant_Lanes" isHorizontal="true"/);
  assert.equal((await v3('POST', '/models/v3-lanes/verify', designer, {})).body.valid, true);
  await v3('DELETE', '/models/v3-lanes', designer);
});

test("saved without a diagram, a model's sub-processes (a transaction, an ad-hoc one) are drawn open, their steps inside", async () => {
  const { layoutModel } = await import('../../../../packages/bpmn-web/dist/routes/layout.js');
  const source = await layoutModel(`<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">
  <bpmn:process id="Nested" isExecutable="true">
    <bpmn:startEvent id="s" /><bpmn:userTask id="before" /><bpmn:endEvent id="e" />
    <bpmn:transaction id="book"><bpmn:startEvent id="bs" /><bpmn:userTask id="flight" /><bpmn:userTask id="hotel" /><bpmn:endEvent id="be" />
      <bpmn:sequenceFlow id="b1" sourceRef="bs" targetRef="flight" /><bpmn:sequenceFlow id="b2" sourceRef="flight" targetRef="hotel" /><bpmn:sequenceFlow id="b3" sourceRef="hotel" targetRef="be" /></bpmn:transaction>
    <bpmn:adHocSubProcess id="look"><bpmn:userTask id="one" /><bpmn:userTask id="two" /></bpmn:adHocSubProcess>
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="before" /><bpmn:sequenceFlow id="f2" sourceRef="before" targetRef="book" />
    <bpmn:sequenceFlow id="f3" sourceRef="book" targetRef="look" /><bpmn:sequenceFlow id="f4" sourceRef="look" targetRef="e" />
  </bpmn:process></bpmn:definitions>`);
  const box = id => { const m = new RegExp(`bpmnElement="${id}"[^>]*>\\s*<dc:Bounds x="(-?\\d+)" y="(-?\\d+)" width="(\\d+)" height="(\\d+)"`).exec(source); assert.ok(m, id); return m.slice(1).map(Number); };
  const inside = (id, host) => { const [x, y, w, h] = box(id), [hx, hy, hw, hh] = box(host); return x >= hx && y >= hy && x + w <= hx + hw && y + h <= hy + hh; };
  for (const id of ['bs', 'flight', 'hotel', 'be']) assert.ok(inside(id, 'book'), `${id} inside the transaction`);
  for (const id of ['one', 'two']) assert.ok(inside(id, 'look'), `${id} inside the ad-hoc sub-process`);
  for (const id of ['s', 'before', 'e']) assert.ok(!inside(id, 'book') && !inside(id, 'look'), `${id} outside them`);
  assert.match(source, /bpmnElement="book" isExpanded="true"/);
  assert.doesNotMatch(source, /Layout_hint/, 'the hint is not kept');
});

test("the check is the editor's Problems: bpmn-server's and the editor's modeling rules (bpmnlint), with the team's changes", async () => {
  // a task two flows lead into, without a gateway: the editor's bpmnlint/fake-join
  const check = (await v3('POST', '/models/v3-lanes/verify', designer, { source: LANES })).body;
  assert.ok(check.warnings.some(w => w.code === 'bpmnlint/fake-join' && w.element === 'enter'), JSON.stringify(check.warnings));
  assert.equal(check.valid, true, 'a warning');
  const rules = path.join(web.bpmnServer.configuration.definitionsPath, 'bpmnlint.json');
  fs.writeFileSync(rules, JSON.stringify({ rules: { 'fake-join': 'off' } }));
  try {
    const off = (await v3('POST', '/models/v3-lanes/verify', designer, { source: LANES })).body;
    assert.ok(!off.warnings.some(w => w.code === 'bpmnlint/fake-join'), 'turned off by the team');
  }
  finally { fs.rmSync(rules, { force: true }); }
});
