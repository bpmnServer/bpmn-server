// Specs (docs/specs.yaml), verified: the engine-semantics review's round 3 probes, kept as tests. Each title names
// its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen). A spec still a decision
// for the product owner is a todo: it runs, and fails without failing the suite, until it is decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const err = (id = 'Er', code = 'FAIL') => `<bpmn:error id="${id}" errorCode="${code}" />`;

async function run(name, body, data = {}, services = {}, more = {}) {
  const dir = definitionsFolder();
  for (const [n, b] of Object.entries({ [name]: body, ...more })) fs.writeFileSync(path.join(dir, n + '.bpmn'), `${head}${b}</bpmn:definitions>`);
  const { server, store } = await makeServer({ dir, services });
  let thrown = null;
  try { await server.engine.start(name, data); } catch (e) { thrown = e; }
  return { server, store, dir, thrown };
}
const latest = async (server, name) => (await server.dataStore.findInstances({ name }, 'full')).at(-1);
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const plain = (name, after = '<bpmn:userTask id="After" />') => `<bpmn:process id="${name}" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:serviceTask id="W" implementation="work" />${after}${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}</bpmn:process>`;

test('R1 a service throws, nothing catches it: the step failed (the reason kept), the case stopped there @spec:service-fails-stops @never:service-fails-stops', async () => {
  const { server, thrown } = await run('R1', plain('R1'), {}, { work: async () => { throw new Error('the bank is down'); } });
  const inst = await latest(server, 'R1');
  assert.equal(st(inst, 'W'), 'error', summary(inst) + (thrown ? ' | thrown: ' + thrown.message : ''));
  assert.match(JSON.stringify(items(inst, 'W')[0].statusDetails ?? {}), /the bank is down/);
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  assert.notEqual(inst.status, 'end', 'not ended as if done');
  await server.shutdown();
});

test('R2 a failed step retried after the cause is fixed: it runs again, the case goes on once @spec:retry-once @never:retry-once', async () => {
  let fail = true, calls = 0;
  const { server } = await run('R2', plain('R2'), {}, { work: async () => { calls++; if (fail) throw new Error('down'); return { ok: true }; } });
  let inst = await latest(server, 'R2');
  fail = false;
  await server.engine.retry({ id: inst.id, 'items.elementId': 'W', 'items.status': 'error' });
  inst = await latest(server, 'R2');
  assert.equal(calls, 2);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.ok(items(inst, 'W').some(i => i.status === 'end'), summary(inst));
  await server.shutdown();
});

test('R3 a service throws, exceptionsAsErrors, an error boundary: the handler runs, the normal path does not @spec:exceptions-as-errors @never:exceptions-as-errors', async () => {
  const { server, thrown } = await run('R3', `${err('Er', 'BANK')}<bpmn:process id="R3" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:serviceTask id="W" implementation="work" owf:exceptionsAsErrors="true" />
    <bpmn:boundaryEvent id="OnErr" attachedToRef="W"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Handle" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}${flow('f3', 'OnErr', 'Handle')}</bpmn:process>`,
    {}, { work: async () => { const e = new Error('down'); e.code = 'BANK'; throw e; } });
  const inst = await latest(server, 'R3');
  assert.equal(items(inst, 'Handle').length, 1, summary(inst) + (thrown ? ' | thrown: ' + thrown.message : ''));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  await server.shutdown();
});

test('R4 a BPMN error nothing catches: the case does not go on, nor end as if done @spec:uncaught-bpmn-error', async () => {
  const { server, thrown } = await run('R4', plain('R4'), {}, { work: async () => ({ bpmnError: 'NO_STOCK' }) });
  const inst = await latest(server, 'R4');
  assert.equal(items(inst, 'After').length, 0, summary(inst) + (thrown ? ' | thrown: ' + thrown.message : ''));
  assert.notEqual(inst.status, 'end', 'an uncaught error is not a normal end: ' + summary(inst));
  await server.shutdown();
});

test('R4b a BPMN error nothing catches: the step is error with the code; retried once the service is fixed, the case goes on @spec:uncaught-bpmn-error @never:uncaught-bpmn-error', async () => {
  let refuse = true;
  const { server, thrown } = await run('R4b', plain('R4b'), {}, { work: async () => refuse ? { bpmnError: 'NO_STOCK' } : { ok: true } });
  assert.match(thrown?.message ?? '', /NO_STOCK/, 'the call fails with the error');
  let inst = await latest(server, 'R4b');
  const w = items(inst, 'W')[0];
  assert.equal(w.status, 'error', summary(inst));
  assert.equal(w.statusDetails?.code, 'NO_STOCK');
  assert.equal(inst.status, 'running', 'not ended as if done: ' + summary(inst));
  refuse = false;
  await server.engine.retry({ id: inst.id, 'items.elementId': 'W', 'items.status': 'error' });
  inst = await latest(server, 'R4b');
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});

test('R5 an error end event at the top, nothing catches it: it fails, retriable, as a step\'s uncaught error does; the case is not ended as if done (3.9.2, #313) @spec:error-end-uncaught @never:error-end-uncaught', async () => {
  const { server, thrown } = await run('R5', `${err('Er', 'BAD')}<bpmn:process id="R5" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" /><bpmn:userTask id="Wait" /><bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'Wait')}${flow('f3', 'G', 'Fail')}</bpmn:process>`);
  const inst = await latest(server, 'R5');
  assert.match(String(thrown?.message), /BPMN error BAD/);
  assert.notEqual(inst.status, 'end', 'not ended as if done: ' + summary(inst));
  assert.equal(st(inst, 'Fail'), 'error', summary(inst));
  assert.equal(items(inst, 'Fail')[0].statusDetails?.bpmnError, 'BAD');
  await server.shutdown();
});

test('R6 an error two levels down, caught on the outer sub-process: both cancelled, the handler once @spec:error-nested-caught @never:error-nested-caught', async () => {
  const { server } = await run('R6', `${err()}<bpmn:process id="R6" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Outer"><bpmn:startEvent id="OS" />
      <bpmn:subProcess id="Inner"><bpmn:startEvent id="IS" /><bpmn:endEvent id="Boom"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>${flow('i1', 'IS', 'Boom')}</bpmn:subProcess>
      <bpmn:userTask id="OuterNext" />${flow('o1', 'OS', 'Inner')}${flow('o2', 'Inner', 'OuterNext')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="OnErr" attachedToRef="Outer"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Handle" />${flow('f1', 'S', 'Outer')}${flow('f2', 'Outer', 'After')}${flow('f3', 'OnErr', 'Handle')}</bpmn:process>`);
  const inst = await latest(server, 'R6');
  assert.equal(items(inst, 'Handle').length, 1, summary(inst));
  assert.equal(items(inst, 'OuterNext').length, 0, summary(inst));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  assert.equal(st(inst, 'Outer'), 'cancelled', summary(inst));
  await server.shutdown();
});

test('R7 an error in a called process, caught on the call activity: the caller\'s handler, not its normal path @spec:call-error-to-caller @never:call-error-to-caller', async () => {
  const { server } = await run('R7', `${err('Er', 'CHILD')}<bpmn:process id="R7" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="R7child" />
    <bpmn:boundaryEvent id="OnErr" attachedToRef="Call"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Handle" />${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}${flow('f3', 'OnErr', 'Handle')}</bpmn:process>`, {}, {},
    { R7child: `${err('Er', 'CHILD')}<bpmn:process id="R7child" isExecutable="true"><bpmn:startEvent id="CS" /><bpmn:endEvent id="CE"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>${flow('c1', 'CS', 'CE')}</bpmn:process>` });
  const inst = await latest(server, 'R7');
  assert.equal(items(inst, 'Handle').length, 1, summary(inst));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  await server.shutdown();
});

test('R8 a gateway condition that cannot be evaluated: no flow taken by mistake @spec:condition-cannot-evaluate @never:condition-cannot-evaluate', async () => {
  const { server, thrown } = await run('R8', `<bpmn:process id="R8" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="G" default="no" /><bpmn:userTask id="Yes" /><bpmn:userTask id="No" />
    ${flow('f1', 'S', 'G')}${flow('yes', 'G', 'Yes', '${data.order.total &gt; 100}')}${flow('no', 'G', 'No')}</bpmn:process>`, {});
  const inst = await latest(server, 'R8');
  const took = items(inst, 'Yes').length + items(inst, 'No').length;
  assert.equal(took, 0, `took a way though the condition could not be read: ${summary(inst)}${thrown ? ' | thrown: ' + thrown.message : ''}`);
  await server.shutdown();
});

test('R9 one round of a parallel multi-instance service raises an error: the handler once, no normal path @spec:mi-error-once @never:mi-error-once', async () => {
  const { server } = await run('R9', `${err('Er', 'ROUND')}<bpmn:process id="R9" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:serviceTask id="W" implementation="work"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.list}" camunda:elementVariable="x" /></bpmn:serviceTask>
    <bpmn:boundaryEvent id="OnErr" attachedToRef="W"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Handle" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}${flow('f3', 'OnErr', 'Handle')}</bpmn:process>`,
    { list: [1, 2, 3] }, { work: async (input, ctx) => { const n = (globalThis.__r9 = (globalThis.__r9 ?? 0) + 1); return n === 2 ? { bpmnError: 'ROUND' } : {}; } });
  const inst = await latest(server, 'R9');
  assert.equal(items(inst, 'Handle').length, 1, summary(inst));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  await server.shutdown();
});

test('R10 an escalation nothing catches: the case goes on (BPMN ignores it) @spec:escalation-uncaught @never:escalation-uncaught', async () => {
  const { server } = await run('R10', `<bpmn:escalation id="Es" escalationCode="LATE" /><bpmn:process id="R10" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:intermediateThrowEvent id="Raise"><bpmn:escalationEventDefinition escalationRef="Es" /></bpmn:intermediateThrowEvent><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Raise')}${flow('f2', 'Raise', 'After')}</bpmn:process>`);
  const inst = await latest(server, 'R10');
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('R11 a script task that throws: the step failed, its partial change to the data not kept @spec:failed-step-data', async () => {
  const { server } = await run('R11', `<bpmn:process id="R11" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:scriptTask id="W" scriptFormat="JavaScript"><bpmn:script>data.amount = 999; throw new Error('half done');</bpmn:script></bpmn:scriptTask><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}</bpmn:process>`, { amount: 5 });
  const inst = await latest(server, 'R11');
  assert.equal(st(inst, 'W'), 'error', summary(inst));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  assert.equal(inst.data.amount, 5, 'its half-done change not kept: ' + JSON.stringify(inst.data));
  await server.shutdown();
});

test('R11b a failed script retried after a fix: it runs as the first try did, its change made once @spec:failed-step-data @never:failed-step-data', async () => {
  const { server } = await run('R11b', `<bpmn:process id="R11b" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:scriptTask id="W" scriptFormat="JavaScript"><bpmn:script>data.count = (data.count || 0) + 1; if (!data.ready) throw new Error('not ready');</bpmn:script></bpmn:scriptTask><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}</bpmn:process>`, {});
  let inst = await latest(server, 'R11b');
  assert.equal(st(inst, 'W'), 'error', summary(inst));
  assert.equal(inst.data.count, undefined, 'the failed try\'s change not kept: ' + JSON.stringify(inst.data));
  await server.engine.updateData({ id: inst.id }, { ready: true });
  await server.engine.retry({ id: inst.id, 'items.elementId': 'W', 'items.status': 'error' });
  inst = await latest(server, 'R11b');
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  assert.equal(inst.data.count, 1, 'counted once: ' + JSON.stringify(inst.data));
  await server.shutdown();
});

test('R12 a failed step read back by a new server and retried: once more, the case goes on once @spec:readback-retry', async () => {
  let fail = true, calls = 0;
  const services = { work: async () => { calls++; if (fail) throw new Error('down'); return {}; } };
  const { server, store, dir } = await run('R12', plain('R12'), {}, services);
  const { id } = await latest(server, 'R12');
  await server.shutdown();
  const { server: second } = await makeServer({ dir, store, services });
  fail = false;
  await second.engine.retry({ id, 'items.elementId': 'W', 'items.status': 'error' });
  const inst = await latest(second, 'R12');
  assert.equal(calls, 2);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await second.shutdown();
});

// ---- round 5: an escalation and an error leave the same step together; the escalation's handler runs beside the main
// flow (isInterrupting="false"), the error's interrupts the process. The same end every time.
const raceModel = (name, withError) => `${err('Er', 'E1')}<bpmn:escalation id="Esc" escalationCode="REVIEW" />
  <bpmn:process id="${name}" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="T" />
      <bpmn:intermediateThrowEvent id="Up"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:intermediateThrowEvent>
      ${withError ? '<bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>' : '<bpmn:endEvent id="Done" />'}
      ${flow('s1', 'SS', 'T')}${flow('s2', 'T', 'Up')}${flow('s3', 'T', withError ? 'Fail' : 'Done')}</bpmn:subProcess>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'E')}
    <bpmn:subProcess id="OnReview" triggeredByEvent="true"><bpmn:startEvent id="RS" isInterrupting="false"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:startEvent>
      <bpmn:task id="Review" /><bpmn:endEvent id="RE" />${flow('r1', 'RS', 'Review')}${flow('r2', 'Review', 'RE')}</bpmn:subProcess>
    <bpmn:subProcess id="OnError" triggeredByEvent="true"><bpmn:startEvent id="ES"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:startEvent>
      <bpmn:task id="Repair" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Repair')}${flow('e2', 'Repair', 'EE')}</bpmn:subProcess>
  </bpmn:process>`;

test('round 5 an escalation beside an error raised by a parallel branch: the same end every time @spec:escalation-race-error @never:escalation-race-error', async () => {
  for (const withError of [false, true]) {
    const name = withError ? 'RaceErr' : 'RaceEsc';
    const { server } = await run(name, raceModel(name, withError));
    const ends = new Set();
    for (let i = 0; i < 6; i++) {
      if (i) await server.engine.start(name, {});
      const started = await latest(server, name);
      await server.engine.invoke({ id: started.id, 'items.elementId': 'T' }, {});
      const inst = await latest(server, name);
      ends.add([inst.status, st(inst, 'Up'), st(inst, 'Review'), st(inst, 'Repair'), st(inst, 'E')].join('|'));
    }
    assert.equal(ends.size, 1, `${name}: one end, whatever the timing: ${[...ends].join(' / ')}`);
    const [end] = ends;
    // the escalation alone: the review beside the main flow, the case ends after both; with the error: the error's
    // handler interrupts the process, the case ends through it, not through the main flow
    assert.equal(end, withError ? 'end|cancelled||end|' : 'end|end|end||end', name);
    await server.shutdown();
  }
});

test('F06 a step whose end fails while it is cancelled (an end listener throws): the case stops there as failed, not ended @spec:node-end-failure @never:node-end-failure', async () => {
  const { server } = await run('F06', `<bpmn:process id="F06" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" />
    <bpmn:userTask id="A"><bpmn:extensionElements><camunda:executionListener event="end"><camunda:script scriptFormat="JavaScript">throw new Error('listener broke');</camunda:script></camunda:executionListener></bpmn:extensionElements></bpmn:userTask>
    <bpmn:userTask id="B" /><bpmn:endEvent id="Kill"><bpmn:terminateEventDefinition /></bpmn:endEvent><bpmn:endEvent id="E" />
    ${flow('f0', 'S', 'G')}${flow('f1', 'G', 'A')}${flow('f2', 'G', 'B')}${flow('f3', 'A', 'E')}${flow('f4', 'B', 'Kill')}</bpmn:process>`);
  let inst = await latest(server, 'F06');
  let thrown = null;
  try { await server.engine.invoke({ id: inst.id, 'items.elementId': 'B' }, {}); } catch (e) { thrown = e; }
  assert.match(thrown?.message ?? '', /listener broke/, 'the call fails with the reason');
  inst = await latest(server, 'F06');
  const a = items(inst, 'A')[0];
  assert.equal(a.status, 'error', summary(inst));
  assert.match(a.statusDetails?.error ?? '', /listener broke/);
  assert.notEqual(inst.status, 'end', 'not ended as if all went well: ' + summary(inst));
  await server.shutdown();
});
