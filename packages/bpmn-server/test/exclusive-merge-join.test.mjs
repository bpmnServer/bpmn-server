// @features: exclusive-gateway
// An exclusive merge lets each token through by itself (BPMN 13.3.2; from 3.8): nothing waits at it, and nothing is
// cancelled. Before 3.8 the first branch racing to it went on and the others were cancelled (except one reaching it
// only through the steps after it: engine-semantics review 2026-12-06, Q29). A model that needs one way on after
// branches run at once joins them with an inclusive or parallel gateway; the model check warns
// (exclusive-merge-concurrent).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;

// a supplier's checks: the bank call-back beside the security path (automatic for most), to a join; a correction loops
// back, through an exclusive merge before the split (a parallel gateway waits for a token on every flow in)
const CHECKS = `${head}<bpmn:process id="Checks" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Again" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Callback" />
  <bpmn:exclusiveGateway id="Kind" default="toAuto" />
  <bpmn:scriptTask id="Auto" scriptFormat="JavaScript"><bpmn:script>data.securityOk = true;</bpmn:script></bpmn:scriptTask>
  <bpmn:userTask id="Review" /><bpmn:exclusiveGateway id="Merge" /><bpmn:parallelGateway id="Join" />
  <bpmn:exclusiveGateway id="Good" default="toFix" /><bpmn:userTask id="Fix" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Again')}${flow('f0', 'Again', 'Split')}${flow('f2', 'Split', 'Callback')}${flow('f3', 'Split', 'Kind')}
  ${flow('toReview', 'Kind', 'Review', '${data.critical == true}')}${flow('toAuto', 'Kind', 'Auto')}${flow('f6', 'Auto', 'Merge')}${flow('f7', 'Review', 'Merge')}
  ${flow('f8', 'Merge', 'Join')}${flow('f9', 'Callback', 'Join')}${flow('f10', 'Join', 'Good')}
  ${flow('toEnd', 'Good', 'E', '${data.bankOk == true}')}${flow('toFix', 'Good', 'Fix')}${flow('f13', 'Fix', 'Again')}
</bpmn:process></bpmn:definitions>`;

// two parallel branches to an exclusive merge: each passes through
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

test('the security path passes the merge; the bank call-back is waited for at the join, not cancelled @spec:exclusive-merge-pass-through', async () => {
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

test('through the correction loop: the second pass waits for the call-back again @spec:exclusive-merge-pass-through', async () => {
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

test('two branches to an exclusive merge: the first passes through, the other is not cancelled and passes too @spec:exclusive-merge-pass-through @never:exclusive-merge-pass-through', async () => {
  const server = await serverWith({ Race: RACE });
  const { id } = await server.engine.start('Race', {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  let inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'B'), ['wait'], 'B is not cancelled');
  assert.deepEqual(statuses(inst, 'After'), ['wait'], 'After, for A');
  await server.engine.invoke({ id, 'items.elementId': 'B' }, {});
  inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'After'), ['wait', 'wait'], 'After again, for B');
  await server.engine.invoke({ id, 'items.id': inst.items.find(i => i.elementId === 'After' && i.status === 'wait').id }, {});
  await server.engine.invoke({ id, 'items.elementId': 'After', 'items.status': 'wait' }, {});
  inst = await read(server, id);
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

// branches with joins of their own before the merge (Complex Approval Process's first stage)
const STAGES = `${head}<bpmn:process id="Stages" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Exec" />
  <bpmn:parallelGateway id="Pair" /><bpmn:userTask id="F1" /><bpmn:userTask id="F2" /><bpmn:parallelGateway id="PairJoin" />
  <bpmn:exclusiveGateway id="First" /><bpmn:userTask id="Next" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Exec')}${flow('f3', 'Split', 'Pair')}${flow('f4', 'Pair', 'F1')}${flow('f5', 'Pair', 'F2')}
  ${flow('f6', 'F1', 'PairJoin')}${flow('f7', 'F2', 'PairJoin')}${flow('f8', 'PairJoin', 'First')}${flow('f9', 'Exec', 'First')}${flow('f10', 'First', 'Next')}
</bpmn:process></bpmn:definitions>`;

test('a branch with a join of its own before the merge: it is not cancelled when another passes first, and passes when joined @spec:exclusive-merge-pass-through @never:exclusive-merge-pass-through', async () => {
  const server = await serverWith({ Stages: STAGES });
  const { id } = await server.engine.start('Stages', {});
  await server.engine.invoke({ id, 'items.elementId': 'Exec' }, {});
  let inst = await read(server, id);
  assert.equal(inst.items.filter(i => ['F1', 'F2'].includes(i.elementId) && i.status === 'wait').length, 2, 'the pair still waits');
  assert.deepEqual(statuses(inst, 'Next'), ['wait'], 'Next, for Exec');
  await server.engine.invoke({ id, 'items.elementId': 'F1' }, {});
  await server.engine.invoke({ id, 'items.elementId': 'F2' }, {});
  inst = await read(server, id);
  assert.deepEqual(statuses(inst, 'Next'), ['wait', 'wait'], 'Next again, for the pair');
  await server.shutdown();
});
