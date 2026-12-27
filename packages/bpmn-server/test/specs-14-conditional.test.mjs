// @features: conditional-event
// Specs (docs/specs.yaml), verified: probing round 14, conditional events (elements/behaviours/Conditional.ts,
// Execution.checkConditions), chosen by coverage: the spec tests reached 55% of Conditional.ts. The rules are the
// design's (docs/design/conditional-events.md, "Tests") that no test verified yet, and what reading the code asked.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const cond = (expr, variable) => `<bpmn:conditionalEventDefinition${variable ? ` camunda:variableName="${variable}"` : ''}><bpmn:condition xsi:type="bpmn:tFormalExpression">${expr}</bpmn:condition></bpmn:conditionalEventDefinition>`;
const timer = (d = 'PT1H') => `<bpmn:timerEventDefinition><bpmn:timeDuration>${d}</bpmn:timeDuration></bpmn:timerEventDefinition>`;
const script = (id, text) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${text}</bpmn:script></bpmn:scriptTask>`;
const proc = (name, inner) => `<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process>`;
const FORCED = { forceTimersDelay: 150, precision: 50 };
const wait = ms => new Promise(r => setTimeout(r, ms));

function folder(name, body) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  return dir;
}
async function run(name, body, data = {}, options = {}) {
  const made = await makeServer({ dir: folder(name, body), ...options });
  const execution = await made.server.engine.start(name, data);
  return { ...made, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const update = (server, id, data) => server.engine.updateData({ id }, data);

// --------------------------------------------------------------------------------------- the variable filter in a run
test('C1 camunda:variableName in a loop\'s run watches the name the run reads, its own or the process\'s through the chain @spec:conditional-variable-scope @never:conditional-variable-scope', async () => {
  const { server, id } = await run('C1', proc('C1', `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Each"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.people}" camunda:elementVariable="who" />
      <bpmn:startEvent id="SS" /><bpmn:intermediateCatchEvent id="InStock">${cond('${data.stock > 0}', 'stock')}</bpmn:intermediateCatchEvent>
      <bpmn:userTask id="Pick" />${flow('s1', 'SS', 'InStock')}${flow('s2', 'InStock', 'Pick')}
    </bpmn:subProcess><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Each')}${flow('f2', 'Each', 'After')}`), { stock: 0, people: ['a', 'b'] });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'InStock'), 'wait,wait', summary(inst));
  await update(server, id, { stock: 5 });
  inst = await stored(server, id);
  assert.equal(st(inst, 'InStock'), 'end,end', 'the process\'s stock changed: each run\'s event checked again: ' + summary(inst));
  assert.equal(items(inst, 'Pick').length, 2, summary(inst));
  await server.shutdown();
});

// ------------------------------------------------------------------------------------------- an interrupting boundary
test('C2 an interrupting conditional boundary cancels its task and the task\'s timers @spec:conditional-boundary-timers @never:conditional-boundary-timers', async () => {
  const { server, id } = await run('C2', proc('C2', `<bpmn:startEvent id="S" /><bpmn:userTask id="Approve" />
    <bpmn:boundaryEvent id="Lapsed" attachedToRef="Approve">${cond('${data.lapsed === true}')}</bpmn:boundaryEvent>
    <bpmn:boundaryEvent id="Remind" attachedToRef="Approve" cancelActivity="false">${timer()}</bpmn:boundaryEvent>
    <bpmn:userTask id="Stop" /><bpmn:userTask id="Next" /><bpmn:userTask id="Chase" />
    ${flow('f1', 'S', 'Approve')}${flow('f2', 'Approve', 'Next')}${flow('f3', 'Lapsed', 'Stop')}${flow('f4', 'Remind', 'Chase')}`));
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Remind'), 'wait', summary(inst));
  await update(server, id, { lapsed: true });
  inst = await stored(server, id);
  assert.equal(st(inst, 'Approve'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Stop'), 'wait', summary(inst));
  assert.notEqual(st(inst, 'Remind'), 'wait', 'the task\'s timer is not left due: ' + summary(inst));
  assert.equal(items(inst, 'Next').length, 0, summary(inst));
  await server.shutdown();
});

// ------------------------------------------------------------------------------------------------------- a loop
test('C3 conditions that fire each other for ever are stopped after 10 rounds: the operation returns, the case saved @spec:conditional-loop-stopped @never:conditional-loop-stopped', async () => {
  const { server, id } = await run('C3', proc('C3', `<bpmn:startEvent id="S" /><bpmn:userTask id="A" />
    <bpmn:boundaryEvent id="OnA" attachedToRef="A" cancelActivity="false">${cond('${data.a === true}')}</bpmn:boundaryEvent>
    <bpmn:boundaryEvent id="OnB" attachedToRef="A" cancelActivity="false">${cond('${data.b === true}')}</bpmn:boundaryEvent>
    ${script('SetB', 'data.a = false; data.b = true;')}${script('SetA', 'data.b = false; data.a = true;')}<bpmn:endEvent id="E1" /><bpmn:endEvent id="E2" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'OnA', 'SetB')}${flow('f3', 'SetB', 'E1')}${flow('f4', 'OnB', 'SetA')}${flow('f5', 'SetA', 'E2')}`), { a: false, b: false });
  const outcome = await Promise.race([update(server, id, { a: true }).then(() => 'returned'), wait(20000).then(() => 'hung')]);
  assert.equal(outcome, 'returned');
  const inst = await stored(server, id);
  const fired = items(inst, 'SetA').length + items(inst, 'SetB').length;
  assert.ok(fired >= 2 && fired <= 22, `stopped, after some rounds (${fired}): ` + summary(inst));
  assert.equal(st(inst, 'A'), 'wait', 'the task still waits: ' + summary(inst));
  await server.shutdown();
});

// -------------------------------------------------------------------------------------------- other operations
const READY = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" />
    <bpmn:intermediateCatchEvent id="Ready">${cond('${data.ready === true}')}</bpmn:intermediateCatchEvent><bpmn:userTask id="Go" />
    ${'%TRIGGER%'}${script('Set', 'data.ready = true;')}<bpmn:userTask id="Other" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'Ready')}${flow('f3', 'Ready', 'Go')}${flow('f4', 'G', 'Trig')}${flow('f5', 'Trig', 'Set')}${flow('f6', 'Set', 'Other')}`);

test('C4 a timer\'s operation that makes a condition true fires it, in that operation @spec:conditional-any-operation', async () => {
  const body = READY('C4').replace('%TRIGGER%', `<bpmn:intermediateCatchEvent id="Trig">${timer('PT1S')}</bpmn:intermediateCatchEvent>`);
  const { server, id } = await run('C4', body, {}, { cron: true, timers: FORCED });
  await wait(1200);
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Other'), 'wait', 'the timer fired: ' + summary(inst));
  assert.equal(st(inst, 'Ready'), 'end', summary(inst));
  assert.equal(st(inst, 'Go'), 'wait', summary(inst));
  await server.shutdown();
});

test('C5 a message\'s operation that makes a condition true fires it, in that operation @spec:conditional-any-operation', async () => {
  const body = `<bpmn:message id="M" name="go" />` + READY('C5').replace('%TRIGGER%', `<bpmn:intermediateCatchEvent id="Trig"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent>`);
  const { server, id } = await run('C5', body);
  await server.engine.throwMessage('go', {}, { id });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Other'), 'wait', summary(inst));
  assert.equal(st(inst, 'Ready'), 'end', summary(inst));
  assert.equal(st(inst, 'Go'), 'wait', summary(inst));
  await server.shutdown();
});

// ------------------------------------------------------------------------------------------ an event sub-process's scope
const INNER = name => proc(name, `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sp"><bpmn:startEvent id="SS" /><bpmn:userTask id="In" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'In')}${flow('s2', 'In', 'SE')}
      <bpmn:subProcess id="OnCancel" triggeredByEvent="true"><bpmn:startEvent id="CS">${cond('${data.cancel === true}')}</bpmn:startEvent>
        <bpmn:userTask id="Undo" />${flow('c1', 'CS', 'Undo')}</bpmn:subProcess>
    </bpmn:subProcess><bpmn:userTask id="Out" />
    ${flow('f1', 'S', 'Sp')}${flow('f2', 'Sp', 'Out')}`);

test('C6 a conditional event sub-process in a sub-process starts while the sub-process runs, and not after it @spec:conditional-event-subprocess-scope @never:conditional-event-subprocess-scope', async () => {
  const inside = await run('C6', INNER('C6'));
  await update(inside.server, inside.id, { cancel: true });
  let inst = await stored(inside.server, inside.id);
  assert.equal(st(inst, 'Undo'), 'wait', 'inside: it starts: ' + summary(inst));
  await inside.server.shutdown();

  const after = await run('C6', INNER('C6'));
  await after.server.engine.invoke({ id: after.id, 'items.elementId': 'In', 'items.status': 'wait' }, {});
  inst = await stored(after.server, after.id);
  assert.equal(st(inst, 'Out'), 'wait', summary(inst));
  await update(after.server, after.id, { cancel: true });
  inst = await stored(after.server, after.id);
  assert.equal(items(inst, 'Undo').length, 0, 'the sub-process is done: nothing starts: ' + summary(inst));
  await after.server.shutdown();
});

// --------------------------------------------------------------------------------------- durability: read back, at once
const BUDGET = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="Work" />
    <bpmn:boundaryEvent id="Over" attachedToRef="Work" cancelActivity="false">${cond('${data.spent > 100}')}</bpmn:boundaryEvent>
    ${script('Tell', 'data.told = (data.told || 0) + 1;')}<bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Work')}${flow('f2', 'Over', 'Tell')}${flow('f3', 'Tell', 'E')}`);

test('C7 a non-interrupting conditional boundary, read back by another server: still true fires nothing; false then true fires once @spec:conditional-read-back @never:conditional-read-back', async () => {
  const first = await run('C7', BUDGET('C7'), { spent: 0 });
  await update(first.server, first.id, { spent: 150 });
  assert.equal((await stored(first.server, first.id)).data.told, 1);
  await first.server.shutdown();
  const { server } = await makeServer({ dir: folder('C7', BUDGET('C7')), store: first.store });
  await update(server, first.id, { spent: 160 });
  let inst = await stored(server, first.id);
  assert.equal(inst.data.told, 1, 'it stayed true: nothing more: ' + summary(inst));
  await update(server, first.id, { spent: 50 });
  await update(server, first.id, { spent: 200 });
  inst = await stored(server, first.id);
  assert.equal(inst.data.told, 2, 'false, then true again: once more: ' + summary(inst));
  await server.shutdown();
});

test('C8 two servers make one condition true at once: it fires once @spec:conditional-at-once @never:conditional-at-once', async () => {
  const name = 'C8';
  const body = proc(name, `<bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="Available">${cond('${data.stock > 0}')}</bpmn:intermediateCatchEvent>
    <bpmn:userTask id="Ship" />${flow('f1', 'S', 'Available')}${flow('f2', 'Available', 'Ship')}`);
  const first = await run(name, body, { stock: 0 });
  const second = await makeServer({ dir: folder(name, body), store: first.store });
  const results = await Promise.allSettled([update(first.server, first.id, { stock: 3 }), update(second.server, first.id, { stock: 4 })]);
  const inst = await stored(first.server, first.id);
  const why = `${summary(inst)} | ${results.map(r => r.status + (r.reason ? ': ' + r.reason.message : '')).join(' ; ')}`;
  assert.equal(items(inst, 'Ship').length, 1, why);
  assert.equal(st(inst, 'Available'), 'end', why);
  await first.server.shutdown();
  await second.server.shutdown();
});

// ---------------------------------------------------------- a condition already true (decided 2026-12-22: kept, as Camunda 7)
test('C9 an intermediate conditional event whose condition is already true when it is reached passes at once @spec:conditional-already-true @never:conditional-already-true', async () => {
  const { server, id } = await run('C9', proc('C9', `<bpmn:startEvent id="S" />
    <bpmn:intermediateCatchEvent id="Paid">${cond('${data.paid === true}')}</bpmn:intermediateCatchEvent>
    <bpmn:userTask id="Ship" />${flow('f1', 'S', 'Paid')}${flow('f2', 'Paid', 'Ship')}`), { paid: true });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Paid'), 'end', 'already true: it does not wait for a change: ' + summary(inst));
  assert.equal(st(inst, 'Ship'), 'wait', summary(inst));
  await server.shutdown();
});

test('C10 an interrupting conditional boundary whose condition is already true when its task starts fires at once: the task cancelled @spec:conditional-already-true @never:conditional-already-true', async () => {
  const { server, id } = await run('C10', proc('C10', `<bpmn:startEvent id="S" /><bpmn:userTask id="Approve" />
    <bpmn:boundaryEvent id="Lapsed" attachedToRef="Approve">${cond('${data.lapsed === true}')}</bpmn:boundaryEvent>
    <bpmn:userTask id="Stop" /><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'Approve')}${flow('f2', 'Approve', 'Next')}${flow('f3', 'Lapsed', 'Stop')}`), { lapsed: true });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Approve'), 'cancelled', 'already true as the task starts: it fires in the same operation: ' + summary(inst));
  assert.equal(st(inst, 'Stop'), 'wait', summary(inst));
  assert.equal(items(inst, 'Next').length, 0, summary(inst));
  await server.shutdown();
});

test('C11 a non-interrupting conditional boundary whose condition is already true when its task starts does not fire until it has been false and becomes true @spec:conditional-already-true', async () => {
  const { server, id } = await run('C11', proc('C11', `<bpmn:startEvent id="S" /><bpmn:userTask id="Work" />
    <bpmn:boundaryEvent id="Over" attachedToRef="Work" cancelActivity="false">${cond('${data.cost > 100}')}</bpmn:boundaryEvent>
    <bpmn:userTask id="Tell" /><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'Work')}${flow('f2', 'Work', 'Next')}${flow('f3', 'Over', 'Tell')}`), { cost: 150 });
  let inst = await stored(server, id);
  assert.equal(items(inst, 'Tell').length, 0, 'true as the task starts is not a change: ' + summary(inst));
  assert.equal(st(inst, 'Work'), 'wait', summary(inst));
  await update(server, id, { cost: 50 });
  await update(server, id, { cost: 200 });
  inst = await stored(server, id);
  assert.equal(items(inst, 'Tell').length, 1, 'false, then true: it fires once: ' + summary(inst));
  assert.equal(st(inst, 'Work'), 'wait', summary(inst));
  await server.shutdown();
});
