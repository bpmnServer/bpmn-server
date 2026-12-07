// @features: transaction
// Compensation outside a transaction (behaviours/TransEvents.ts, BPMN 10.5.6): a compensate throw event that names an
// activity compensates that activity's completed runs; one that names none compensates every completed activity of its
// own scope that has a compensation handler, the latest done first; then the throw goes on. Only a transaction was
// compensated before: a throw naming another activity did nothing, one naming none threw a TypeError (caught and only
// printed); and the compensation boundary event interrupted, so the throw was cancelled and the case never reached its
// end. Found in the engine probe, 2026-12-07.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const step = (id, script) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${script}</bpmn:script></bpmn:scriptTask>`;
const handler = (task, undo) => `<bpmn:boundaryEvent id="${task}Comp" attachedToRef="${task}"><bpmn:compensateEventDefinition /></bpmn:boundaryEvent>
  <bpmn:scriptTask id="${undo}" isForCompensation="true" scriptFormat="JavaScript"><bpmn:script>data.undone = [...(data.undone ?? []), '${task}'];</bpmn:script></bpmn:scriptTask>
  <bpmn:association id="${task}A" associationDirection="One" sourceRef="${task}Comp" targetRef="${undo}" />`;
const model = (throwDef) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:process id="Trip" isExecutable="true">
  <bpmn:startEvent id="S" />${step('Flight', 'data.flight = true;')}${step('Hotel', 'data.hotel = true;')}${step('Note', 'data.note = true;')}
  ${handler('Flight', 'CancelFlight')}${handler('Hotel', 'CancelHotel')}
  <bpmn:intermediateThrowEvent id="Undo"><bpmn:compensateEventDefinition ${throwDef} /></bpmn:intermediateThrowEvent>
  <bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Flight')}${flow('f2', 'Flight', 'Hotel')}${flow('f3', 'Hotel', 'Note')}${flow('f4', 'Note', 'Undo')}${flow('f5', 'Undo', 'E')}
</bpmn:process></bpmn:definitions>`;

async function run(throwDef) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Trip.bpmn'), model(throwDef));
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('Trip', {});
  const inst = await server.dataStore.findInstance({ id }, 'full');
  await server.shutdown();
  return inst;
}
const st = (inst, el) => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');

test('a compensate throw naming no activity compensates every completed one of its scope, the latest first, and goes on @spec:compensate-scope @never:compensate-scope', async () => {
  const inst = await run('');
  assert.deepEqual(inst.data.undone, ['Hotel', 'Flight'], 'both, the latest done first');
  assert.equal(st(inst, 'Undo'), 'end', 'the throw is not cancelled');
  assert.equal(st(inst, 'E'), 'end');
  assert.equal(inst.status, 'end');
});

test('a compensate throw naming an activity compensates that one only @spec:compensate-activity @never:compensate-activity', async () => {
  const inst = await run('activityRef="Flight"');
  assert.deepEqual(inst.data.undone, ['Flight']);
  assert.equal(st(inst, 'CancelHotel'), '', 'the hotel is kept');
  assert.equal(st(inst, 'E'), 'end');
  assert.equal(inst.status, 'end');
});

test('a compensate throw with nothing to compensate says so, and goes on @spec:compensate-nothing', async () => {
  const inst = await run('activityRef="Note"');
  assert.equal(inst.data.undone, undefined);
  assert.equal(st(inst, 'E'), 'end');
});
