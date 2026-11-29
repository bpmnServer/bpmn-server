// @features: form-field-showif
// A form field with owf:showIf is there only when the case has something to show (docs/docs/form-fields.md): the task's
// form in API v3 leaves it out, with its label, until the case has a value; the model's description has every field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, WebClient, API_KEY } from '../support/webApp.mjs';

let web, sam;
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, { json: body, headers: { authorization: `Bearer ${token}` } });
async function tokenFor(userName, groups) {
  const res = await new WebClient(web.base).request('POST', '/api/v3/tokens', { json: { userName, groups }, headers: { 'x-api-key': API_KEY } });
  assert.equal(res.status, 201, why(res));
  return res.body.token;
}

const MODEL = 'form-showif';
const ro = '<camunda:validation><camunda:constraint name="readonly" /></camunda:validation>';
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="d" targetNamespace="urn:test">
  <bpmn:process id="FormShowIf" isExecutable="true">
    <bpmn:startEvent id="Asked"><bpmn:extensionElements><camunda:formData>
      <camunda:formField id="employee" label="Employee" type="string" /></camunda:formData></bpmn:extensionElements></bpmn:startEvent>
    <bpmn:userTask id="Decide" name="Decide"><bpmn:extensionElements><camunda:formData>
      <camunda:formField id="employee" label="Employee" type="string">${ro}</camunda:formField>
      <camunda:formField id="reason" label="Reason given" type="string" owf:showIf="data.reason">${ro}</camunda:formField>
      <camunda:formField id="note" label="Note" type="string" owf:showIf="data.kind == 'other'"><camunda:validation><camunda:constraint name="required" /></camunda:validation></camunda:formField>
      <camunda:formField id="decision" label="Decision" type="string" />
    </camunda:formData></bpmn:extensionElements></bpmn:userTask>
    <bpmn:endEvent id="Done" />
    <bpmn:sequenceFlow id="f1" sourceRef="Asked" targetRef="Decide" />
    <bpmn:sequenceFlow id="f2" sourceRef="Decide" targetRef="Done" />
  </bpmn:process>
</bpmn:definitions>`;

test.before(async () => {
  web = await startWebApp();
  sam = await tokenFor('sam', ['staff']);
  await web.bpmnServer.models.save(MODEL, xml);
});

const idsOf = body => body.form.fields.map(f => f.id);

test('a field with nothing to show is not mentioned; with a value it is, read-only, with its condition', async () => {
  const without = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employee: 'Ann' } });
  assert.equal(without.status, 201, why(without));
  const bare = await v3('GET', `/tasks/${without.body.task.id}`, sam);
  assert.deepEqual(idsOf(bare.body), ['employee', 'decision'], 'no reason, no note: not there');
  assert.ok(!JSON.stringify(bare.body.form).includes('Reason given'), 'not even the label');

  const withReason = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employee: 'Bo', reason: 'a wedding', kind: 'other' } });
  const full = await v3('GET', `/tasks/${withReason.body.task.id}`, sam);
  assert.deepEqual(idsOf(full.body), ['employee', 'reason', 'note', 'decision']);
  const reason = full.body.form.fields.find(f => f.id === 'reason');
  assert.equal(reason.showIf, 'data.reason');
  assert.deepEqual(reason.validation.map(c => c.name), ['readonly'], 'only displayed: the existing rule');
  assert.equal(full.body.data.reason, 'a wedding');
});

test('a field that is not there is not required; one that is, is', async () => {
  const bare = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employee: 'Cy' } });
  const done = await v3('POST', `/tasks/${bare.body.task.id}/complete`, sam, { data: { decision: 'yes' } });
  assert.equal(done.status, 200, why(done));

  const other = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employee: 'Di', kind: 'other' } });
  const refused = await v3('POST', `/tasks/${other.body.task.id}/complete`, sam, { data: { decision: 'yes' } });
  assert.equal(refused.status, 400, why(refused));
  assert.equal(refused.body.error.code, 'FORM_INVALID');
  assert.deepEqual(refused.body.error.details.map(d => `${d.field}:${d.rule}`), ['note:required']);
});

test('the model\'s description has every field, with its condition', async () => {
  const one = await v3('GET', `/models/${MODEL}/elements/Decide`, sam);
  assert.equal(one.status, 200, why(one));
  assert.deepEqual(idsOf(one.body), ['employee', 'reason', 'note', 'decision']);
  assert.equal(one.body.form.fields.find(f => f.id === 'note').showIf, "data.kind == 'other'");
});

test('a bad condition is an error in verify', async () => {
  const bad = xml.replace("data.kind == 'other'", 'data.kind ==');
  const res = await web.api('POST', `/api2/models/${MODEL}/verify`, { source: bad });
  const codes = [...(res.body.errors ?? []), ...(res.body.warnings ?? [])].map(i => i.code);
  assert.ok(codes.includes('field-showif'), codes.join());
});
