// @features: sub-process
// A sub-process's data, as Camunda's (docs/design/roadmap-3.8.md, "To fix"): a sub-process run once writes to its
// parent's scope, so the process reads what it set; a multi-instance run keeps a scope of its own and reads the
// process's data through the scope chain; a reference by the sub-process's id (its scope until 3.8) still reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const ONCE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="D" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="SubSets" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:subProcess id="Sub"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing>
      <bpmn:startEvent id="SubStart"><bpmn:outgoing>s1</bpmn:outgoing></bpmn:startEvent>
      <bpmn:scriptTask id="Decide" scriptFormat="JavaScript"><bpmn:incoming>s1</bpmn:incoming><bpmn:outgoing>s2</bpmn:outgoing>
        <bpmn:script>data.approved = data.amount &lt; 100; data.seenTop = data.amount;</bpmn:script>
      </bpmn:scriptTask>
      <bpmn:endEvent id="SubEnd"><bpmn:incoming>s2</bpmn:incoming></bpmn:endEvent>
      <bpmn:sequenceFlow id="s1" sourceRef="SubStart" targetRef="Decide" />
      <bpmn:sequenceFlow id="s2" sourceRef="Decide" targetRef="SubEnd" />
    </bpmn:subProcess>
    <bpmn:exclusiveGateway id="G" default="toNo"><bpmn:incoming>f2</bpmn:incoming><bpmn:outgoing>toYes</bpmn:outgoing><bpmn:outgoing>toNo</bpmn:outgoing></bpmn:exclusiveGateway>
    <bpmn:userTask id="Yes"><bpmn:incoming>toYes</bpmn:incoming></bpmn:userTask>
    <bpmn:userTask id="No"><bpmn:incoming>toNo</bpmn:incoming></bpmn:userTask>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Sub" /><bpmn:sequenceFlow id="f2" sourceRef="Sub" targetRef="G" />
    <bpmn:sequenceFlow id="toYes" sourceRef="G" targetRef="Yes">
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">CONDITION</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="toNo" sourceRef="G" targetRef="No" />
  </bpmn:process>
</bpmn:definitions>`;

async function run(condition, data) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'SubSets.bpmn'), ONCE.replace('CONDITION', condition));
  const { server } = await makeServer({ dir });
  const execution = await server.engine.start('SubSets', data);
  const waiting = execution.instance.items.filter(i => i.status === 'wait').map(i => i.elementId);
  const result = { waiting, data: execution.instance.data };
  await server.shutdown();
  return result;
}

test('a sub-process run once sets the process\'s data: the gateway after it reads it (FEEL, by name)', async () => {
  const { waiting, data } = await run('=approved', { amount: 50 });
  assert.deepEqual(waiting, ['Yes']);
  assert.equal(data.approved, true, 'on the process, not under the sub-process');
  assert.equal(data.seenTop, 50, 'the sub-process read the process\'s amount');
  assert.equal(data.Sub, undefined, 'no scope of its own');
  assert.deepEqual((await run('=approved', { amount: 500 })).waiting, ['No']);
});

test('JavaScript reads it as data.approved', async () => {
  assert.deepEqual((await run('data.approved == true', { amount: 50 })).waiting, ['Yes']);
});

test('a reference by the sub-process\'s id, its scope until 3.8, still reads it (the scope chain)', async () => {
  assert.deepEqual((await run('data.Sub.approved == true', { amount: 50 })).waiting, ['Yes']);
  assert.deepEqual((await run('=Sub.approved', { amount: 50 })).waiting, ['Yes']);
  assert.deepEqual((await run('data.Sub.approved == true', { amount: 500 })).waiting, ['No']);
});

const MULTI = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    id="D" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="EachGreets" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:subProcess id="Each"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing>
      <bpmn:multiInstanceLoopCharacteristics isSequential="true" camunda:collection="$(data.people)" />
      <bpmn:startEvent id="EachStart"><bpmn:outgoing>s1</bpmn:outgoing></bpmn:startEvent>
      <bpmn:scriptTask id="Greet" scriptFormat="JavaScript"><bpmn:incoming>s1</bpmn:incoming><bpmn:outgoing>s2</bpmn:outgoing>
        <bpmn:script>data.greeting = data.salutation + ' ' + item.input?.name;</bpmn:script>
      </bpmn:scriptTask>
      <bpmn:endEvent id="EachEnd"><bpmn:incoming>s2</bpmn:incoming></bpmn:endEvent>
      <bpmn:sequenceFlow id="s1" sourceRef="EachStart" targetRef="Greet" />
      <bpmn:sequenceFlow id="s2" sourceRef="Greet" targetRef="EachEnd" />
    </bpmn:subProcess>
    <bpmn:endEvent id="E"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Each" /><bpmn:sequenceFlow id="f2" sourceRef="Each" targetRef="E" />
  </bpmn:process>
</bpmn:definitions>`;

test('a multi-instance run keeps its own scope and reads the process\'s data through the chain @spec:scope-chain-write @never:scope-chain-write', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'EachGreets.bpmn'), MULTI);
  const { server } = await makeServer({ dir });
  const execution = await server.engine.start('EachGreets', { salutation: 'Hello', people: [{ name: 'A' }, { name: 'B' }] });
  const data = execution.instance.data;
  const text = JSON.stringify(data.Each);
  assert.equal(execution.instance.status, 'end');
  assert.equal((text.match(/"greeting":"Hello /g) ?? []).length, 2, `each run its own greeting, reading the process's salutation: ${text}`);
  assert.equal(data.greeting, undefined, 'written in the run\'s scope, not the process\'s');
  assert.equal(data.salutation, 'Hello');
  await server.shutdown();
});
