// @features: start-invoke, restart-rewind, errors-escalations, start-events
// Specs (docs/specs.yaml), verified: probing round 17, the engine's operations on a case that exists (server/Engine.ts),
// chosen by coverage: raiseError, restart and startEvent had no spec reaching them (raiseError, no test at all).
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const proc = (name, inner, extra = '') => `${extra}<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process>`;

async function run(name, body, data = {}, options = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir });
  const execution = await made.server.engine.start(name, data, null, null, options);
  return { ...made, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const itemOf = (inst, id) => items(inst, id).at(-1);

// a task with a boundary error event catching E1
const CAUGHT = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="Work" />
  <bpmn:boundaryEvent id="B" attachedToRef="Work"><bpmn:errorEventDefinition errorRef="Err1" /></bpmn:boundaryEvent>
  <bpmn:userTask id="Handle" /><bpmn:endEvent id="E" /><bpmn:endEvent id="EB" />
  ${flow('f1', 'S', 'Work')}${flow('f2', 'Work', 'E')}${flow('f3', 'B', 'Handle')}${flow('f4', 'Handle', 'EB')}`,
  `<bpmn:error id="Err1" errorCode="E1" />`);

test('O1 an error raised at a waiting task (engine.raiseError) is caught by its boundary event: the task cancelled, the boundary\'s way taken @spec:raise-error-caught @never:raise-error-caught', async () => {
  const { server, id } = await run('O1', CAUGHT('O1'));
  let inst = await stored(server, id);
  await server.engine.raiseError({ 'items.id': itemOf(inst, 'Work').id }, 'E1');
  inst = await stored(server, id);
  assert.equal(st(inst, 'Work'), 'end', summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(items(inst, 'E').length, 0, 'not the task\'s own way: ' + summary(inst));
  await server.shutdown();
});

test('O2 an error raised at a waiting task that nothing catches: the task `error` with its code, the case stopped there @spec:raise-error-uncaught @never:raise-error-uncaught', async () => {
  const { server, id } = await run('O2', CAUGHT('O2'));
  let inst = await stored(server, id);
  await assert.rejects(() => server.engine.raiseError({ 'items.id': itemOf(inst, 'Work').id }, 'OTHER'), /OTHER/);
  inst = await stored(server, id);
  assert.equal(st(inst, 'Work'), 'error', summary(inst));
  assert.equal(itemOf(inst, 'Work').statusDetails?.bpmnError, 'OTHER', summary(inst));
  assert.equal(items(inst, 'Handle').length + items(inst, 'E').length, 0, summary(inst));
  assert.notEqual(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('O3 an error is raised only at a waiting item: at a done one it is refused, the case unchanged @spec:raise-error-waiting @never:raise-error-waiting', async () => {
  const { server, id } = await run('O3', CAUGHT('O3'));
  let inst = await stored(server, id);
  const work = itemOf(inst, 'Work').id;
  await server.engine.invoke({ 'items.id': work }, {});
  await assert.rejects(() => server.engine.raiseError({ 'items.id': work }, 'E1'), /not waiting/);
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  assert.equal(items(inst, 'Handle').length, 0, summary(inst));
  await server.shutdown();
});

// engine.restart goes back to a save point (docs/docs/advanced.md): the case keeps them (flags.savePoints)
const SAVED = { flags: { savePoints: true } };
const TWO = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'B')}${flow('f3', 'B', 'E')}`);

test('O4 a case that ended restarted at its last task (engine.restart): back to wait at it, from its save point, with the data given; done, it ends again @spec:engine-restart', async () => {
  const { server, id } = await run('O4', TWO('O4'), {}, SAVED);
  let inst = await stored(server, id);
  await server.engine.invoke({ 'items.id': itemOf(inst, 'A').id }, {});
  inst = await stored(server, id);
  const b = itemOf(inst, 'B').id;
  await server.engine.invoke({ 'items.id': b }, { round: 1 });
  inst = await stored(server, id);
  assert.equal(inst.status, 'end');
  await server.engine.restart({ 'items.id': b }, { round: 2 }, null);
  inst = await stored(server, id);
  assert.equal(inst.data.round, 2, summary(inst));
  assert.equal(inst.status, 'running', summary(inst));
  assert.equal(st(inst, 'B'), 'wait', 'as it was at its save point: ' + summary(inst));
  assert.equal(items(inst, 'E').length, 0, 'what came after it is gone with the save point: ' + summary(inst));
  await server.engine.invoke({ 'items.id': itemOf(inst, 'B').id }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  assert.equal(items(inst, 'E').length, 1, summary(inst));
  await server.shutdown();
});

test('O5 a case that has not ended is not restarted: refused, the case unchanged @spec:engine-restart @never:engine-restart', async () => {
  const { server, id } = await run('O5', TWO('O5'), {}, SAVED);
  let inst = await stored(server, id);
  await assert.rejects(() => server.engine.restart({ 'items.id': itemOf(inst, 'A').id }, {}, null), /end status/);
  inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(items(inst, 'B').length, 0, summary(inst));
  await server.shutdown();
});

test('O6 a restart at a task the case has gone past (not its token\'s last): back to wait there, what came after it gone @spec:engine-restart', async () => {
  const { server, id } = await run('O6', TWO('O6'), {}, SAVED);
  let inst = await stored(server, id);
  const a = itemOf(inst, 'A').id;
  await server.engine.invoke({ 'items.id': a }, {});
  inst = await stored(server, id);
  await server.engine.invoke({ 'items.id': itemOf(inst, 'B').id }, {});
  await server.engine.restart({ 'items.id': a }, {}, null);
  inst = await stored(server, id);
  assert.equal(inst.status, 'running', summary(inst));
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(items(inst, 'B').length, 0, summary(inst));
  await server.shutdown();
});

// a second start event of the process, started on a running case
const SECOND = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:endEvent id="E" />
  <bpmn:startEvent id="S2" /><bpmn:userTask id="Extra" /><bpmn:endEvent id="E2" />
  ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'E')}${flow('f3', 'S2', 'Extra')}${flow('f4', 'Extra', 'E2')}`);

test('O4b without save points a restart is refused, saying so @spec:engine-restart', async () => {
  const { server, id } = await run('O4b', TWO('O4b'));
  let inst = await stored(server, id);
  await server.engine.invoke({ 'items.id': itemOf(inst, 'A').id }, {});
  inst = await stored(server, id);
  const b = itemOf(inst, 'B').id;
  await server.engine.invoke({ 'items.id': b }, {});
  await assert.rejects(() => server.engine.restart({ 'items.id': b }, {}, null), /No savePoint/);
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('O7 a start event of a running case started (engine.startEvent): its way runs beside the first, with the data given; the case ends when both have @spec:engine-start-event', async () => {
  const { server, id } = await run('O7', SECOND('O7'));
  await server.engine.startEvent(id, 'S2', { extra: true });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Extra'), 'wait', summary(inst));
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(inst.data.extra, true);
  await server.engine.invoke({ 'items.id': itemOf(inst, 'A').id }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'running', 'Extra still waits: ' + summary(inst));
  await server.engine.invoke({ 'items.id': itemOf(inst, 'Extra').id }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('O8 engine.startEvent refuses the start event the case started at, an element that is no start, and a case that ended @spec:engine-start-event @never:engine-start-event', async () => {
  const { server, id } = await run('O8', SECOND('O8'));
  await assert.rejects(() => server.engine.startEvent(id, 'S', {}), /not valid/);
  await assert.rejects(() => server.engine.startEvent(id, 'E', {}), /not valid/);
  let inst = await stored(server, id);
  assert.equal(inst.items.length, 3, 'nothing started (S, f1, A): ' + summary(inst));
  await server.engine.invoke({ 'items.id': itemOf(inst, 'A').id }, {});
  await assert.rejects(() => server.engine.startEvent(id, 'S2', {}), /completed/);
  inst = await stored(server, id);
  assert.equal(items(inst, 'Extra').length, 0, summary(inst));
  await server.shutdown();
});

test('O9 engine.startEvent naming an event the case waits at: its token goes on, and reaching the end the case ends (it failed: end() had no process) @spec:engine-start-event-waiting @never:engine-start-event-waiting', async () => {
  const body = proc('O9', `<bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="Wait"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'Wait')}${flow('f2', 'Wait', 'E')}`, `<bpmn:message id="M" name="go" />`);
  const { server, id } = await run('O9', body);
  // the case waits at its catch event; startEvent names it: the waiting token goes on, to the end
  await server.engine.startEvent(id, 'Wait', {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'E'), 'end', summary(inst));
  assert.equal(inst.status, 'end', 'its last token ended: ' + summary(inst));
  await server.shutdown();
});
