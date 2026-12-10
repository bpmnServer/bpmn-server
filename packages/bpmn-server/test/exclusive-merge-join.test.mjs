// @features: exclusive-gateway
// An exclusive merge cancels the branches racing to it (the first to arrive goes on: docs/docs/examples/gateways.md), but
// not a parallel branch that reaches it only through the steps after it (a rework loop back before the split): that one
// comes on a later pass, and the join after the merge waits for it. Engine-semantics review 2026-12-06 (bpmn-internal work/execution-specification/review-2026-12-06.md,
// Q29): the other branch's waiting task was recorded done without anyone completing it, and the join went on with one
// branch (a supplier's bank call-back skipped).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;

// a supplier's checks: the bank call-back beside the security path (automatic for most), to a join; a correction loops back
const CHECKS = `${head}<bpmn:process id="Checks" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Callback" />
  <bpmn:exclusiveGateway id="Kind" default="toAuto" />
  <bpmn:scriptTask id="Auto" scriptFormat="JavaScript"><bpmn:script>data.securityOk = true;</bpmn:script></bpmn:scriptTask>
  <bpmn:userTask id="Review" /><bpmn:exclusiveGateway id="Merge" /><bpmn:parallelGateway id="Join" />
  <bpmn:exclusiveGateway id="Good" default="toFix" /><bpmn:userTask id="Fix" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Callback')}${flow('f3', 'Split', 'Kind')}
  ${flow('toReview', 'Kind', 'Review', '${data.critical == true}')}${flow('toAuto', 'Kind', 'Auto')}${flow('f6', 'Auto', 'Merge')}${flow('f7', 'Review', 'Merge')}
  ${flow('f8', 'Merge', 'Join')}${flow('f9', 'Callback', 'Join')}${flow('f10', 'Join', 'Good')}
  ${flow('toEnd', 'Good', 'E', '${data.bankOk == true}')}${flow('toFix', 'Good', 'Fix')}${flow('f13', 'Fix', 'Split')}
</bpmn:process></bpmn:definitions>`;

// two parallel branches racing to an exclusive merge: the first goes on, the other is cancelled (as documented)
const RACE = `${head}<bpmn:process id="Race" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
  <bpmn:exclusiveGateway id="First" /><bpmn:userTask id="After" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'A')}${flow('f3', 'Split', 'B')}${flow('f4', 'A', 'First')}${flow('f5', 'B', 'First')}${flow('f6', 'First', 'After')}
</bpmn:process></bpmn:definitions>`;

async function serverWith(models) {
  const dir = definitionsFolder();
  for (const [name, source] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), source);
  return (await makeServer({ dir })).server;
}
const read = (server, id) => server.dataStore.findInstance({ id }, 'full');
const statuses = (inst, el) => inst.items.filter(i => i.elementId === el).map(i => i.status);

test('a branch that reaches the exclusive merge only through the join is not cancelled: it is waited for there @spec:exclusive-merge-racing @never:exclusive-merge-racing', async () => {
  const server = await serverWith({ Checks: CHECKS });
  const { id } = await server.engine.start('Checks', { critical: false });
  let inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'Callback'), ['wait'], 'the bank call-back still waits');
  assert.equal(statuses(inst, 'Good').length, 0, 'the join waits for it');
  await server.engine.invoke({ id, 'items.elementId': 'Callback' }, { bankOk: true });
  inst = await read(server, id);
  assert.equal(inst.status, 'end');
  assert.equal(statuses(inst, 'Fix').length, 0, 'both checks passed: no correction');
  await server.shutdown();
});

test('through the correction loop: the second pass waits for the call-back again @spec:exclusive-merge-racing @never:exclusive-merge-racing', async () => {
  const server = await serverWith({ Checks: CHECKS });
  const { id } = await server.engine.start('Checks', { critical: false });
  await server.engine.invoke({ id, 'items.elementId': 'Callback', 'items.status': 'wait' }, { bankOk: false });
  await server.engine.invoke({ id, 'items.elementId': 'Fix', 'items.status': 'wait' }, {});
  let inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'Callback'), ['end', 'wait'], 'the second call-back waits');
  await server.engine.invoke({ id, 'items.elementId': 'Callback', 'items.status': 'wait' }, { bankOk: true });
  inst = await read(server, id);
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('branches racing to an exclusive merge: the first goes on, the other is cancelled (unchanged) @spec:exclusive-merge-racing @never:exclusive-merge-racing', async () => {
  const server = await serverWith({ Race: RACE });
  const { id } = await server.engine.start('Race', {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'B'), ['end'], 'B cancelled by the merge (its item ended)');
  assert.deepEqual(statuses(inst, 'After'), ['wait'], 'After once');
  await server.shutdown();
});

// a race whose branches have joins of their own before the merge (Complex Approval Process's first stage): still a race
const STAGES = `${head}<bpmn:process id="Stages" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Exec" />
  <bpmn:parallelGateway id="Pair" /><bpmn:userTask id="F1" /><bpmn:userTask id="F2" /><bpmn:parallelGateway id="PairJoin" />
  <bpmn:exclusiveGateway id="First" /><bpmn:userTask id="Next" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Exec')}${flow('f3', 'Split', 'Pair')}${flow('f4', 'Pair', 'F1')}${flow('f5', 'Pair', 'F2')}
  ${flow('f6', 'F1', 'PairJoin')}${flow('f7', 'F2', 'PairJoin')}${flow('f8', 'PairJoin', 'First')}${flow('f9', 'Exec', 'First')}${flow('f10', 'First', 'Next')}
</bpmn:process></bpmn:definitions>`;

test('a racing branch with a join of its own before the merge is still racing: the first to arrive cancels it @spec:exclusive-merge-racing @never:exclusive-merge-racing', async () => {
  const server = await serverWith({ Stages: STAGES });
  const { id } = await server.engine.start('Stages', {});
  await server.engine.invoke({ id, 'items.elementId': 'Exec' }, {});
  const inst = await read(server, id);
  assert.equal(inst.items.filter(i => ['F1', 'F2'].includes(i.elementId) && i.status === 'wait').length, 0, 'the pair cancelled');
  assert.deepEqual(statuses(inst, 'Next'), ['wait'], 'Next once');
  await server.shutdown();
});
