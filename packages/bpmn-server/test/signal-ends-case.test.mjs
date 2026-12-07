// @features: messages-signals
// A signal one branch throws, caught by a boundary event on another branch's waiting task: that branch is interrupted
// and goes on to its end. When it is the last to end, the case ends. Found writing the catalog's Product Recall (Quality
// announces a recall while the warehouse ships, 2026-12-06): every token ended and the case stayed "running", as the end
// of the boundary branch settled after the invoke had checked whether the case was done.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const RECALL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">
<bpmn:signal id="Sig" name="recall" />
<bpmn:process id="Recall" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Investigate" /><bpmn:userTask id="Ship" />
  <bpmn:exclusiveGateway id="Needed" default="toCleared" />
  <bpmn:intermediateThrowEvent id="Announce"><bpmn:signalEventDefinition signalRef="Sig" /></bpmn:intermediateThrowEvent>
  <bpmn:boundaryEvent id="Stop" attachedToRef="Ship"><bpmn:signalEventDefinition signalRef="Sig" /></bpmn:boundaryEvent>
  <bpmn:scriptTask id="Hold" scriptFormat="JavaScript"><bpmn:script>data.held = true;</bpmn:script></bpmn:scriptTask>
  <bpmn:endEvent id="Recalled" /><bpmn:endEvent id="Cleared" /><bpmn:endEvent id="Shipped" /><bpmn:endEvent id="Held" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Investigate')}${flow('f3', 'Split', 'Ship')}${flow('f4', 'Investigate', 'Needed')}
  ${flow('toAnnounce', 'Needed', 'Announce', '${data.recall == true}')}${flow('toCleared', 'Needed', 'Cleared')}${flow('f6', 'Announce', 'Recalled')}
  ${flow('f7', 'Ship', 'Shipped')}${flow('f8', 'Stop', 'Hold')}${flow('f9', 'Hold', 'Held')}
</bpmn:process></bpmn:definitions>`;

test('a signal thrown on one branch interrupts the other; the last branch ends: the case ends @spec:signal-interrupts-branch @never:signal-interrupts-branch', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Recall.bpmn'), RECALL);
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('Recall', {});
  await server.engine.invoke({ id, 'items.elementId': 'Investigate' }, { recall: true });
  const inst = await server.dataStore.findInstance({ id }, 'full');
  const st = el => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');
  assert.equal(st('Ship'), 'cancelled');
  assert.equal(st('Held'), 'end');
  assert.equal(st('Shipped'), '');
  assert.equal(inst.status, 'end', 'every branch ended: the case ends');
  await server.shutdown();
});

test('no recall: the shipping branch still waits, the case runs on @spec:signal-interrupts-branch', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Recall.bpmn'), RECALL);
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('Recall', {});
  await server.engine.invoke({ id, 'items.elementId': 'Investigate' }, { recall: false });
  const inst = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(inst.status, 'running');
  assert.equal(inst.items.find(i => i.elementId === 'Ship').status, 'wait');
  await server.shutdown();
});
