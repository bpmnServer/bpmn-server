// @features: listeners
// Discussion #313: a boundary event's end listener runs when it fires, not when it is cancelled; a sequence flow's
// `take` listener runs as it is taken; an error end event nothing catches fails the step, as a task's uncaught BPMN
// error does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const NS = 'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"';
const listener = (event, script) => `<camunda:executionListener event="${event}"><camunda:script scriptFormat="JavaScript">${script}</camunda:script></camunda:executionListener>`;

const MODELS = {
  // Start → (take listener) → Task, a timer on Task with start and end listeners → Late
  Boundary: `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NS} id="D1" targetNamespace="t"><bpmn:process id="Boundary" isExecutable="true">
  <bpmn:startEvent id="Start"/>
  <bpmn:sequenceFlow id="f_take" sourceRef="Start" targetRef="Task"><bpmn:extensionElements>${listener('take', 'item.data.flowTakeRan = (item.data.flowTakeRan || 0) + 1;')}</bpmn:extensionElements></bpmn:sequenceFlow>
  <bpmn:userTask id="Task"/>
  <bpmn:boundaryEvent id="Timer" attachedToRef="Task"><bpmn:extensionElements>${listener('start', 'item.data.timerStartRan = true;')}${listener('end', 'item.data.timerEndRan = (item.data.timerEndRan || 0) + 1; item.data.timerEndStatus = item.status;')}</bpmn:extensionElements>
    <bpmn:timerEventDefinition><bpmn:timeDuration>P1D</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
  <bpmn:sequenceFlow id="f2" sourceRef="Task" targetRef="Done"/><bpmn:endEvent id="Done"/>
  <bpmn:sequenceFlow id="f3" sourceRef="Timer" targetRef="Late"/><bpmn:endEvent id="Late"/>
</bpmn:process></bpmn:definitions>`,
  // Start → Gate: ok → Done; else → an error end event nothing catches
  ErrorEnd: `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NS} id="D2" targetNamespace="t"><bpmn:error id="Bad" errorCode="BAD"/><bpmn:process id="ErrorEnd" isExecutable="true">
  <bpmn:startEvent id="Start"/><bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Gate"/>
  <bpmn:exclusiveGateway id="Gate" default="toFail"/>
  <bpmn:sequenceFlow id="toDone" sourceRef="Gate" targetRef="Done"><bpmn:conditionExpression>data.ok == true</bpmn:conditionExpression></bpmn:sequenceFlow>
  <bpmn:sequenceFlow id="toFail" sourceRef="Gate" targetRef="Fail"/>
  <bpmn:endEvent id="Done"/>
  <bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Bad"/></bpmn:endEvent>
</bpmn:process></bpmn:definitions>`,
  // Start → Pick: one way to Join (parallel, two flows in) directly, the other through Review first
  Bypass: `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NS} id="D3" targetNamespace="t"><bpmn:process id="Bypass" isExecutable="true">
  <bpmn:startEvent id="Start"/><bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Pick"/>
  <bpmn:exclusiveGateway id="Pick" default="direct"/>
  <bpmn:sequenceFlow id="direct" sourceRef="Pick" targetRef="Join"/>
  <bpmn:sequenceFlow id="viaReview" sourceRef="Pick" targetRef="Review"><bpmn:conditionExpression>data.review == true</bpmn:conditionExpression></bpmn:sequenceFlow>
  <bpmn:userTask id="Review"/><bpmn:sequenceFlow id="f2" sourceRef="Review" targetRef="Join"/>
  <bpmn:parallelGateway id="Join" name="Both"/><bpmn:sequenceFlow id="f3" sourceRef="Join" targetRef="End"/><bpmn:endEvent id="End"/>
</bpmn:process></bpmn:definitions>`,
};

const dir = definitionsFolder();
for (const [name, xml] of Object.entries(MODELS)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
const { server } = await makeServer({ dir });
test.after(() => server.shutdown());
const one = (instance, id) => instance.items.find(i => i.elementId === id);

test('a boundary timer that fires runs its end listener, once @spec:boundary-end-listener', async () => {
  const started = await server.engine.start('Boundary', {});
  assert.equal(started.instance.data.timerStartRan, true);
  const fired = await server.engine.invoke({ id: started.id, 'items.elementId': 'Timer' }, {});
  assert.equal(fired.instance.data.timerEndRan, 1, 'its end listener ran as it fired');
  assert.equal(fired.instance.data.timerEndStatus, 'end');
  assert.equal(one(fired.instance, 'Timer').status, 'end');
  assert.equal(one(fired.instance, 'Task').status, 'cancelled');
  assert.equal(one(fired.instance, 'Late').status, 'end');
});

test('a boundary timer cancelled because its task ended first does not run its end listener @never:boundary-end-listener', async () => {
  const started = await server.engine.start('Boundary', {});
  const done = await server.engine.invoke({ id: started.id, 'items.elementId': 'Task' }, {});
  assert.equal(one(done.instance, 'Timer').status, 'cancelled');
  assert.equal(done.instance.data.timerEndRan, undefined, 'it never happened');
  assert.equal(done.instance.status, 'end');
});

test('a sequence flow\'s take listener runs as the flow is taken, once @spec:flow-take-listener @never:flow-take-listener', async () => {
  const started = await server.engine.start('Boundary', {});
  assert.equal(started.instance.data.flowTakeRan, 1);
});

test('an error end event nothing catches fails the step, retriable; the case is not ended @spec:error-end-uncaught @never:error-end-uncaught', async () => {
  await assert.rejects(server.engine.start('ErrorEnd', {}), /BPMN error BAD/);
  const [instance] = await server.dataStore.findInstances({ name: 'ErrorEnd' }, 'full');
  assert.notEqual(instance.status, 'end', 'not ended as if done');
  const fail = one(instance, 'Fail');
  assert.equal(fail.status, 'error');
  assert.equal(fail.statusDetails?.bpmnError, 'BAD');
});

test('stuckJoins lists the running instances held at a join nothing can reach any more, and only those', async () => {
  const stuck = (await server.engine.start('Bypass', {})).id;
  const atReview = (await server.engine.start('Bypass', { review: true })).id;
  const found = await server.engine.stuckJoins({ name: 'Bypass' });
  assert.deepEqual(found.map(s => s.instanceId), [stuck], 'one waiting at a step is not stuck');
  assert.deepEqual(found[0].joins.map(j => [j.elementId, j.name]), [['Join', 'Both']]);
  assert.ok(found[0].joins[0].since);
  assert.ok(atReview);
});
