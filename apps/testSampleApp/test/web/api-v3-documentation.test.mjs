// @features: end-user-instructions
// A model's documentation says three things (docs/docs/documentation.md): what an element is, what to do before it
// (## Instructions) and what happened after (## Confirmation), Markdown in the one bpmn:documentation, placeholders read
// from the data the person may see. API v3 gives each where it belongs: instructions with the start and the pending task,
// confirmation in the answer of a start and of a completion, the general documentation alone where it was before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, WebClient, API_KEY } from '../support/webApp.mjs';
import { parseDocumentation, documentationOf, documentationProblems, fillDocumentation } from '../../../../packages/bpmn-server/dist/engine/Documentation.js';

let web;
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, { json: body, headers: { authorization: `Bearer ${token}` } });
async function tokenFor(userName, groups) {
  const res = await new WebClient(web.base).request('POST', '/api/v3/tokens', { json: { userName, groups }, headers: { 'x-api-key': API_KEY } });
  assert.equal(res.status, 201, why(res));
  return res.body.token;
}

const MODEL = 'doc-vacation';
const xml = ({ start, task, other = '' }) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="d" targetNamespace="urn:test">
  <bpmn:process id="DocVacation" isExecutable="true">
    <bpmn:startEvent id="Asked" name="Vacation asked">
      <bpmn:documentation><![CDATA[${start}]]></bpmn:documentation>
      <bpmn:extensionElements><camunda:formData><camunda:formField id="employeeName" label="Employee" type="string" /></camunda:formData></bpmn:extensionElements>
    </bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Manager Approval">
      <bpmn:documentation><![CDATA[${task}]]></bpmn:documentation>
      <bpmn:extensionElements><camunda:formData><camunda:formField id="decision" label="Decision" type="string" /></camunda:formData></bpmn:extensionElements>
    </bpmn:userTask>
    ${other}
    <bpmn:endEvent id="Done" />
    <bpmn:sequenceFlow id="f1" sourceRef="Asked" targetRef="Approve" />
    <bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="Done" />
  </bpmn:process>
</bpmn:definitions>`;

const START = `Ask for time off.
## Instructions
Say who is going: **\${data.employeeName}** is not known yet.
## Confirmation
Your request for **\${data.employeeName}** was sent, \${completedBy}.`;
const TASK = `Review requests according to the vacation policy.
## Instructions
Review the request of **\${data.employeeName}**.

Check the balance of \${data.nobody} first.
## Confirmation
Your decision was recorded as **\${data.decision}** by \${completedBy}.
The employee will be told.`;

test('the parts of a documentation: what it is, the instructions, the confirmation; nothing stored, plain text as it was', () => {
  assert.deepEqual(parseDocumentation(TASK), {
    documentation: 'Review requests according to the vacation policy.',
    instructions: 'Review the request of **${data.employeeName}**.\n\nCheck the balance of ${data.nobody} first.',
    confirmation: 'Your decision was recorded as **${data.decision}** by ${completedBy}.\nThe employee will be told.',
  });
  assert.deepEqual(parseDocumentation('Just text.\n\n## Details\nmore'), { documentation: 'Just text.\n\n## Details\nmore' }, 'another heading stays where it is');
  assert.deepEqual(parseDocumentation('## Confirmation\nDone.'), { confirmation: 'Done.' }, 'every part is optional');
  assert.deepEqual(parseDocumentation('```\n## Instructions\n```\nafter'), { documentation: '```\n## Instructions\n```\nafter' }, 'a heading in a code fence is code');
  assert.deepEqual(parseDocumentation('a\r\n## instructions\r\nb'), { documentation: 'a', instructions: 'b' }, 'any case, any line ending');
  assert.deepEqual(parseDocumentation(''), {});
});

test('only a start event and a user task have instructions and a confirmation; the rest read as documentation alone', () => {
  const def = { documentation: [{ text: 'Does it.\n## Instructions\nhi' }] };
  assert.deepEqual(documentationOf(def, 'bpmn:UserTask'), { documentation: 'Does it.', instructions: 'hi' });
  assert.deepEqual(documentationOf(def, 'bpmn:StartEvent'), { documentation: 'Does it.', instructions: 'hi' });
  assert.deepEqual(documentationOf(def, 'bpmn:ServiceTask'), { documentation: 'Does it.\n## Instructions\nhi' });
  assert.deepEqual(documentationOf(def, 'bpmn:Process'), { documentation: 'Does it.\n## Instructions\nhi' });
  assert.deepEqual(documentationOf({}, 'bpmn:UserTask'), {});
});

test('placeholders are filled from the data paths: gracefully when missing, safely always, the Markdown as it was', () => {
  const text = 'Hi **${data.name}**, **${data.missing}**.\n\n- ${assignee}\n- ${completedBy}\n- ${data.list}\n- ${data.__proto__.x}\n- ${process.env.HOME}\n- ${data.a.b}';
  const filled = fillDocumentation(text, { data: { name: 'Ann', list: ['a', 'b'], a: { b: 1 } }, assignee: 'mia', completedBy: null });
  assert.equal(filled, 'Hi **Ann**, ****.\n\n- mia\n- \n- a, b\n- \n- \n- 1');
  assert.ok(!/undefined|\$\{/.test(filled));
  assert.equal(fillDocumentation('${data.x}', { data: { x: 'line\none' } }), 'line one', 'a value never adds a paragraph');
});

test('a placeholder that is not a safe data path is an error; sections where they are not read are a warning', () => {
  assert.deepEqual(documentationProblems(TASK, 'bpmn:UserTask'), []);
  const bad = documentationProblems('## Instructions\n${data..x} ${process.env.X} ${instance.id}\n## Confirmation\n${data.ok}', 'bpmn:UserTask');
  assert.equal(bad.length, 3);
  assert.ok(bad.every(p => p.severity === 'error' && p.code === 'documentation-placeholder'));
  assert.deepEqual(documentationProblems('x\n## Instructions\ny', 'bpmn:ServiceTask').map(p => p.code), ['documentation-section-ignored']);
  assert.deepEqual(documentationProblems('## Instructions\na\n## Instructions\nb', 'bpmn:UserTask').map(p => p.code), ['documentation-section-twice']);
  assert.deepEqual(documentationProblems('General ${anything.goes} here', 'bpmn:UserTask'), [], 'general documentation is not evaluated');
});

const issuesOf = body => [...(body.errors ?? []), ...(body.warnings ?? [])];
let sam;
test.before(async () => {
  web = await startWebApp();
  sam = await tokenFor('sam', ['staff']);
  await web.bpmnServer.models.save(MODEL, xml({ start: START, task: TASK }));
});

test('what a person may start comes with its documentation and instructions, not the confirmation, and not the unfilled part', async () => {
  const startable = await v3('GET', '/processes/startable', sam);
  assert.equal(startable.status, 200, why(startable));
  const item = startable.body.items.find(i => i.processName === MODEL);
  assert.equal(item.documentation, 'Ask for time off.');
  assert.equal(item.instructions, 'Say who is going: **** is not known yet.', 'no case yet: what is not known is left out');
  assert.ok(!('confirmation' in item));
});

test('starting gives the start event\'s confirmation, from the case\'s data and who started it', async () => {
  const started = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employeeName: 'Ann' } });
  assert.equal(started.status, 201, why(started));
  assert.equal(started.body.confirmation, 'Your request for **Ann** was sent, sam.');
  assert.equal(started.body.task.elementId, 'Approve');
});

test('a pending task gives its instructions filled in from the case, and the confirmation only once it is completed', async () => {
  const started = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employeeName: 'Bo' } });
  const task = started.body.task;
  const one = await v3('GET', `/tasks/${task.id}`, sam);
  assert.equal(one.status, 200, why(one));
  assert.equal(one.body.documentation, 'Review requests according to the vacation policy.');
  assert.equal(one.body.instructions, 'Review the request of **Bo**.\n\nCheck the balance of  first.');
  assert.ok(!('confirmation' in one.body), 'not before the task is done');

  const done = await v3('POST', `/tasks/${task.id}/complete`, sam, { data: { decision: 'approved' } });
  assert.equal(done.status, 200, why(done));
  assert.equal(done.body.confirmation, 'Your decision was recorded as **approved** by sam.\nThe employee will be told.');
  assert.equal(done.body.task.completedBy, 'sam', 'the completion label stays the history\'s');
});

test('no confirmation when completing fails', async () => {
  const started = await v3('POST', `/processes/${MODEL}/start`, sam, { data: { employeeName: 'Cy' } });
  const task = started.body.task;
  assert.equal((await v3('POST', `/tasks/${task.id}/complete`, sam, { data: { decision: 'yes' } })).status, 200);
  const twice = await v3('POST', `/tasks/${task.id}/complete`, sam, { data: { decision: 'again' } });
  assert.equal(twice.status, 409);
  assert.ok(!('confirmation' in twice.body));
});

test('a model with no instructions or confirmation answers as it did: no such fields', async () => {
  const started = await v3('POST', '/processes/leave-request/start', sam, {});
  assert.equal(started.status, 201, why(started));
  assert.ok(!('confirmation' in started.body));
  const one = await v3('GET', `/tasks/${started.body.task.id}`, sam);
  assert.ok(!('instructions' in one.body));
});

test('the model API says what an element is, and its instructions and confirmation as written; the guide only what it is', async () => {
  const one = await v3('GET', `/models/${MODEL}/elements/Approve`, sam);
  assert.equal(one.status, 200, why(one));
  assert.equal(one.body.documentation, 'Review requests according to the vacation policy.');
  assert.match(one.body.instructions, /\$\{data\.employeeName\}/, 'the template, not filled in');
  assert.match(one.body.confirmation, /\$\{data\.decision\}/);
  const guide = await v3('GET', `/processes/${MODEL}/guide`, sam);
  assert.equal(guide.status, 200, why(guide));
  const step = guide.body.steps.find(s => s.id === 'Approve');
  assert.equal(step.documentation, 'Review requests according to the vacation policy.');
});

test('verifying a model checks the placeholders of its instructions and confirmation', async () => {
  const good = await web.api('POST', `/api2/models/${MODEL}/verify`, { source: xml({ start: START, task: TASK }) });
  assert.equal(good.status, 200, why(good));
  assert.ok(!issuesOf(good.body).some(i => /^documentation/.test(i.code)), JSON.stringify(issuesOf(good.body)));

  const bad = await web.api('POST', `/api2/models/${MODEL}/verify`, { source: xml({ start: START, task: 'Doc\n## Instructions\nRead ${data..x} and ${process.env.HOME}' }) });
  const found = issuesOf(bad.body).filter(i => i.code === 'documentation-placeholder');
  assert.equal(bad.body.valid, false);
  assert.equal(found.length, 2, JSON.stringify(issuesOf(bad.body)));
  assert.equal(found[0].element, 'Approve');

  const ignored = await web.api('POST', `/api2/models/${MODEL}/verify`, { source: xml({ start: START, task: TASK, other: '<bpmn:serviceTask id="Svc" name="Svc"><bpmn:documentation>Calls out.\n## Instructions\nnot read here</bpmn:documentation></bpmn:serviceTask>' }) });
  assert.ok(issuesOf(ignored.body).some(i => i.code === 'documentation-section-ignored' && i.element === 'Svc'), JSON.stringify(issuesOf(ignored.body)));
});
