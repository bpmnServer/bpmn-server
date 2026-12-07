// Specs (docs/specs.yaml), verified: probing round 6, tokens (engine/Token.ts, engine/Execution.ts): a step invoked
// without waiting (noWait), and which catch event takes an error or an escalation. Each title names its spec
// (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const script = (id, code) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${code}</bpmn:script></bpmn:scriptTask>`;

async function run(name, body, data = {}, services = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir, services });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

// ------------------------------------------------------------------------------------------------ noWait
const chain = name => `<bpmn:process id="${name}" isExecutable="true"><bpmn:startEvent id="S" /><bpmn:userTask id="A" />
  ${script('Count', 'data.count = (data.count || 0) + 1;')}<bpmn:userTask id="B" />
  ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'Count')}${flow('f3', 'Count', 'B')}</bpmn:process>`;

test('N1 a step invoked without waiting (noWait): the call returns, the case goes on in the background once, and is saved @spec:invoke-nowait @never:invoke-nowait', async () => {
  const { server, id } = await run('N1', chain('N1'));
  const execution = await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { a: 1 }, null, { noWait: true });
  assert.ok(execution.worker, 'handed off: its worker');
  await execution.worker;
  const inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'end', summary(inst));
  assert.equal(inst.data.count, 1, 'the step after once: ' + summary(inst));
  assert.equal(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(inst.data.a, 1, 'its data kept');
  assert.equal(execution.isLocked, false, 'the lock released');
  await server.shutdown();
});

test('N2 while a step invoked without waiting runs on, a call on another waiting step of the case waits for it: both apply, the join once @spec:invoke-nowait-then-call @never:invoke-nowait-then-call', async () => {
  const { server, id } = await run('N2', `<bpmn:process id="N2" isExecutable="true"><bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />
    <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:parallelGateway id="Join" />${script('Count', 'data.count = (data.count || 0) + 1;')}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'A')}${flow('f3', 'Split', 'B')}${flow('f4', 'A', 'Join')}${flow('f5', 'B', 'Join')}
    ${flow('f6', 'Join', 'Count')}${flow('f7', 'Count', 'After')}</bpmn:process>`);
  const execution = await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { a: 1 }, null, { noWait: true });
  await server.engine.invoke({ id, 'items.elementId': 'B', 'items.status': 'wait' }, { b: 2 });
  await execution.worker;
  const inst = await stored(server, id);
  assert.equal(inst.data.a, 1, summary(inst));
  assert.equal(inst.data.b, 2, summary(inst));
  assert.equal(inst.data.count, 1, 'the join once: ' + summary(inst));
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});

test('N3 a case started without waiting: the call returns, the case runs to its first wait and is saved @spec:start-nowait', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'N3.bpmn'), `${head}${chain('N3')}</bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  const execution = await server.engine.start('N3', { x: 1 }, null, null, { noWait: true });
  await execution.worker;
  const inst = await stored(server, execution.id);
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(inst.data.x, 1);
  await server.shutdown();
});

// ------------------------------------------------------------------------------------------------ which catch takes it
/** A service on task W answers `answer`; boundary events on W (given), each to a task of its own name + 'Done'. */
const throwing = (name, boundaries) => `<bpmn:error id="E1" errorCode="E1" /><bpmn:error id="E2" errorCode="E2" /><bpmn:escalation id="X1" escalationCode="X1" />
  <bpmn:process id="${name}" isExecutable="true"><bpmn:startEvent id="S" />
  <bpmn:serviceTask id="W" camunda:delegateExpression="answer" /><bpmn:userTask id="Normal" />
  ${boundaries.map(([id, def]) => `<bpmn:boundaryEvent id="${id}" attachedToRef="W">${def}</bpmn:boundaryEvent><bpmn:userTask id="${id}Done" />${flow(id + 'f', id, id + 'Done')}`).join('')}
  ${flow('f1', 'S', 'W')}${flow('f2', 'W', 'Normal')}</bpmn:process>`;
const taken = inst => inst.items.filter(i => i.status === 'wait').map(i => i.elementId);

test('C1 an error with a code: the boundary for that code takes it, not the one for any error @spec:error-code-first @never:error-code-first', async () => {
  const { server, id } = await run('C1', throwing('C1', [['Any', '<bpmn:errorEventDefinition />'], ['ForE1', '<bpmn:errorEventDefinition errorRef="E1" />']]),
    {}, { answer: () => ({ bpmnError: 'E1' }) });
  const inst = await stored(server, id);
  assert.deepEqual(taken(inst), ['ForE1Done'], summary(inst));
  await server.shutdown();
});

test('C2 an error with a code no boundary names: the boundary for any error takes it @spec:error-catch-all', async () => {
  const { server, id } = await run('C2', throwing('C2', [['Any', '<bpmn:errorEventDefinition />'], ['ForE1', '<bpmn:errorEventDefinition errorRef="E1" />']]),
    {}, { answer: () => ({ bpmnError: 'E2' }) });
  const inst = await stored(server, id);
  assert.deepEqual(taken(inst), ['AnyDone'], summary(inst));
  await server.shutdown();
});

test('C3 an error boundary does not take an escalation; the escalation boundary for any does @spec:catch-by-kind @never:catch-by-kind', async () => {
  const { server, id } = await run('C3', throwing('C3', [['AnyError', '<bpmn:errorEventDefinition />'], ['AnyEsc', '<bpmn:escalationEventDefinition />']]),
    {}, { answer: () => ({ escalation: 'X1' }) });
  const inst = await stored(server, id);
  assert.ok(taken(inst).includes('AnyEscDone'), summary(inst));
  assert.equal(items(inst, 'AnyErrorDone').length, 0, summary(inst));
  await server.shutdown();
});

test('C4 an error a step\'s boundary does not catch is taken by the enclosing sub-process\'s boundary for that code @spec:error-up-to-scope @never:error-up-to-scope', async () => {
  const { server, id } = await run('C4', `<bpmn:error id="E1" errorCode="E1" /><bpmn:error id="E2" errorCode="E2" />
  <bpmn:process id="C4" isExecutable="true"><bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:serviceTask id="W" camunda:delegateExpression="answer" /><bpmn:endEvent id="SE" />
      <bpmn:boundaryEvent id="Inner" attachedToRef="W"><bpmn:errorEventDefinition errorRef="E2" /></bpmn:boundaryEvent><bpmn:userTask id="InnerDone" />
      ${flow('s1', 'SS', 'W')}${flow('s2', 'W', 'SE')}${flow('s3', 'Inner', 'InnerDone')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="Outer" attachedToRef="Sub"><bpmn:errorEventDefinition errorRef="E1" /></bpmn:boundaryEvent>
    <bpmn:userTask id="OuterDone" /><bpmn:userTask id="Normal" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'Normal')}${flow('f3', 'Outer', 'OuterDone')}</bpmn:process>`, {}, { answer: () => ({ bpmnError: 'E1' }) });
  const inst = await stored(server, id);
  assert.deepEqual(taken(inst), ['OuterDone'], summary(inst));
  assert.equal(st(inst, 'Sub'), 'cancelled', summary(inst));
  await server.shutdown();
});
