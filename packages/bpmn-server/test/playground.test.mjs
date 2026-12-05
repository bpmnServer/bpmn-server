// @features: playground
// The Playground (3.9): an expression or a script evaluated on a copy of some data, a case's or an item's; nothing is
// applied, a service is not called, a script that does not end is stopped.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateInPlayground } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const data = { employee: 'Priya Shah', days: 8, eligible: true };

test('a JavaScript expression on given data: its value, the names it could read', async () => {
  const r = await evaluateInPlayground({ expression: "data.days > 5 ? 'HR' : 'manager'", data });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.value, 'HR');
  assert.equal(r.language, 'javascript');
  assert.deepEqual(r.names, ['employee', 'days', 'eligible']);
  assert.equal(r.place, 'data');
});

test('FEEL: by its language, or a leading =; its names by themselves', async () => {
  assert.equal((await evaluateInPlayground({ expression: 'days > 5 and eligible', language: 'feel', data })).value, true);
  const r = await evaluateInPlayground({ expression: '=if days > 10 then "HR" else "manager"', data });
  assert.equal(r.language, 'feel');
  assert.equal(r.value, 'manager');
  const s = await evaluateInPlayground({ expression: 'x := 1', language: 'feel', kind: 'script', data });
  assert.equal(s.ok, false);
  assert.match(s.error, /FEEL has expressions, not scripts/);
});

test('a script: what it would change, not applied', async () => {
  const given = structuredClone(data);
  const r = await evaluateInPlayground({ expression: "data.days = data.days + 1; data.note = 'checked'; delete data.eligible;", kind: 'script', data: given });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changes, [
    { name: 'days', before: 8, after: 9 },
    { name: 'eligible', before: true, after: undefined },
    { name: 'note', before: undefined, after: 'checked' },
  ]);
  assert.deepEqual(given, data, 'the data given is unchanged');
});

test('isolated: a service is not called, there is no Node.js, a script that does not end is stopped', async () => {
  const called = await evaluateInPlayground({ expression: 'appServices.sendMail({ to: "x" })', data });
  assert.equal(called.ok, true, called.error);
  assert.deepEqual(called.servicesNotCalled, ['appServices.sendMail']);
  const node = await evaluateInPlayground({ expression: 'typeof process + typeof require', data });
  assert.equal(node.value, 'undefinedundefined');
  const loop = await evaluateInPlayground({ expression: 'while (true) {}', kind: 'script', data, timeLimit: 100 });
  assert.equal(loop.ok, false);
  assert.match(loop.error, /time|interrupted/i);
  const bad = await evaluateInPlayground({ expression: 'data.days >', data });
  assert.equal(bad.ok, false);
});

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="x">
  <bpmn:process id="Each" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:subProcess id="Per"><bpmn:incoming>f1</bpmn:incoming>
      <bpmn:multiInstanceLoopCharacteristics camunda:collection="$(data.people)" />
      <bpmn:startEvent id="PS"><bpmn:outgoing>g1</bpmn:outgoing></bpmn:startEvent>
      <bpmn:scriptTask id="Set"><bpmn:incoming>g1</bpmn:incoming><bpmn:outgoing>g2</bpmn:outgoing><bpmn:script>data.mine = 'run ' + item.itemKey;</bpmn:script></bpmn:scriptTask>
      <bpmn:userTask id="Ask"><bpmn:incoming>g2</bpmn:incoming></bpmn:userTask>
      <bpmn:sequenceFlow id="g1" sourceRef="PS" targetRef="Set" /><bpmn:sequenceFlow id="g2" sourceRef="Set" targetRef="Ask" />
    </bpmn:subProcess>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Per" />
  </bpmn:process>
</bpmn:definitions>`;

test('a case and one of its items: the item\'s scope and the ones above it; the case is not changed', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Each.bpmn'), MODEL);
  const { server } = await makeServer({ dir });
  const run = await server.engine.start('Each', { salutation: 'Hello', people: ['A', 'B'] });
  const instance = await server.dataStore.findInstance({ id: run.id }, 'full');
  const ask = instance.items.find(i => i.elementId === 'Ask' && i.status === 'wait');

  const onCase = await evaluateInPlayground({ expression: 'data.salutation', instance });
  assert.equal(onCase.value, 'Hello');
  assert.equal(onCase.place, `case ${run.id}`);

  const onItem = await evaluateInPlayground({ expression: "data.salutation + ', ' + data.mine", instance, itemId: ask.id });
  assert.equal(onItem.ok, true, onItem.error);
  assert.match(onItem.value, /^Hello, run /, 'its own scope (mine) and the process\'s (salutation)');
  assert.match(onItem.place, /^item Ask of case .* \(scope Per\./);

  const script = await evaluateInPlayground({ expression: 'data.salutation = "Hi"', kind: 'script', instance, itemId: ask.id });
  assert.deepEqual(script.changes, [{ name: 'salutation', before: 'Hello', after: 'Hi' }]);
  const again = await server.dataStore.findInstance({ id: run.id }, 'full');
  assert.equal(again.data.salutation, 'Hello', 'the case is not changed');
  assert.equal(instance.data.salutation, 'Hello', 'nor the copy read');

  assert.equal((await evaluateInPlayground({ expression: '1', instance, itemId: 'nope' })).ok, false);
  await server.shutdown();
});

test('statements asked as an expression run as a script, and say so (if, several statements)', async () => {
  const no = await evaluateInPlayground({ expression: 'if (5+3 > 22 )\ndata.testing="OK";', data: { a: 1 } });
  assert.equal(no.ok, true, no.error);
  assert.equal(no.kind, 'script');
  assert.equal(no.asScript, true);
  assert.deepEqual(no.changes, [], 'its condition does not hold: nothing would change');
  const yes = await evaluateInPlayground({ expression: 'if (5+3 < 22 )\ndata.testing="OK";', data: { a: 1 } });
  assert.deepEqual(yes.changes, [{ name: 'testing', before: undefined, after: 'OK' }]);
  const expr = await evaluateInPlayground({ expression: 'data.a + 1', data: { a: 1 } });
  assert.equal(expr.kind, 'expression'); assert.equal(expr.asScript, undefined); assert.equal(expr.value, 2);
});
