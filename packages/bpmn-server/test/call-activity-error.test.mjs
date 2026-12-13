// @features: call-activity, error-events
// An error a called case does not catch is passed to its caller, as BPMN has it: the call activity raises it, and an
// error boundary on it takes it (the caller's normal path not taken). Engine-semantics review 2026-12-06 round 3 (bpmn-internal
// work/execution-specification/review-2026-12-06b.md, R7): the called case ended, and the caller went on as if it had
// succeeded; its error handler was cancelled.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:error id="Er" errorCode="REFUSED" />`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const caller = (boundary = true) => `${head}<bpmn:process id="Caller" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="Child" />
  ${boundary ? '<bpmn:boundaryEvent id="OnErr" attachedToRef="Call"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent><bpmn:userTask id="Handle" />' + flow('f3', 'OnErr', 'Handle') : ''}
  <bpmn:userTask id="After" />${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}
</bpmn:process></bpmn:definitions>`;
// the called case: at once to an error end event, or after a task of its own
const child = (waits) => `${head}<bpmn:process id="Child" isExecutable="true">
  <bpmn:startEvent id="CS" />${waits ? '<bpmn:userTask id="Review" />' : ''}<bpmn:endEvent id="Refused"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>
  ${waits ? flow('c1', 'CS', 'Review') + flow('c2', 'Review', 'Refused') : flow('c1', 'CS', 'Refused')}
</bpmn:process></bpmn:definitions>`;

async function serverWith(callerSource, childSource) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Caller.bpmn'), callerSource);
  fs.writeFileSync(path.join(dir, 'Child.bpmn'), childSource);
  return (await makeServer({ dir })).server;
}
const read = (server, id) => server.dataStore.findInstance({ id }, 'full');
const count = (inst, el) => inst.items.filter(i => i.elementId === el).length;

test('the called case fails at once: the caller\'s error boundary takes it, not its normal path @spec:call-error-to-caller @never:call-error-to-caller', async () => {
  const server = await serverWith(caller(), child(false));
  const { id } = await server.engine.start('Caller', {});
  const inst = await read(server, id);
  assert.equal(count(inst, 'Handle'), 1, inst.items.map(i => `${i.elementId}:${i.status}`).join(' '));
  assert.equal(count(inst, 'After'), 0);
  await server.shutdown();
});

test('the called case fails later, after a task of its own: the caller\'s error boundary takes it then @spec:call-error-to-caller @never:call-error-to-caller', async () => {
  const server = await serverWith(caller(), child(true));
  const { id } = await server.engine.start('Caller', {});
  const [called] = await server.dataStore.findInstances({ name: 'Child' }, 'summary');
  await server.engine.invoke({ id: called.id, 'items.elementId': 'Review' }, {});
  const inst = await read(server, id);
  assert.equal(count(inst, 'Handle'), 1, inst.items.map(i => `${i.elementId}:${i.status}`).join(' '));
  assert.equal(count(inst, 'After'), 0);
  assert.equal(inst.items.find(i => i.elementId === 'Call').status, 'end', 'the call ran (it raised the error)');
  await server.shutdown();
});

test('no boundary on the call: the error goes on up, and the call fails as a step that raises an uncaught error does, not on its normal path @spec:call-error-to-caller @never:call-error-to-caller @spec:uncaught-bpmn-error', async () => {
  const server = await serverWith(caller(false), child(false));
  let thrown = null;
  try { await server.engine.start('Caller', {}); } catch (e) { thrown = e; }
  assert.match(thrown?.message ?? '', /REFUSED/, 'the call fails with the error');
  const [stored] = await server.dataStore.findInstances({ name: 'Caller' }, 'full');
  const inst = await read(server, stored.id);
  const call = inst.items.find(i => i.elementId === 'Call');
  assert.equal(count(inst, 'After'), 0, inst.items.map(i => `${i.elementId}:${i.status}`).join(' '));
  assert.equal(call.status, 'error', 'the call is the failed step');
  assert.equal(call.statusDetails?.code, 'REFUSED');
  assert.notEqual(inst.status, 'end', 'not ended as if done');
  await server.shutdown();
});

test('a failed call retried: the called case starts again, and the caller goes on when it succeeds @spec:uncaught-bpmn-error', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Caller.bpmn'), caller(false));
  fs.writeFileSync(path.join(dir, 'Child.bpmn'), child(false));
  const { server } = await makeServer({ dir });
  try { await server.engine.start('Caller', {}); } catch { /* the call fails */ }
  const [stored] = await server.dataStore.findInstances({ name: 'Caller' }, 'full');
  assert.equal(stored.items.find(i => i.elementId === 'Call').status, 'error');
  // the cause fixed: the called process now ends normally
  fs.writeFileSync(path.join(dir, 'Child.bpmn'), `${head}<bpmn:process id="Child" isExecutable="true"><bpmn:startEvent id="CS" /><bpmn:endEvent id="Fine" />${flow('c1', 'CS', 'Fine')}</bpmn:process></bpmn:definitions>`);
  await server.engine.retry({ id: stored.id, 'items.elementId': 'Call', 'items.status': 'error' });
  const inst = await read(server, stored.id);
  const s = inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
  assert.equal(inst.items.find(i => i.elementId === 'Call').status, 'end', s);
  assert.equal(count(inst, 'After'), 1, s);
  assert.equal((await server.dataStore.findInstances({ name: 'Child' }, 'summary')).length, 2, 'the called case started again');
  await server.shutdown();
});
