// @features: end-events, event-based-gateway
// A terminate end event ends everything of its own scope (BPMN 10.5.3, behaviours/Terminate.ts): in the process, the
// case; in a sub-process, that sub-process only: its other paths are cancelled, it completes, and the flow after it goes
// on, while the steps beside it go on waiting. It ended the whole case: the step beside the sub-process was cancelled
// and what came after it never ran. Found in the engine probe, 2026-12-07.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = (id, body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D_${id}" targetNamespace="t"><bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
const TERM = model('Term', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="P" /><bpmn:userTask id="Outer" /><bpmn:endEvent id="E1" /><bpmn:endEvent id="E2" />
  <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:parallelGateway id="SP" /><bpmn:userTask id="Inner" />
    <bpmn:endEvent id="ST"><bpmn:terminateEventDefinition /></bpmn:endEvent><bpmn:endEvent id="SE" />
    ${flow('s1', 'SS', 'SP')}${flow('s2', 'SP', 'Inner')}${flow('s3', 'SP', 'ST')}${flow('s4', 'Inner', 'SE')}</bpmn:subProcess>
  <bpmn:scriptTask id="AfterSub" scriptFormat="JavaScript"><bpmn:script>data.afterSub = true;</bpmn:script></bpmn:scriptTask>
  ${flow('f1', 'S', 'P')}${flow('f2', 'P', 'Outer')}${flow('f3', 'P', 'Sub')}${flow('f4', 'Outer', 'E1')}${flow('f5', 'Sub', 'AfterSub')}${flow('f6', 'AfterSub', 'E2')}`);
const TOP = model('Top', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="P" /><bpmn:userTask id="Wait" />
  <bpmn:endEvent id="T"><bpmn:terminateEventDefinition /></bpmn:endEvent><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'P')}${flow('f2', 'P', 'Wait')}${flow('f3', 'P', 'T')}${flow('f4', 'Wait', 'E')}`);

async function serverWith(models) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
  return (await makeServer({ dir })).server;
}
const st = (inst, el) => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');

test('a terminate end event in a sub-process ends that sub-process only: the flow after it goes on, the steps beside it wait @spec:terminate-subprocess @never:terminate-subprocess', async () => {
  const server = await serverWith({ Term: TERM });
  const { id } = await server.engine.start('Term', {});
  let inst = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(st(inst, 'Inner'), 'cancelled', 'its other path in the sub-process is cancelled');
  assert.equal(st(inst, 'Sub'), 'end', 'the sub-process completes');
  assert.equal(inst.data.afterSub, true, 'what comes after it runs');
  assert.equal(st(inst, 'Outer'), 'wait', 'the step beside it goes on waiting');
  assert.equal(inst.status, 'running');
  await server.engine.invoke({ id, 'items.elementId': 'Outer', 'items.status': 'wait' }, {});
  inst = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('a terminate end event in the process ends the case: what waits beside it is cancelled @spec:terminate-process @never:terminate-process', async () => {
  const server = await serverWith({ Top: TOP });
  const { id } = await server.engine.start('Top', {});
  const inst = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(inst.status, 'end');
  assert.notEqual(st(inst, 'Wait'), 'wait', 'nothing waits');
  await server.shutdown();
});
