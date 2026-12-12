// @features: inclusive-gateway
// Specs (docs/specs.yaml), verified: issue #299, a converging gateway left waiting once nothing can reach it. An
// inclusive join waits for the branches that can still reach a flow with no token yet (Gateway.analyzeConvergingTokens);
// when the last of them ends somewhere else (an end event on another route, a boundary event), the join is checked again
// as the operation ends (Execution.checkJoins, from settle and checkEnd). A parallel join waits for a token on every flow in (from 3.8: spec
// parallel-join-every-flow), so a branch ending elsewhere leaves it waiting, as BPMN has it.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

async function run(name, xml, data = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${xml}</bpmn:definitions>`);
  const made = await makeServer({ dir });
  const execution = await made.server.engine.start(name, data);
  return { ...made, id: execution.id };
}

// the issue's model: two branches; B reaches the join; A waits for a person, then goes to the join, loops back to B, or
// ends. From 3.8 (BPMN table 13.3) an inclusive join does not wait for A while A can come round the loop onto B's flow,
// which already has a token: these tests leave the loop out (loop: false) to keep the join waiting for A; spec
// inclusive-join-loop has the loop (specs-10-gateway-rules.test.mjs).
const orJoin = (name, join, { loop = false } = {}) => `<bpmn:process id="${name}" isExecutable="true">
  <bpmn:startEvent id="Start" /><bpmn:parallelGateway id="Split" />
  <bpmn:task id="TaskB" /><bpmn:userTask id="TaskA" />
  <bpmn:exclusiveGateway id="RouteA" default="toEndA" /><bpmn:endEvent id="EndA" />
  <bpmn:${join} id="Join" /><bpmn:userTask id="AfterJoin" /><bpmn:endEvent id="End" />
  ${flow('f1', 'Start', 'Split')}${flow('f2', 'Split', 'TaskB')}${flow('f3', 'Split', 'TaskA')}${flow('f4', 'TaskA', 'RouteA')}
  ${loop ? flow('again', 'RouteA', 'TaskB', '${data.route == "again"}') : ''}${flow('join', 'RouteA', 'Join', '${data.route == "join"}')}${flow('toEndA', 'RouteA', 'EndA')}
  ${flow('f5', 'TaskB', 'Join')}${flow('f6', 'Join', 'AfterJoin')}${flow('f7', 'AfterJoin', 'End')}</bpmn:process>`;

for (const join of ['inclusiveGateway']) {
  test(`J1 ${join}: the branch it waited for ends on another route; the join goes on, as that operation ends @spec:join-nothing-left @never:join-nothing-left`, async () => {
    const { server, id } = await run('J1' + join, orJoin('J1' + join, join));
    let inst = await stored(server, id);
    assert.equal(st(inst, 'Join'), 'wait', 'waits while TaskA can still reach it: ' + summary(inst));
    await server.engine.invoke({ id, 'items.elementId': 'TaskA', 'items.status': 'wait' }, { route: 'end' });
    inst = await stored(server, id);
    assert.equal(st(inst, 'EndA'), 'end', summary(inst));
    assert.equal(st(inst, 'Join'), 'end', 'the join went on: ' + summary(inst));
    assert.equal(st(inst, 'AfterJoin'), 'wait', 'once: ' + summary(inst));
    await server.engine.invoke({ id, 'items.elementId': 'AfterJoin', 'items.status': 'wait' }, {});
    inst = await stored(server, id);
    assert.equal(inst.status, 'end', 'the case ends: ' + summary(inst));
    await server.shutdown();
  });
}

test('J2 while a branch can still reach it, the join waits: it arrives, then the join goes on once @spec:join-nothing-left @never:join-nothing-left', async () => {
  const { server, id } = await run('J2', orJoin('J2', 'inclusiveGateway'));
  await server.engine.invoke({ id, 'items.elementId': 'TaskA', 'items.status': 'wait' }, { route: 'join' });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'AfterJoin'), 'wait', summary(inst));
  assert.equal(items(inst, 'AfterJoin').length, 1, 'once: ' + summary(inst));
  await server.shutdown();
});

test('J3 the branch it waited for is ended by an interrupting boundary event (a message) to an end: the join goes on @spec:join-nothing-left', async () => {
  const { server, id } = await run('J3', `<bpmn:process id="J3" isExecutable="true">
    <bpmn:startEvent id="Start" /><bpmn:parallelGateway id="Split" /><bpmn:task id="TaskB" /><bpmn:userTask id="TaskA" />
    <bpmn:boundaryEvent id="Stop" attachedToRef="TaskA"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent><bpmn:endEvent id="Stopped" />
    <bpmn:inclusiveGateway id="Join" /><bpmn:userTask id="AfterJoin" />
    ${flow('f1', 'Start', 'Split')}${flow('f2', 'Split', 'TaskB')}${flow('f3', 'Split', 'TaskA')}${flow('f4', 'TaskA', 'Join')}${flow('f5', 'TaskB', 'Join')}
    ${flow('f6', 'Stop', 'Stopped')}${flow('f7', 'Join', 'AfterJoin')}</bpmn:process><bpmn:message id="M" name="Nothing came" />`);
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Join'), 'wait', summary(inst));
  await server.engine.throwMessage('Nothing came', {}, { id });
  inst = await stored(server, id);
  assert.equal(st(inst, 'TaskA'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'AfterJoin'), 'wait', 'the join went on: ' + summary(inst));
  await server.shutdown();
});

test('J4 the join left waiting is read back by another server, then the branch ends: the join goes on @spec:join-nothing-left', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'J4.bpmn'), `${head}${orJoin('J4', 'inclusiveGateway')}</bpmn:definitions>`);
  const first = await makeServer({ dir });
  const { id } = await first.server.engine.start('J4', {});
  const second = await makeServer({ dir, store: first.store });
  await second.server.engine.invoke({ id, 'items.elementId': 'TaskA', 'items.status': 'wait' }, { route: 'end' });
  const inst = await stored(second.server, id);
  assert.equal(st(inst, 'AfterJoin'), 'wait', summary(inst));
  await first.server.shutdown(); await second.server.shutdown();
});
