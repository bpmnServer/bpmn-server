// @features: case-id-service, end-user-instructions
// The pages show a model's instructions above the form and its confirmation once, after the start or the completion
// (docs/docs/documentation.md): from bpmn-web itself, so every application has them. Markdown becomes safe HTML: what the
// case holds can not add a tag; a field with nothing to show is not on the form; a case id made by the application's service shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';
import { markdownHtml } from '../../../../packages/bpmn-web/dist/routes/markdown.js';

let web;
test.after(async () => { await web?.stop(); exitIfAlone(); });

const MODEL = 'end-user-guidance';
const ro = '<camunda:validation><camunda:constraint name="readonly" /></camunda:validation>';
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="d" targetNamespace="urn:test">
  <bpmn:process id="Guided" isExecutable="true">
    <bpmn:startEvent id="Asked" name="Asked">
      <bpmn:documentation><![CDATA[Ask.
## Instructions
Say **who** is asking.
## Confirmation
Case **\${data.caseId}** started.]]></bpmn:documentation>
      <bpmn:extensionElements>
        <camunda:executionListener event="start"><camunda:script scriptFormat="JavaScript">if (data.caseId) return;
return appServices.newCaseId('GD').then(id => { data.caseId = id; });</camunda:script></camunda:executionListener>
        <camunda:formData><camunda:formField id="employee" label="Employee" type="string" /></camunda:formData></bpmn:extensionElements>
    </bpmn:startEvent>
    <bpmn:userTask id="Decide" name="Decide" camunda:candidateGroups="staff">
      <bpmn:documentation><![CDATA[Decide.
## Instructions
Review the request of **\${data.employee}**.
- check the balance
- then decide
## Confirmation
Your decision on \${data.caseId} was recorded: \${data.decision}.]]></bpmn:documentation>
      <bpmn:extensionElements><camunda:formData>
        <camunda:formField id="employee" label="Employee" type="string">${ro}</camunda:formField>
        <camunda:formField id="reason" label="Reason given" type="string" owf:showIf="data.reason">${ro}</camunda:formField>
        <camunda:formField id="decision" label="Decision" type="string" />
      </camunda:formData></bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:endEvent id="Done" />
    <bpmn:sequenceFlow id="f1" sourceRef="Asked" targetRef="Decide" />
    <bpmn:sequenceFlow id="f2" sourceRef="Decide" targetRef="Done" />
  </bpmn:process>
</bpmn:definitions>`;

test('Markdown becomes HTML the case can not change: every tag is escaped, links are web addresses only', () => {
  assert.equal(markdownHtml('Hi **Ann**, *please* read `x`.'), '<p>Hi <strong>Ann</strong>, <em>please</em> read <code>x</code>.</p>');
  assert.equal(markdownHtml('- a\n- b\n\nAfter'), '<ul><li>a</li><li>b</li></ul><p>After</p>');
  assert.equal(markdownHtml('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
  const evil = markdownHtml('<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) **"quoted"**');
  assert.ok(!/<script|<img|href="javascript/i.test(evil), evil);
  assert.match(evil, /&lt;script&gt;/);
  assert.match(markdownHtml('[docs](https://example.com/a?b=1&c=2)'), /<a href="https:\/\/example\.com\/a\?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">docs<\/a>/);
  assert.equal(markdownHtml(''), '');
  assert.equal(markdownHtml(undefined), '');
});

test('the pages: instructions above the start form, the confirmation once after it; the same for the task', async () => {
  web = await startWebApp({ isolated: true });
  await web.bpmnServer.models.save(MODEL, XML);
  const staff = await web.login('staff');

  const start = await staff.get(`/dashboard/start/${MODEL}`);
  assert.equal(start.status, 200, why(start));
  assert.match(start.text, /class="owf-instructions"><p>Say <strong>who<\/strong> is asking\.<\/p>/);

  const started = await staff.post('/dashboard/start', { processName: MODEL, startNodeId: 'Asked', 'field.employee': 'Ann <b>' });
  assert.equal(started.status, 302, why(started));
  const after = await staff.get(started.location);
  assert.match(after.text, /owf-confirmation[^>]*><p>Case <strong>GD-\d{4}-\d{4}<\/strong> started\.<\/p>/, 'the model\'s case id, in the confirmation');
  const again = await staff.get(started.location);
  assert.ok(!/owf-confirmation/.test(again.text), 'shown once');

  // the task: its instructions from the case, an unsafe value escaped; the reason, empty, not there at all
  const { instance } = await web.bpmnServer.engine.start(MODEL, { employee: '<i>Bo</i>' }, 'Asked');
  const item = instance.items.find(i => i.elementId === 'Decide');
  const page = await staff.get(`/invokeItem?id=${item.id}&processName=${MODEL}&elementId=Decide`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /owf-instructions"><p>Review the request of <strong>&lt;i&gt;Bo&lt;\/i&gt;<\/strong>\.<\/p><ul><li>check the balance<\/li><li>then decide<\/li><\/ul>/);
  assert.ok(!/Reason given/.test(page.text), 'no reason, no label');
  assert.match(page.text, /name="employee"[^>]*readonly/);

  const done = await staff.post('/invokeItem', { itemId: item.id, employee: '<i>Bo</i>', decision: 'yes' });
  assert.equal(done.status, 302, why(done));
  const landed = await staff.get(done.location);
  assert.match(landed.text, /owf-confirmation[^>]*><p>Your decision on GD-\d{4}-\d{4} was recorded: yes\.<\/p>/);

  // with a reason it is there
  const second = await web.bpmnServer.engine.start(MODEL, { employee: 'Cy', reason: 'a wedding' }, 'Asked');
  const task = second.instance.items.find(i => i.elementId === 'Decide');
  const withReason = await staff.get(`/invokeItem?id=${task.id}&processName=${MODEL}&elementId=Decide`);
  assert.match(withReason.text, /Reason given/);
  assert.match(withReason.text, /name="reason"[^>]*value="a wedding"[^>]*readonly/);
});

test('the sample app\'s own Leave Application: its case id, its instructions, the request read-only for the manager, the reason only when there is one', async () => {
  const admin = await web.login('admin');
  // the sample app's own model, copied where the web app reads its models, and started as the requester
  fs.copyFileSync(path.join(import.meta.dirname, '..', '..', 'processes', 'Leave Application.bpmn'), path.join(web.definitionsPath, 'Leave Application.bpmn'));
  const plain = await web.bpmnServer.engine.start('Leave Application', {}, null, 'ann');
  assert.match(plain.instance.data.caseId, /^LV-\d{4}-\d{4}$/, 'the model made the case id');
  await web.bpmnServer.engine.invoke({ 'items.id': plain.instance.items.find(i => i.elementId === 'Request').id }, { LeaveType: 'Sick', StartDate: '2026-12-01', EndDate: '2026-12-03' }, 'ann');
  const approve = (await web.bpmnServer.dataStore.findInstance({ id: plain.instance.id }, 'full')).items.find(i => i.elementId === 'Approve' && i.status === 'wait');
  const page = await admin.get(`/invokeItem?id=${approve.id}&processName=${encodeURIComponent('Leave Application')}&elementId=Approve`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /owf-instructions"><p>Review the <strong>Sick<\/strong> leave of <strong>ann<\/strong>, 2026-12-01 to 2026-12-03\./);
  assert.match(page.text, /name="LeaveType"[^>]*value="Sick"[^>]*readonly/);
  assert.ok(!/Reason given/.test(page.text), 'no reason was given: the field is not there');
});

test("embedded: a start goes on to the person's next task with the start's confirmation on it, and the last step's confirmation has a way back", async () => {
  const handoff = async page => (await new WebClient(web.base).request('POST', '/api/v3/handoffs', {
    json: { userName: 'sam', groups: ['staff'], page, returnTo: 'http://app.example/hr/work' }, headers: { 'x-api-key': API_KEY } })).body;
  const pathOf = url => url.replace(/^https?:\/\/[^/]+/, '');
  const browser = new WebClient(web.base);
  const arrived = await browser.get(pathOf((await handoff({ type: 'start', process: MODEL })).url));
  await browser.get(arrived.location);                                            // the form (and the CSRF token)
  const started = await browser.post(`/owf/start/${MODEL}`, { processName: MODEL, startNodeId: 'Asked', 'field.employee': 'Dee' });
  assert.equal(started.status, 302, why(started));
  assert.match(started.location, /^\/owf\/task\/[^/?]+$/, 'sent on to the task that is theirs');
  const task = await browser.get(started.location);
  assert.equal(task.status, 200, why(task));
  assert.match(task.text, /owf-confirmation[^>]*><p>Case <strong>GD-\d{4}-\d{4}<\/strong> started\.<\/p>/, "the start's confirmation, at the top of the next page");
  assert.match(task.text, /owf-instructions"><p>Review the request of <strong>Dee<\/strong>/);
  assert.doesNotMatch(task.text, /Item Id|Invoking Item/);

  const last = await browser.post(started.location, { decision: 'yes' });
  assert.equal(last.status, 200, why(last));
  assert.match(last.text, /owf-confirmation[^>]*><p>Your decision on GD-\d{4}-\d{4} was recorded: yes\.<\/p>/, "the last step's confirmation");
  assert.match(last.text, /href="http:\/\/app\.example\/hr\/work\?instance=[^"]+"[^>]*>Continue</, 'a way back, with the case');
});
