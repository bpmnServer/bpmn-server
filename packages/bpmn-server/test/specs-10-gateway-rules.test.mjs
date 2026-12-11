// @features: exclusive-gateway, inclusive-gateway, parallel-gateway
// Specs (docs/specs.yaml), verified: converging gateways by BPMN's rules (from 3.8; discussion #298). An inclusive join
// follows table 13.3: it waits for a branch only while that branch can reach an incoming flow with no token yet and
// none that has one; a parallel join waits for a token on every incoming flow; an exclusive merge lets each token
// through. Firing takes one token from each incoming flow; the flow each token arrived by is saved with it (Token.via).
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { verifyModel } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const user = id => `<bpmn:userTask id="${id}" />`;
const model = (name, body, more = '') => `${head}<bpmn:process id="${name}" isExecutable="true">${body}</bpmn:process>${more}</bpmn:definitions>`;

function folder(models) {
  const dir = definitionsFolder();
  for (const [name, source] of Object.entries(models)) fs.writeFileSync(path.join(dir, name + '.bpmn'), source);
  return dir;
}
async function run(name, body, data = {}, more = '') {
  const dir = folder({ [name]: model(name, body, more) });
  const made = await makeServer({ dir });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const waiting = (inst, id) => items(inst, id).filter(i => i.status === 'wait');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const live = inst => Object.values(inst.tokens ?? {}).filter(t => t.status !== 'end' && t.status !== 'terminated');
// completes a waiting item of an element: the first of them, when more than one waits
async function complete(server, id, element, data = {}) {
  const [first] = waiting(await stored(server, id), element);
  assert.ok(first, `${element} waits`);
  await server.engine.invoke({ id, 'items.id': first.id }, data);
}

// the model of issue #299 and discussion #298: TaskB reaches the join on f5; TaskA waits for a person, then goes to the
// join (`join`), round the loop to TaskB (`again`, onto f5), or to an end
const twoStreams = (join, { loop = true } = {}) => `
  <bpmn:startEvent id="Start" /><bpmn:parallelGateway id="Split" /><bpmn:task id="TaskB" />${user('TaskA')}
  <bpmn:exclusiveGateway id="RouteA" default="toEndA" /><bpmn:endEvent id="EndA" />
  <bpmn:${join} id="Join" />${user('AfterJoin')}<bpmn:endEvent id="End" />
  ${flow('f1', 'Start', 'Split')}${flow('f2', 'Split', 'TaskB')}${flow('f3', 'Split', 'TaskA')}${flow('f4', 'TaskA', 'RouteA')}
  ${loop ? flow('again', 'RouteA', 'TaskB', '${data.route == "again"}') : ''}${flow('join', 'RouteA', 'Join', '${data.route == "join"}')}${flow('toEndA', 'RouteA', 'EndA')}
  ${flow('f5', 'TaskB', 'Join')}${flow('f6', 'Join', 'AfterJoin')}${flow('f7', 'AfterJoin', 'End')}`;

// ===================================================================================================== inclusive join
test('G1 an inclusive join does not wait for a branch that can come round a loop onto the flow that has a token: it goes on, and again on the next pass @spec:inclusive-join-loop @never:inclusive-join-loop', async () => {
  const { server, id } = await run('G1', twoStreams('inclusiveGateway'));
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'AfterJoin').length, 1, 'the join went on while TaskA waits: ' + summary(inst));
  assert.equal(waiting(inst, 'TaskA').length, 1, summary(inst));
  // TaskA comes round the loop: through TaskB onto f5, alone; nothing else can reach the join: it goes on again
  await complete(server, id, 'TaskA', { route: 'again' });
  inst = await stored(server, id);
  assert.equal(items(inst, 'AfterJoin').length, 2, 'once a pass: ' + summary(inst));
  await complete(server, id, 'AfterJoin');
  await complete(server, id, 'AfterJoin');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('G2 an inclusive join waits for a branch that can reach only a flow with no token yet, then goes on once @spec:inclusive-join-waits @never:inclusive-join-waits', async () => {
  const { server, id } = await run('G2', twoStreams('inclusiveGateway', { loop: false }));
  let inst = await stored(server, id);
  assert.equal(items(inst, 'AfterJoin').length, 0, 'it waits for TaskA: ' + summary(inst));
  await complete(server, id, 'TaskA', { route: 'join' });
  inst = await stored(server, id);
  assert.equal(items(inst, 'AfterJoin').length, 1, 'once: ' + summary(inst));
  await server.shutdown();
});

test('G3 a rework loop inside one branch: the join waits for that branch while it goes round, each round of an outer loop (#233) @spec:inclusive-join-waits @never:inclusive-join-waits', async () => {
  // a sequential multi-instance sub-process (two rounds); in each, A and B in parallel, B with its own rework loop
  const { server, id } = await run('G3', `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Rounds"><bpmn:multiInstanceLoopCharacteristics isSequential="true" camunda:collection="[1,2]" />
      <bpmn:startEvent id="RS" /><bpmn:parallelGateway id="Split" />${user('A')}${user('B')}
      <bpmn:exclusiveGateway id="Ok" default="redo" /><bpmn:inclusiveGateway id="Join" /><bpmn:endEvent id="RE" />
      ${flow('r1', 'RS', 'Split')}${flow('r2', 'Split', 'A')}${flow('r3', 'Split', 'B')}${flow('r4', 'B', 'Ok')}
      ${flow('redo', 'Ok', 'B')}${flow('ok', 'Ok', 'Join', '${data.ok == true}')}${flow('r5', 'A', 'Join')}${flow('r6', 'Join', 'RE')}
    </bpmn:subProcess>${user('After')}
    ${flow('f1', 'S', 'Rounds')}${flow('f2', 'Rounds', 'After')}`);
  for (const round of [1, 2]) {
    await complete(server, id, 'A');
    await complete(server, id, 'B', { ok: false });
    let inst = await stored(server, id);
    assert.equal(waiting(inst, 'B').length, 1, `round ${round}: B goes round its loop, the join waits: ` + summary(inst));
    assert.equal(items(inst, 'RE').filter(i => i.status === 'end').length, round - 1, `round ${round}: ` + summary(inst));
    await complete(server, id, 'B', { ok: true });
    inst = await stored(server, id);
    assert.equal(items(inst, 'RE').filter(i => i.status === 'end').length, round, `round ${round} joined once: ` + summary(inst));
  }
  const inst = await stored(server, id);
  assert.equal(waiting(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// two automatic branches on one flow (fx, through an exclusive merge), a person's on the other (fy)
const perFlow = `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:task id="T1" /><bpmn:task id="T2" />${user('T3')}
  <bpmn:exclusiveGateway id="M" /><bpmn:inclusiveGateway id="Join" />${user('After')}<bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'T1')}${flow('f3', 'Split', 'T2')}${flow('f4', 'Split', 'T3')}${flow('f5', 'T1', 'M')}${flow('f6', 'T2', 'M')}
  ${flow('fx', 'M', 'Join')}${flow('fy', 'T3', 'Join')}${flow('f7', 'Join', 'After')}${flow('f8', 'After', 'E')}`;

test('G4 firing takes one token from each flow: a second on the same flow fires the join again @spec:inclusive-join-one-per-flow @never:inclusive-join-one-per-flow @spec:inclusive-join-sibling-alive', async () => {
  const { server, id } = await run('G4', perFlow);
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'Join').length, 2, 'two on fx wait for T3 (it can reach fy, empty): ' + summary(inst));
  await complete(server, id, 'T3');
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 2, 'it fired twice, a token lost neither way: ' + summary(inst));
  await complete(server, id, 'After');
  await complete(server, id, 'After');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('G5 a join fires while another branch of the split is live: it goes on by itself; the parent goes on once, at the join the last branch reaches @spec:inclusive-join-sibling-alive @never:inclusive-join-sibling-alive', async () => {
  const { server, id } = await run('G5', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${user('A')}${user('B')}${user('C')}
    <bpmn:inclusiveGateway id="J1" />${user('Mid')}<bpmn:parallelGateway id="J2" />${user('Next')}<bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'A')}${flow('f3', 'Split', 'B')}${flow('f4', 'Split', 'C')}${flow('f5', 'A', 'J1')}${flow('f6', 'B', 'J1')}
    ${flow('f7', 'J1', 'Mid')}${flow('f8', 'Mid', 'J2')}${flow('f9', 'C', 'J2')}${flow('f10', 'J2', 'Next')}${flow('f11', 'Next', 'E')}`);
  await complete(server, id, 'A');
  await complete(server, id, 'B');
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'Mid').length, 1, 'J1 went on while C waits: ' + summary(inst));
  assert.equal(waiting(inst, 'C').length, 1, summary(inst));
  await complete(server, id, 'Mid');
  await complete(server, id, 'C');
  inst = await stored(server, id);
  assert.equal(items(inst, 'Next').length, 1, 'J2 once: ' + summary(inst));
  assert.equal(live(inst).length, 1, 'one token goes on: ' + JSON.stringify(live(inst)));
  await complete(server, id, 'Next');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('G6 two streams, each checking its plan through an inclusive split and join, one able to send the other back: neither waits for the other @spec:inclusive-join-sibling-alive @spec:inclusive-join-loop', async () => {
  // cut down from a clinical planning model: a Pinnacle and an Elements stream, each waits for its plan; a check can
  // send its stream back, and the Elements check can send the Pinnacle stream back too; both meet at Combined
  const stream = p => `${user(p + 'Plan')}<bpmn:inclusiveGateway id="${p}Split" /><bpmn:task id="${p}Idc" /><bpmn:task id="${p}Pdf" />
    <bpmn:inclusiveGateway id="${p}Join" />${user(p + 'Check')}<bpmn:exclusiveGateway id="${p}Route" default="${p}On" />
    ${flow(p + '1', p + 'Plan', p + 'Split')}${flow(p + 'a', p + 'Split', p + 'Idc', '${true}')}${flow(p + 'b', p + 'Split', p + 'Pdf', '${true}')}
    ${flow(p + 'c', p + 'Idc', p + 'Join')}${flow(p + 'd', p + 'Pdf', p + 'Join')}${flow(p + '2', p + 'Join', p + 'Check')}${flow(p + '3', p + 'Check', p + 'Route')}
    ${flow(p + 'Back', p + 'Route', p + 'Plan', '${data.back == "' + p + '"}')}${flow(p + 'On', p + 'Route', 'Combined')}`;
  const { server, id } = await run('G6', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${stream('Pin')}${stream('Ele')}
    <bpmn:parallelGateway id="Combined" />${user('Done')}<bpmn:endEvent id="E" />
    ${flow('s1', 'S', 'Split')}${flow('s2', 'Split', 'PinPlan')}${flow('s3', 'Split', 'ElePlan')}
    ${flow('EleToPin', 'EleRoute', 'PinPlan', '${data.back == "PinFromEle"}')}${flow('s4', 'Combined', 'Done')}${flow('s5', 'Done', 'E')}`);
  await complete(server, id, 'PinPlan');
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'PinCheck').length, 1, 'the Pinnacle check, while the Elements plan is still awaited: ' + summary(inst));
  await complete(server, id, 'PinCheck', { back: 'Pin' });
  await complete(server, id, 'PinPlan');
  inst = await stored(server, id);
  assert.equal(waiting(inst, 'PinCheck').length, 1, 'round its rework loop, the Elements plan still awaited: ' + summary(inst));
  await complete(server, id, 'PinCheck', { back: '' });
  await complete(server, id, 'ElePlan');
  await complete(server, id, 'EleCheck', { back: '' });
  inst = await stored(server, id);
  assert.equal(items(inst, 'Done').length, 1, 'combined once: ' + summary(inst));
  await complete(server, id, 'Done');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('G7 a half-done join read back by another server knows the flows its tokens came by, and fires as before @spec:inclusive-join-readback @never:inclusive-join-readback', async () => {
  const dir = folder({ G7: model('G7', perFlow) });
  const first = await makeServer({ dir });
  const { id } = await first.server.engine.start('G7', {});
  let inst = await stored(first.server, id);
  assert.deepEqual(live(inst).filter(t => t.currentNode === 'Join').map(t => t.via), ['fx', 'fx'], 'saved with the flow each came by');
  const second = await makeServer({ dir, store: first.store });
  await complete(second.server, id, 'T3');
  inst = await stored(second.server, id);
  assert.equal(items(inst, 'After').length, 2, 'not early, not for ever: ' + summary(inst));
  await first.server.shutdown(); await second.server.shutdown();
});

test('G8 a branch that can reach the join by a boundary event\'s flow further on is waited for; when it ends elsewhere, the join goes on @spec:inclusive-join-boundary-path @never:inclusive-join-boundary-path', async () => {
  // the branch waits at Prep, before A: only through A's boundary event can it reach the join (fz)
  const { server, id } = await run('G8', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${user('Prep')}${user('A')}<bpmn:task id="B" />
    <bpmn:boundaryEvent id="Late" attachedToRef="A"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:endEvent id="EA" /><bpmn:inclusiveGateway id="Join" />${user('After')}
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Prep')}${flow('f2a', 'Prep', 'A')}${flow('f3', 'Split', 'B')}${flow('f4', 'A', 'EA')}${flow('fz', 'Late', 'Join')}${flow('fy', 'B', 'Join')}${flow('f5', 'Join', 'After')}`,
    {}, '<bpmn:message id="M" name="Late" />');
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'it waits for the branch at Prep, which can still reach fz through A\'s boundary event: ' + summary(inst));
  await complete(server, id, 'Prep');
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'and at A: ' + summary(inst));
  await complete(server, id, 'A');
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, 'A ended elsewhere: the join goes on, once: ' + summary(inst));
  await server.shutdown();
});

test('G9 a join inside a sub-process sees only the tokens of that sub-process: a branch outside does not hold it @spec:inclusive-join-scope @never:inclusive-join-scope', async () => {
  // Outer, beside the sub-process, can send the case back into it; the join inside does not wait for Outer
  const { server, id } = await run('G9', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${user('Outer')}
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:inclusiveGateway id="In" />${user('A')}<bpmn:task id="B" />
      <bpmn:inclusiveGateway id="Join" />${user('Inside')}<bpmn:endEvent id="SE" />
      ${flow('i1', 'SS', 'In')}${flow('i2', 'In', 'A', '${true}')}${flow('i3', 'In', 'B', '${true}')}${flow('i4', 'A', 'Join')}${flow('i5', 'B', 'Join')}
      ${flow('i6', 'Join', 'Inside')}${flow('i7', 'Inside', 'SE')}
    </bpmn:subProcess><bpmn:exclusiveGateway id="Back" default="on" /><bpmn:inclusiveGateway id="Both" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Sub')}${flow('f3', 'Split', 'Outer')}${flow('f4', 'Outer', 'Back')}
    ${flow('redo', 'Back', 'Sub', '${data.redo == true}')}${flow('on', 'Back', 'Both')}${flow('f5', 'Sub', 'Both')}${flow('f6', 'Both', 'E')}`);
  await complete(server, id, 'A');
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'Inside').length, 1, 'joined inside, while Outer waits: ' + summary(inst));
  await complete(server, id, 'Inside');
  await complete(server, id, 'Outer');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

// ============================================================================================ one item per firing
test('G13 three branches, two meet while the third still runs: one item for the join, with the first arrival\'s seq and start @spec:join-one-item-per-firing @never:join-one-item-per-firing', async () => {
  const { server, id } = await run('G13', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${user('A')}${user('B')}${user('C')}
    <bpmn:inclusiveGateway id="J1" />${user('Mid')}<bpmn:parallelGateway id="J2" />${user('Next')}<bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'A')}${flow('f3', 'Split', 'B')}${flow('f4', 'Split', 'C')}${flow('f5', 'A', 'J1')}${flow('f6', 'B', 'J1')}
    ${flow('f7', 'J1', 'Mid')}${flow('f8', 'Mid', 'J2')}${flow('f9', 'C', 'J2')}${flow('f10', 'J2', 'Next')}${flow('f11', 'Next', 'E')}`);
  await complete(server, id, 'A');
  let inst = await stored(server, id);
  const [first] = items(inst, 'J1');
  assert.ok(first, 'A waits at J1: ' + summary(inst));
  await new Promise(r => setTimeout(r, 15));   // so the second arrival starts later
  await complete(server, id, 'B');
  inst = await stored(server, id);
  const j1 = items(inst, 'J1');
  assert.equal(waiting(inst, 'C').length, 1, 'C still runs: ' + summary(inst));
  assert.equal(j1.length, 1, 'one item for the firing, not one per branch: ' + summary(inst));
  assert.equal(j1[0].status, 'end');
  assert.equal(j1[0].seq, first.seq, 'the first arrival\'s seq');
  assert.equal(new Date(j1[0].startedAt).getTime(), new Date(first.startedAt).getTime(), 'the first arrival\'s start');
  await complete(server, id, 'Mid');
  await complete(server, id, 'C');
  inst = await stored(server, id);
  assert.equal(items(inst, 'J2').length, 1, 'J2, where the last branch arrives, one item too: ' + summary(inst));
  await server.shutdown();
});

test('G14 a join fired on each pass of a loop (the #299 model), and twice by two tokens on one flow: one item per firing, not per token @spec:join-one-item-per-firing @never:join-one-item-per-firing', async () => {
  const loop = await run('G14', twoStreams('inclusiveGateway'));
  let inst = await stored(loop.server, loop.id);
  assert.equal(items(inst, 'Join').length, 1, 'first pass: ' + summary(inst));
  await complete(loop.server, loop.id, 'TaskA', { route: 'again' });
  inst = await stored(loop.server, loop.id);
  assert.equal(items(inst, 'Join').length, 2, 'second pass: ' + summary(inst));
  await loop.server.shutdown();
  // two tokens on fx and one on fy: two firings, two items (not three)
  const perflow = await run('G14b', perFlow);
  await complete(perflow.server, perflow.id, 'T3');
  inst = await stored(perflow.server, perflow.id);
  assert.equal(items(inst, 'After').length, 2, summary(inst));
  assert.equal(items(inst, 'Join').length, 2, 'one per firing: ' + summary(inst));
  assert.equal(new Set(items(inst, 'Join').map(i => i.seq)).size, 2, 'each its own seq');
  await perflow.server.shutdown();
});

// ==================================================================================================== parallel join
test('G10 a parallel join goes on only with a token on every flow in: a branch that ends elsewhere leaves it waiting @spec:parallel-join-every-flow @never:parallel-join-every-flow', async () => {
  const { server, id } = await run('G10', twoStreams('parallelGateway', { loop: false }));
  await complete(server, id, 'TaskA', { route: 'end' });
  let inst = await stored(server, id);
  assert.equal(items(inst, 'AfterJoin').length, 0, 'f5 has a token, `join` none: it waits: ' + summary(inst));
  assert.equal(waiting(inst, 'Join').length, 1, summary(inst));
  assert.equal(inst.status, 'running');
  await server.shutdown();
  // and with both, once
  const again = await run('G10b', twoStreams('parallelGateway', { loop: false }));
  await complete(again.server, again.id, 'TaskA', { route: 'join' });
  inst = await stored(again.server, again.id);
  assert.equal(items(inst, 'AfterJoin').length, 1, summary(inst));
  await again.server.shutdown();
});

test('G11 a join after a parallel multi-instance task waits for all its rounds; one inside a multi-instance sub-process joins each round once @spec:join-multi-instance @never:join-multi-instance', async () => {
  for (const join of ['inclusiveGateway', 'parallelGateway']) {
    const { server, id } = await run('G11' + join[0], `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />
      <bpmn:userTask id="Review"><bpmn:multiInstanceLoopCharacteristics camunda:collection="[1,2,3]" /></bpmn:userTask>${user('B')}
      <bpmn:${join} id="Join" />${user('After')}
      ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Review')}${flow('f3', 'Split', 'B')}${flow('f4', 'Review', 'Join')}${flow('f5', 'B', 'Join')}${flow('f6', 'Join', 'After')}`);
    await complete(server, id, 'B');
    await complete(server, id, 'Review');
    await complete(server, id, 'Review');
    let inst = await stored(server, id);
    assert.equal(items(inst, 'After').length, 0, `${join}: not before the third round: ` + summary(inst));
    await complete(server, id, 'Review');
    inst = await stored(server, id);
    assert.equal(items(inst, 'After').length, 1, `${join}: once: ` + summary(inst));
    await server.shutdown();
  }
  const { server, id } = await run('G11sub', `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Each"><bpmn:multiInstanceLoopCharacteristics camunda:collection="[1,2]" />
      <bpmn:startEvent id="ES" /><bpmn:parallelGateway id="Split" />${user('A')}<bpmn:task id="B" /><bpmn:inclusiveGateway id="Join" /><bpmn:endEvent id="EE" />
      ${flow('e1', 'ES', 'Split')}${flow('e2', 'Split', 'A')}${flow('e3', 'Split', 'B')}${flow('e4', 'A', 'Join')}${flow('e5', 'B', 'Join')}${flow('e6', 'Join', 'EE')}
    </bpmn:subProcess>${user('After')}${flow('f1', 'S', 'Each')}${flow('f2', 'Each', 'After')}`);
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'A').length, 2, summary(inst));
  assert.equal(items(inst, 'EE').length, 0, 'each round waits for its A: ' + summary(inst));
  await complete(server, id, 'A');
  inst = await stored(server, id);
  assert.equal(items(inst, 'EE').length, 1, 'one round joined, once: ' + summary(inst));
  await complete(server, id, 'A');
  inst = await stored(server, id);
  assert.equal(items(inst, 'EE').length, 2, summary(inst));
  assert.equal(items(inst, 'After').length, 1, 'after both rounds, once: ' + summary(inst));
  await server.shutdown();
});

// ======================================================================================================== model check
const codes = async (body, code) => (await verifyModel(model('Checked', body))).issues.filter(i => i.code === code);

test('G12 the model check warns where BPMN\'s join rules leave a model waiting, or change what it does @spec:model-join-rules @never:model-join-rules', async () => {
  // a parallel join a branch can bypass (the issue's model), and one a loop comes back into
  assert.equal((await codes(twoStreams('parallelGateway'), 'parallel-join-may-wait')).length, 1);
  const loopInto = `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" />${user('A')}${user('B')}<bpmn:parallelGateway id="J" />
    <bpmn:exclusiveGateway id="Ok" default="again" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'A')}${flow('f3', 'G', 'B')}${flow('f4', 'A', 'J')}${flow('f5', 'B', 'J')}${flow('f6', 'J', 'Ok')}
    ${flow('done', 'Ok', 'E', '${data.ok}')}${flow('again', 'Ok', 'G')}`;
  assert.equal((await codes(loopInto, 'parallel-join-loop')).length, 1, 'G: the loop comes back into it');
  // an exclusive merge two branches race to; an inclusive join a branch can reach by two flows (information)
  assert.equal((await codes(perFlow, 'exclusive-merge-concurrent')).length, 1);
  const info = await codes(twoStreams('inclusiveGateway'), 'inclusive-join-loop');
  assert.equal(info.length, 1);
  assert.equal(info[0].severity, 'info');
  // none for what is safe: a parallel split and join, a rework loop inside a branch, an exclusive merge after a choice,
  // the loop merged before the split, an inclusive join of an inclusive split
  const safe = `<bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Again" /><bpmn:parallelGateway id="G" />${user('A')}${user('B')}
    <bpmn:exclusiveGateway id="Redo" default="toJ" /><bpmn:parallelGateway id="J" /><bpmn:exclusiveGateway id="Kind" default="k2" />${user('K1')}${user('K2')}
    <bpmn:exclusiveGateway id="KM" /><bpmn:inclusiveGateway id="IS" />${user('I1')}${user('I2')}<bpmn:inclusiveGateway id="IJ" />
    <bpmn:exclusiveGateway id="Ok" default="again" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Again')}${flow('f2', 'Again', 'G')}${flow('f3', 'G', 'A')}${flow('f4', 'G', 'B')}${flow('f5', 'A', 'Redo')}
    ${flow('redo', 'Redo', 'A', '${data.redo}')}${flow('toJ', 'Redo', 'J')}${flow('f6', 'B', 'J')}${flow('f7', 'J', 'Kind')}
    ${flow('k1', 'Kind', 'K1', '${data.k}')}${flow('k2', 'Kind', 'K2')}${flow('f8', 'K1', 'KM')}${flow('f9', 'K2', 'KM')}${flow('f10', 'KM', 'IS')}
    ${flow('i1', 'IS', 'I1', '${data.i1}')}${flow('i2', 'IS', 'I2', '${data.i2}')}${flow('f11', 'I1', 'IJ')}${flow('f12', 'I2', 'IJ')}${flow('f13', 'IJ', 'Ok')}
    ${flow('done', 'Ok', 'E', '${data.ok}')}${flow('again', 'Ok', 'Again')}`;
  const issues = (await verifyModel(model('Checked', safe))).issues.map(i => i.code);
  for (const code of ['parallel-join-loop', 'parallel-join-may-wait', 'exclusive-merge-concurrent', 'inclusive-join-loop'])
    assert.ok(!issues.includes(code), `${code} for a safe model: ${issues.join(', ')}`);
});
