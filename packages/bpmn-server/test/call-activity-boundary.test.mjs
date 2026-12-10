// @features: call-activity
// A call activity's boundary events (2026-12-05, the engine-semantics review): they start, as a task's (they were never
// started: a timer or a message on a call did nothing); an interrupting one cancels the call, and the case it called is
// cancelled with it (`terminated`); a non-interrupting one leaves the call waiting.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const st = (inst, id) => inst.items.filter(i => i.elementId === id).map(i => i.status).join(',');

async function setUp(boundary) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Called Work.bpmn'), `${head}<bpmn:process id="CalledWork" isExecutable="true"><bpmn:startEvent id="CS" /><bpmn:userTask id="Work" /><bpmn:endEvent id="CE" />${flow('c1', 'CS', 'Work')}${flow('c2', 'Work', 'CE')}</bpmn:process></bpmn:definitions>`);
  fs.writeFileSync(path.join(dir, 'Caller.bpmn'), `${head}<bpmn:message id="M" name="call-stop" />
  <bpmn:process id="Caller" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="Called Work" />
    ${boundary}
    <bpmn:userTask id="OnEvent" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}${flow('f3', 'Ev', 'OnEvent')}
  </bpmn:process></bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('Caller', {});
  const [called] = await server.dataStore.findInstances({ name: 'Called Work' }, 'summary');
  return { server, id, calledId: called.id };
}

test('an interrupting message on a call activity: the call cancelled, the case it called cancelled, out through the event @spec:call-boundary-events @never:call-boundary-events', async () => {
  const { server, id, calledId } = await setUp('<bpmn:boundaryEvent id="Ev" attachedToRef="Call"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>');
  let caller = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(st(caller, 'Ev'), 'wait', 'its boundary event started');
  await server.engine.throwMessage('call-stop', {}, { id });
  caller = await server.dataStore.findInstance({ id }, 'full');
  const called = await server.dataStore.findInstance({ id: calledId }, 'full');
  assert.equal(st(caller, 'Call'), 'cancelled');
  assert.equal(st(caller, 'OnEvent'), 'wait');
  assert.equal(st(caller, 'After'), '');
  assert.equal(called.status, 'terminated');
  assert.equal(st(called, 'Work'), 'cancelled');
  await server.shutdown();
});

test('a non-interrupting timer on a call activity: it fires, the call and the case it called go on; the call then ends normally @spec:call-boundary-events @never:call-boundary-events', async () => {
  const { server, id, calledId } = await setUp('<bpmn:boundaryEvent id="Ev" attachedToRef="Call" cancelActivity="false"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>');
  let caller = await server.dataStore.findInstance({ id }, 'full');
  await server.engine.invoke({ id, 'items.id': caller.items.find(i => i.elementId === 'Ev').id }, {});
  caller = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(st(caller, 'Call'), 'wait');
  assert.equal(st(caller, 'OnEvent'), 'wait');
  await server.engine.invoke({ id: calledId, 'items.elementId': 'Work' }, {});
  caller = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(st(caller, 'Call'), 'end');
  assert.equal(st(caller, 'After'), 'wait');
  await server.shutdown();
});

test('a call activity that completes: its boundary timer cancelled @spec:call-boundary-events @never:call-boundary-events', async () => {
  const { server, id, calledId } = await setUp('<bpmn:boundaryEvent id="Ev" attachedToRef="Call"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>');
  await server.engine.invoke({ id: calledId, 'items.elementId': 'Work' }, {});
  const caller = await server.dataStore.findInstance({ id }, 'full');
  assert.equal(st(caller, 'Call'), 'end');
  assert.equal(st(caller, 'Ev'), 'cancelled');
  assert.equal(st(caller, 'After'), 'wait');
  await server.shutdown();
});

test('the calling case cancelled: the case it called cancelled too @spec:call-cancelled-with-caller @never:call-cancelled-with-caller', async () => {
  const { server, id, calledId } = await setUp('<bpmn:boundaryEvent id="Ev" attachedToRef="Call"><bpmn:timerEventDefinition><bpmn:timeDuration>P30D</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>');
  await server.engine.cancel({ id });
  const called = await server.dataStore.findInstance({ id: calledId }, 'full');
  assert.equal(called.status, 'terminated');
  await server.shutdown();
});
