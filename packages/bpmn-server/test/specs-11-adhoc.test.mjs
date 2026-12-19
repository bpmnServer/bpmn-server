// @features: ad-hoc-sub-process
// Specs (docs/specs.yaml), verified: probing round 11, the ad hoc sub-process (elements/Tasks.ts, AdHocSubProcess),
// chosen by coverage: the spec tests reached almost none of it beyond its Camunda 8 job. BPMN 2.0.2's Ad-Hoc
// Sub-Process: its inner activities with no incoming flow are enabled, in any order; completionCondition is evaluated as
// one completes; cancelRemainingInstances (default true, with Parallel ordering) cancels the ones still running.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { NODE_ACTION } from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;

async function run(name, body, data = {}, services = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir, services });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const complete = (server, id, el, data = {}) => server.engine.invoke({ id, 'items.elementId': el, 'items.status': 'wait' }, data);
/** A case: Start, the ad hoc sub-process Ad (its attributes and inner elements), then the user task After. */
const adhoc = (name, attrs, inner, before = '') => `${before}<bpmn:process id="${name}" isExecutable="true"><bpmn:startEvent id="S" />
  <bpmn:adHocSubProcess id="Ad" ${attrs}>${inner}</bpmn:adHocSubProcess><bpmn:userTask id="After" />
  ${flow('f1', 'S', 'Ad')}${flow('f2', 'Ad', 'After')}</bpmn:process>`;
const condition = body => `<bpmn:completionCondition xsi:type="bpmn:tFormalExpression">${body}</bpmn:completionCondition>`;

// ----------------------------------------------------------------------------------------------- what it offers
test('AH1 every activity with no incoming flow is offered at once; one with an incoming flow waits for its flow @spec:adhoc-offers-unconnected @never:adhoc-offers-unconnected', async () => {
  const { server, id } = await run('AH1', adhoc('AH1', '', `<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />${flow('g1', 'B', 'C')}`));
  let inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(items(inst, 'C').length, 0, 'C waits for its flow: ' + summary(inst));
  await complete(server, id, 'B');
  inst = await stored(server, id);
  assert.equal(st(inst, 'C'), 'wait', 'B done, C offered: ' + summary(inst));
  assert.equal(st(inst, 'Ad'), 'wait', summary(inst));
  await server.shutdown();
});

test('AH2 without a completion condition it completes when its last activity is done, in any order, and goes on once @spec:adhoc-all-done @never:adhoc-all-done', async () => {
  const { server, id } = await run('AH2', adhoc('AH2', '', `<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />`));
  for (const el of ['C', 'A']) {
    await complete(server, id, el);
    const inst = await stored(server, id);
    assert.equal(st(inst, 'Ad'), 'wait', `after ${el}: ` + summary(inst));
    assert.equal(items(inst, 'After').length, 0, 'not before its last activity');
  }
  await complete(server, id, 'B');
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, 'After once: ' + summary(inst));
  await server.shutdown();
});

// ----------------------------------------------------------------------------------------- its completion condition
test('AH3 the completion condition is checked as each activity is done, on the data it left; when it holds, the rest are cancelled and it goes on once @spec:adhoc-condition-cancels @never:adhoc-condition-cancels', async () => {
  const { server, id } = await run('AH3', adhoc('AH3', '', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />`));
  await complete(server, id, 'A', { enough: false });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'wait', 'the condition does not hold yet: ' + summary(inst));
  await complete(server, id, 'B', { enough: true });
  inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.notEqual(st(inst, 'C'), 'wait', 'C no longer waits: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 1, 'After once: ' + summary(inst));
  await server.shutdown();
});

test('AH4 the completion condition is not checked before an activity is done: holding from the start, the activities are still offered @spec:adhoc-condition-after-activity @never:adhoc-condition-after-activity', async () => {
  const { server, id } = await run('AH4', adhoc('AH4', '', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" />`), { enough: true });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'wait', summary(inst));
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(items(inst, 'After').length, 0);
  await complete(server, id, 'A');
  inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', 'checked once A is done: ' + summary(inst));
  await server.shutdown();
});

test('AH5 cancelRemainingInstances="false": when the condition holds, the activities still running are not cancelled; it completes when they are done @spec:adhoc-keep-remaining @never:adhoc-keep-remaining', async () => {
  const { server, id } = await run('AH5', adhoc('AH5', 'cancelRemainingInstances="false"', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" />`));
  await complete(server, id, 'A', { enough: true });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'B'), 'wait', 'B is not cancelled: ' + summary(inst));
  assert.equal(st(inst, 'Ad'), 'wait', 'it waits for B: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 0);
  const decided = inst.logs.filter(l => l.type === 'decision').map(l => l.message).join('\n');
  assert.match(decided, /action: completes when B is done/, 'its trace says it waits for B: ' + decided);
  await complete(server, id, 'B');
  inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('AH5b cancelRemainingInstances="false" is its completion condition\'s: an end event reached inside still ends it at once, the rest cancelled @spec:adhoc-end-event @never:adhoc-end-event', async () => {
  const { server, id } = await run('AH5b', adhoc('AH5b', 'cancelRemainingInstances="false"', `<bpmn:userTask id="A" /><bpmn:endEvent id="E" /><bpmn:userTask id="B" />${flow('g1', 'A', 'E')}`));
  await complete(server, id, 'A');
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.notEqual(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('AH5c cancelRemainingInstances="false": once the condition held, an activity still running finishes, but no new one starts after it, also when it finishes on another server @spec:adhoc-none-after-condition @never:adhoc-none-after-condition', async () => {
  const first = await run('AH5c', adhoc('AH5c', 'cancelRemainingInstances="false"', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />${flow('g1', 'A', 'C')}`));
  await complete(first.server, first.id, 'B', { enough: true });
  const { server } = await makeServer({ dir: first.dir, store: first.store });
  await complete(server, first.id, 'A');
  const inst = await stored(server, first.id);
  assert.equal(items(inst, 'C').length, 0, 'C does not start: ' + summary(inst));
  assert.equal(st(inst, 'Ad'), 'end', 'A was the last: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  const decided = inst.logs.filter(l => l.type === 'decision').map(l => l.message).join('\n');
  assert.match(decided, /action: takes no further flow/, decided);
  await server.shutdown();
  await first.server.shutdown();
});

test('AH5d without cancelRemainingInstances="false", a flow inside goes on as before: A done, C starts @spec:adhoc-offers-unconnected', async () => {
  const { server, id } = await run('AH5d', adhoc('AH5d', '', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />${flow('g1', 'A', 'C')}`));
  await complete(server, id, 'A', { enough: false });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'C'), 'wait', summary(inst));
  await server.shutdown();
});

test('AH6 an end event reached inside ends it: the rest are cancelled and it goes on once @spec:adhoc-end-event @never:adhoc-end-event', async () => {
  const { server, id } = await run('AH6', adhoc('AH6', '', `<bpmn:userTask id="A" /><bpmn:endEvent id="E" /><bpmn:userTask id="B" />${flow('g1', 'A', 'E')}`));
  await complete(server, id, 'A');
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.notEqual(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// ----------------------------------------------------------------------------------------------- interrupted, read back
test('AH7 an interrupting boundary event on it cancels every activity inside, and the flow leaves by the event only @spec:adhoc-interrupted @never:adhoc-interrupted', async () => {
  const { server, id } = await run('AH7', `<bpmn:process id="AH7" isExecutable="true"><bpmn:startEvent id="S" />
    <bpmn:adHocSubProcess id="Ad"><bpmn:userTask id="A" /><bpmn:userTask id="B" /></bpmn:adHocSubProcess>
    <bpmn:boundaryEvent id="Stop" attachedToRef="Ad"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Stopped" />
    ${flow('f1', 'S', 'Ad')}${flow('f2', 'Ad', 'After')}${flow('f3', 'Stop', 'Stopped')}</bpmn:process>`.replace('<bpmn:process', '<bpmn:message id="M" name="stopAd" /><bpmn:process'));
  await server.engine.throwMessage('stopAd', {}, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'A') + ' ' + st(inst, 'B'), 'cancelled cancelled', summary(inst));
  assert.notEqual(st(inst, 'Ad'), 'wait', summary(inst));
  assert.equal(items(inst, 'Stopped').length, 1, summary(inst));
  assert.equal(items(inst, 'After').length, 0, 'not by its normal flow: ' + summary(inst));
  await server.shutdown();
});

test('AH8 waiting, read back by another server: its activities done there complete it once @spec:adhoc-read-back @never:adhoc-read-back', async () => {
  const first = await run('AH8', adhoc('AH8', '', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />`));
  const { server } = await makeServer({ dir: first.dir, store: first.store });
  await complete(server, first.id, 'A', { enough: false });
  await complete(server, first.id, 'B', { enough: true });
  const inst = await stored(server, first.id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.notEqual(st(inst, 'C'), 'wait', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
  await first.server.shutdown();
});

// ------------------------------------------------------------------------------------------------------- ordering
test('AH10 ordering="Sequential": one activity at a time, in the model\'s order: the next starts when the one before is done, also on another server; done when none is left @spec:adhoc-sequential @never:adhoc-sequential', async () => {
  const first = await run('AH10', adhoc('AH10', 'ordering="Sequential"', `<bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />`));
  const waiting = inst => ['A', 'B', 'C'].filter(el => st(inst, el).split(',').includes('wait'));
  let inst = await stored(first.server, first.id);
  assert.deepEqual(waiting(inst), ['A'], 'only A: ' + summary(inst));
  await complete(first.server, first.id, 'A');
  inst = await stored(first.server, first.id);
  assert.deepEqual(waiting(inst), ['B'], 'then B: ' + summary(inst));
  const { server } = await makeServer({ dir: first.dir, store: first.store });
  await complete(server, first.id, 'B');
  inst = await stored(server, first.id);
  assert.deepEqual(waiting(inst), ['C'], 'read back, then C: ' + summary(inst));
  assert.equal(st(inst, 'Ad'), 'wait');
  await complete(server, first.id, 'C');
  inst = await stored(server, first.id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'A').length + items(inst, 'B').length + items(inst, 'C').length, 3, 'each once: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
  await first.server.shutdown();
});

test('AH10b ordering="Sequential" with a flow inside and a completion condition: A\'s flow to C runs before B starts; the condition ends it early @spec:adhoc-sequential @never:adhoc-sequential', async () => {
  const { server, id } = await run('AH10b', adhoc('AH10b', 'ordering="Sequential"', `${condition('data.enough == true')}<bpmn:userTask id="A" /><bpmn:userTask id="C" /><bpmn:userTask id="B" />${flow('g1', 'A', 'C')}`));
  await complete(server, id, 'A');
  let inst = await stored(server, id);
  assert.equal(st(inst, 'C'), 'wait', summary(inst));
  assert.equal(items(inst, 'B').length, 0, 'B waits for C: ' + summary(inst));
  await complete(server, id, 'C', { enough: true });
  inst = await stored(server, id);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'B').length, 0, 'the condition held: B never starts: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('AH10c ordering="Sequential" with services: each runs once, one after another, and it goes on once @spec:adhoc-sequential', async () => {
  const ran = [];
  const { server, id } = await run('AH10c', adhoc('AH10c', 'ordering="Sequential"', `<bpmn:serviceTask id="A" implementation="work" /><bpmn:serviceTask id="B" implementation="work" />`), {}, { work: async (input, ctx) => { ran.push(ctx.item.elementId); return {}; } });
  const inst = await stored(server, id);
  assert.deepEqual(ran, ['A', 'B']);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// ------------------------------------------------------------------------------------- round 8's gaps (elements/Tasks.ts)
const camunda = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;

test('AH11 a business rule task whose decision is not there fails its step, saying which; the case runs on, and the step retried once the decision is there goes on once @spec:decision-missing-fails @never:decision-missing-fails', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'AH11.bpmn'), `${camunda}<bpmn:process id="AH11" isExecutable="true"><bpmn:startEvent id="S" />
    <bpmn:businessRuleTask id="R" camunda:decisionRef="loanApproval" camunda:resultVariable="loan" camunda:mapDecisionResult="singleResult" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'R')}${flow('f2', 'R', 'After')}</bpmn:process></bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  await server.engine.start('AH11', { credit_score: 800, income: 60000 }).catch(() => null);
  let [inst] = await server.dataStore.findInstances({ name: 'AH11' }, 'full');
  assert.equal(inst.status, 'running', 'not ended: ' + summary(inst));
  assert.equal(st(inst, 'R'), 'error', summary(inst));
  assert.match(JSON.stringify(items(inst, 'R')[0].statusDetails ?? {}), /Decision 'loanApproval' not found/);
  assert.equal(items(inst, 'After').length, 0, 'it does not go on: ' + summary(inst));
  fs.copyFileSync(new URL('./fixtures/dmn/loanApproval.dmn.xml', import.meta.url), path.join(dir, 'loanApproval.dmn.xml'));
  await server.engine.retry({ id: inst.id, 'items.elementId': 'R', 'items.status': 'error' });
  inst = await stored(server, inst.id);
  assert.equal(st(inst, 'R'), 'end', summary(inst));
  assert.ok(inst.data.loan, 'evaluated: ' + JSON.stringify(inst.data));
  assert.equal(items(inst, 'After').length, 1, 'After once: ' + summary(inst));
  await server.shutdown();
});

test('AH12 a service that made its task wait, read back by another server: the invoke there answers it, the service not called again, and it goes on once @spec:service-wait-read-back @never:service-wait-read-back', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'AH12.bpmn'), `${camunda}<bpmn:process id="AH12" isExecutable="true"><bpmn:startEvent id="S" />
    <bpmn:serviceTask id="T" camunda:delegateExpression="later" /><bpmn:userTask id="After" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}</bpmn:process></bpmn:definitions>`);
  let calls = 0;
  const services = { later: async (input, context) => { calls++; context.item.context.action = NODE_ACTION.wait; return {}; } };
  const first = await makeServer({ dir, services });
  const { id } = await first.server.engine.start('AH12', {});
  const { server } = await makeServer({ dir, store: first.store, services });
  await server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, { answer: 42 });
  const inst = await stored(server, id);
  assert.equal(calls, 1, 'the service is not called again');
  assert.equal(st(inst, 'T'), 'end', summary(inst));
  assert.equal(inst.data.answer, 42);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
  await first.server.shutdown();
});
