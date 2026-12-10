// @features: input-output
// What a step's end does is done before the flow goes on (2026-12-05, the engine-semantics review): an output parameter is
// in the data before the next step reads it, with either script handler (with the sandbox, asynchronous, the gateway after
// it read the data before it); a cancellation's tokens, at any depth, are ended before the cancelling call returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import * as lib from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const summary = inst => inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const st = (inst, id) => inst.items.filter(i => i.elementId === id).map(i => i.status).join(',');

for (const handler of ['ScriptHandler', 'SandboxScriptHandler'])
  test(`an output parameter is in the data before the gateway after the task reads it (${handler}) @spec:output-before-gateway @never:output-before-gateway`, async () => {
    const dir = definitionsFolder();
    fs.writeFileSync(path.join(dir, 'Ordering Output.bpmn'), `${head}<bpmn:process id="OrderingOutput" isExecutable="true">
      <bpmn:startEvent id="S" />
      <bpmn:userTask id="A"><bpmn:extensionElements><camunda:inputOutput><camunda:outputParameter name="doubled">\${data.x * 2}</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:userTask>
      <bpmn:exclusiveGateway id="G" default="no" /><bpmn:userTask id="Yes" /><bpmn:userTask id="No" />
      ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'G')}${flow('yes', 'G', 'Yes', 'data.doubled == 8')}${flow('no', 'G', 'No')}
    </bpmn:process></bpmn:definitions>`);
    const { server } = await makeServer({ dir, extra: { scriptHandler: () => new lib[handler]() } });
    const { id } = await server.engine.start('Ordering Output', { x: 4 });
    await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
    const inst = await server.dataStore.findInstance({ id }, 'full');
    assert.equal(inst.data.doubled, 8);
    assert.equal(st(inst, 'Yes'), 'wait', 'the gateway read it: ' + summary(inst));
    assert.equal(inst.items.filter(i => i.elementId === 'No').length, 0, summary(inst));
    await server.shutdown();
  });

test('an interrupting event on a sub-process cancels everything in it, two levels down, before the case is saved @spec:sub-interrupt-nested @never:sub-interrupt-nested', async () => {
  const inner = id => `<bpmn:subProcess id="${id}"><bpmn:startEvent id="${id}S" /><bpmn:parallelGateway id="${id}G" /><bpmn:userTask id="${id}A" /><bpmn:userTask id="${id}B" />
    ${flow(id + 'f1', id + 'S', id + 'G')}${flow(id + 'f2', id + 'G', id + 'A')}${flow(id + 'f3', id + 'G', id + 'B')}</bpmn:subProcess>`;
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Ordering Cancel.bpmn'), `${head}<bpmn:message id="M" name="ordering-stop" />
  <bpmn:process id="OrderingCancel" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Outer"><bpmn:startEvent id="OS" /><bpmn:parallelGateway id="OG" />${inner('I1')}${inner('I2')}
      ${flow('o1', 'OS', 'OG')}${flow('o2', 'OG', 'I1')}${flow('o3', 'OG', 'I2')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="Stop" attachedToRef="Outer"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Stopped" />
    ${flow('f1', 'S', 'Outer')}${flow('f3', 'Stop', 'Stopped')}
  </bpmn:process></bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('Ordering Cancel', {});
  await server.engine.throwMessage('ordering-stop', {}, {});
  const inst = await server.dataStore.findInstance({ id }, 'full');
  for (const e of ['I1A', 'I1B', 'I2A', 'I2B', 'I1', 'I2', 'Outer']) assert.equal(st(inst, e), 'cancelled', e + ': ' + summary(inst));
  assert.deepEqual(inst.items.filter(i => i.status === 'wait').map(i => i.elementId), ['Stopped'], summary(inst));
  await server.shutdown();
});
