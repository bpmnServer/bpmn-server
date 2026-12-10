// Specs (docs/specs.yaml), verified: probing round 6, transactions (elements/Transaction.ts, behaviours/TransEvents.ts).
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const script = (id, code) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${code}</bpmn:script></bpmn:scriptTask>`;
/** A step undone by its compensation handler: the step adds `id` to data.done, its handler `un<id>` to data.undone. */
const undoable = id => `${script(id, `data.done = (data.done || []).concat('${id}');`)}
    <bpmn:boundaryEvent id="${id}_c" attachedToRef="${id}"><bpmn:compensateEventDefinition /></bpmn:boundaryEvent>
    <bpmn:scriptTask id="un${id}" isForCompensation="true" scriptFormat="JavaScript"><bpmn:script>data.undone = (data.undone || []).concat('un${id}');</bpmn:script></bpmn:scriptTask>
    <bpmn:association id="${id}_a" associationDirection="One" sourceRef="${id}_c" targetRef="un${id}" />`;
/** A process around a transaction `T` (its body given), out the normal way to `Done`, cancelled out to `Sorry`. */
const around = (name, body, after = '') => `<bpmn:process id="${name}" isExecutable="true">
  <bpmn:startEvent id="S" />${flow('f0', 'S', 'T')}
  <bpmn:transaction id="T">${body}</bpmn:transaction>
  <bpmn:boundaryEvent id="OnCancel" attachedToRef="T"><bpmn:cancelEventDefinition /></bpmn:boundaryEvent>
  ${after || `<bpmn:userTask id="Done" />${flow('f1', 'T', 'Done')}`}
  <bpmn:userTask id="Sorry" />${flow('f2', 'OnCancel', 'Sorry')}
</bpmn:process>`;
const cancelEnd = `<bpmn:endEvent id="Cancel"><bpmn:cancelEventDefinition /></bpmn:endEvent>`;

async function run(name, body, data = {}, opts = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir, ...opts });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const complete = (server, id, elementId, data = {}) => server.engine.invoke({ id, 'items.elementId': elementId, 'items.status': 'wait' }, data);

test('X1 a transaction that completes: what it set is in the data before the gateway after it reads it @spec:transaction-end-before-next @never:transaction-end-before-next', async () => {
  const { server, id } = await run('X1', around('X1', `<bpmn:startEvent id="TS" />${script('Set', 'data.paid = true;')}<bpmn:endEvent id="TE" />
      ${flow('t1', 'TS', 'Set')}${flow('t2', 'Set', 'TE')}
      <bpmn:extensionElements><camunda:inputOutput><camunda:outputParameter name="receipt">\${data.paid ? 'yes' : 'no'}</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements>`,
    `<bpmn:exclusiveGateway id="G" default="no" /><bpmn:userTask id="Done" /><bpmn:userTask id="NotPaid" />
     ${flow('f1', 'T', 'G')}${flow('yes', 'G', 'Done', "data.receipt == 'yes'")}${flow('no', 'G', 'NotPaid')}`));
  const inst = await stored(server, id);
  assert.equal(st(inst, 'T'), 'end', summary(inst));
  assert.equal(inst.data.receipt, 'yes', summary(inst));
  assert.equal(st(inst, 'Done'), 'wait', 'the gateway saw it: ' + summary(inst));
  assert.equal(items(inst, 'NotPaid').length, 0, summary(inst));
  await server.shutdown();
});

test('X2 a cancel end event: a branch still waiting inside the transaction is cancelled, out by the cancel boundary once @spec:transaction-cancel-waiting @never:transaction-cancel-waiting', async () => {
  const { server, id } = await run('X2', around('X2', `<bpmn:startEvent id="TS" /><bpmn:parallelGateway id="Split" />
      ${undoable('Book')}<bpmn:userTask id="Approve" /><bpmn:userTask id="Decide" />${cancelEnd}<bpmn:endEvent id="TE" />
      ${flow('t1', 'TS', 'Split')}${flow('t2', 'Split', 'Book')}${flow('t3', 'Book', 'Decide')}${flow('t4', 'Decide', 'Cancel')}
      ${flow('t5', 'Split', 'Approve')}${flow('t6', 'Approve', 'TE')}`));
  await complete(server, id, 'Decide');
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Approve'), 'cancelled', 'the waiting branch: ' + summary(inst));
  assert.equal(st(inst, 'Sorry'), 'wait', 'out by the cancel boundary: ' + summary(inst));
  assert.equal(items(inst, 'Done').length, 0, 'not the normal way: ' + summary(inst));
  assert.deepEqual(inst.data.undone, ['unBook'], summary(inst));
  assert.deepEqual(inst.items.filter(i => i.status === 'wait').map(i => i.elementId), ['Sorry'], summary(inst));
  await server.shutdown();
});

test('X3 a cancelled transaction compensates what it completed, the latest done first @spec:transaction-cancel-order', async () => {
  const { server, id } = await run('X3', around('X3', `<bpmn:startEvent id="TS" />${undoable('A')}${undoable('B')}${undoable('C')}
      <bpmn:userTask id="Decide" />${cancelEnd}
      ${flow('t1', 'TS', 'A')}${flow('t2', 'A', 'B')}${flow('t3', 'B', 'C')}${flow('t4', 'C', 'Decide')}${flow('t5', 'Decide', 'Cancel')}`));
  await complete(server, id, 'Decide');
  const inst = await stored(server, id);
  assert.deepEqual(inst.data.done, ['A', 'B', 'C'], summary(inst));
  assert.deepEqual(inst.data.undone, ['unC', 'unB', 'unA'], 'reverse order (BPMN 10.6.4): ' + summary(inst));
  await server.shutdown();
});

test('X4 a cancelled transaction compensates only what completed: a step not reached is not undone @spec:transaction-cancel-completed-only @never:transaction-cancel-completed-only', async () => {
  const { server, id } = await run('X4', around('X4', `<bpmn:startEvent id="TS" />${undoable('A')}<bpmn:userTask id="Decide" />${undoable('B')}
      <bpmn:exclusiveGateway id="G" default="go" />${cancelEnd}<bpmn:endEvent id="TE" />
      ${flow('t1', 'TS', 'A')}${flow('t2', 'A', 'Decide')}${flow('t3', 'Decide', 'G')}${flow('stop', 'G', 'Cancel', 'data.cancel == true')}
      ${flow('go', 'G', 'B')}${flow('t4', 'B', 'TE')}`));
  await complete(server, id, 'Decide', { cancel: true });
  const inst = await stored(server, id);
  assert.deepEqual(inst.data.undone, ['unA'], summary(inst));
  assert.equal(items(inst, 'unB').length, 0, summary(inst));
  await server.shutdown();
});

test('X5 a transaction read back by a new server, then cancelled: what it completed is compensated @spec:transaction-cancel-readback', async () => {
  const body = around('X5', `<bpmn:startEvent id="TS" />${undoable('A')}<bpmn:userTask id="Decide" />${cancelEnd}
      ${flow('t1', 'TS', 'A')}${flow('t2', 'A', 'Decide')}${flow('t3', 'Decide', 'Cancel')}`);
  const first = await run('X5', body);
  await first.server.shutdown();
  const { server } = await makeServer({ dir: first.dir, store: first.store });
  await complete(server, first.id, 'Decide');
  const inst = await stored(server, first.id);
  assert.deepEqual(inst.data.undone, ['unA'], summary(inst));
  assert.equal(st(inst, 'Sorry'), 'wait', summary(inst));
  await server.shutdown();
});

test('X6 a transaction that completes runs no compensation; a step after it goes on once @spec:transaction-complete-no-compensation @never:transaction-complete-no-compensation', async () => {
  const { server, id } = await run('X6', around('X6', `<bpmn:startEvent id="TS" />${undoable('A')}${undoable('B')}<bpmn:endEvent id="TE" />
      ${flow('t1', 'TS', 'A')}${flow('t2', 'A', 'B')}${flow('t3', 'B', 'TE')}`));
  const inst = await stored(server, id);
  assert.equal(st(inst, 'T'), 'end', summary(inst));
  assert.equal(inst.data.undone, undefined, summary(inst));
  assert.equal(st(inst, 'Done'), 'wait', summary(inst));
  assert.equal(items(inst, 'Sorry').length, 0, summary(inst));
  await server.shutdown();
});

test('X7 a compensate throw after a completed transaction, naming it: the steps it completed are compensated, the latest first @spec:transaction-compensated-after', async () => {
  const { server, id } = await run('X7', around('X7', `<bpmn:startEvent id="TS" />${undoable('A')}${undoable('B')}<bpmn:endEvent id="TE" />
      ${flow('t1', 'TS', 'A')}${flow('t2', 'A', 'B')}${flow('t3', 'B', 'TE')}`,
    `<bpmn:userTask id="Done" /><bpmn:intermediateThrowEvent id="Undo"><bpmn:compensateEventDefinition activityRef="T" /></bpmn:intermediateThrowEvent><bpmn:userTask id="After" />
     ${flow('f1', 'T', 'Done')}${flow('f3', 'Done', 'Undo')}${flow('f4', 'Undo', 'After')}`));
  await complete(server, id, 'Done');
  const inst = await stored(server, id);
  assert.deepEqual(inst.data.undone, ['unB', 'unA'], summary(inst));
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});
