// @features: boundary-events
// A cancelled step says so, and when (3.8): status 'cancelled' and its endedAt, where it was 'end' with no endedAt; a
// step that ran stays 'end', with its endedAt: an end event inside a sub-process, even when its sub-process's end
// cancels what is left there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:error id="Failed" errorCode="FAILED" />
  <bpmn:process id="Cancels" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:subProcess id="Sub"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing>
      <bpmn:startEvent id="SubStart"><bpmn:outgoing>s1</bpmn:outgoing></bpmn:startEvent>
      <bpmn:exclusiveGateway id="Ok" default="toDone"><bpmn:incoming>s1</bpmn:incoming><bpmn:outgoing>toDone</bpmn:outgoing><bpmn:outgoing>toFail</bpmn:outgoing></bpmn:exclusiveGateway>
      <bpmn:endEvent id="Done"><bpmn:incoming>toDone</bpmn:incoming></bpmn:endEvent>
      <bpmn:endEvent id="Fail"><bpmn:incoming>toFail</bpmn:incoming><bpmn:errorEventDefinition errorRef="Failed" /></bpmn:endEvent>
      <bpmn:sequenceFlow id="s1" sourceRef="SubStart" targetRef="Ok" />
      <bpmn:sequenceFlow id="toDone" sourceRef="Ok" targetRef="Done" />
      <bpmn:sequenceFlow id="toFail" sourceRef="Ok" targetRef="Fail"><bpmn:conditionExpression>data.fail == true</bpmn:conditionExpression></bpmn:sequenceFlow>
    </bpmn:subProcess>
    <bpmn:boundaryEvent id="OnFail" attachedToRef="Sub"><bpmn:outgoing>f3</bpmn:outgoing><bpmn:errorEventDefinition errorRef="Failed" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Next"><bpmn:incoming>f2</bpmn:incoming></bpmn:userTask>
    <bpmn:boundaryEvent id="Remind" attachedToRef="Next"><bpmn:outgoing>f4</bpmn:outgoing><bpmn:timerEventDefinition><bpmn:timeDuration>P1D</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="Fix"><bpmn:incoming>f3</bpmn:incoming></bpmn:userTask>
    <bpmn:endEvent id="Late"><bpmn:incoming>f4</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Sub" /><bpmn:sequenceFlow id="f2" sourceRef="Sub" targetRef="Next" />
    <bpmn:sequenceFlow id="f3" sourceRef="OnFail" targetRef="Fix" /><bpmn:sequenceFlow id="f4" sourceRef="Remind" targetRef="Late" />
  </bpmn:process>
</bpmn:definitions>`;

async function start(data) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Cancels.bpmn'), MODEL);
  const { server } = await makeServer({ dir });
  const execution = await server.engine.start('Cancels', data);
  return { server, execution };
}
const one = (instance, id) => instance.items.find(i => i.elementId === id);

test('the end event inside a sub-process ran: end, with its time; the boundary event that never fired: cancelled, with its time', async () => {
  const { server, execution } = await start({});
  const { instance } = execution;
  assert.equal(one(instance, 'Done').status, 'end');
  assert.ok(one(instance, 'Done').endedAt, 'the inner end event has its end time');
  assert.equal(one(instance, 'OnFail').status, 'cancelled');
  assert.ok(one(instance, 'OnFail').endedAt, 'cancelled, and when');

  const done = await server.engine.invoke({ id: execution.id, 'items.elementId': 'Next' }, {});
  assert.equal(one(done.instance, 'Remind').status, 'cancelled', 'the timer that never fired');
  assert.ok(one(done.instance, 'Remind').endedAt);
  assert.equal(one(done.instance, 'Next').status, 'end');
  await server.shutdown();
});

test('an error end event caught outside: it ran (end); out through the boundary event, not the normal way @spec:error-caught-outside @never:error-caught-outside', async () => {
  const { server, execution } = await start({ fail: true });
  const { instance } = execution;
  assert.equal(one(instance, 'Fail').status, 'end');
  assert.ok(one(instance, 'Fail').endedAt);
  assert.equal(one(instance, 'OnFail').status, 'end', 'the boundary event fired');
  // its steps all ran at once (none waits): cancelled all the same, its end listeners run once (until 2026-12-05 'end')
  assert.equal(one(instance, 'Sub').status, 'cancelled', 'the sub-process the error cut short');
  assert.ok(one(instance, 'Sub').endedAt);
  assert.equal(one(instance, 'Next'), undefined, 'not the normal way out');
  assert.deepEqual(instance.items.filter(i => i.status === 'wait').map(i => i.elementId), ['Fix']);
  await server.shutdown();
});
