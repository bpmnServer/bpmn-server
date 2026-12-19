// @features: complex-gateway, link-event
// Specs (docs/specs.yaml), verified: probing round 12, the two elements the model check reported unsupported until
// 3.9.3. Link events (BPMN 10.4.5): a link throw goes on at the catch of its name, in its own process or sub-process,
// as by a sequence flow. The complex gateway (BPMN 13.3.5, table 13.5): an activation condition over the tokens on its
// incoming flows, then two phases, waiting for start and waiting for reset.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond = null) => cond
  ? `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${cond}</bpmn:conditionExpression></bpmn:sequenceFlow>`
  : `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const linkThrow = (id, name) => `<bpmn:intermediateThrowEvent id="${id}"><bpmn:linkEventDefinition name="${name}" /></bpmn:intermediateThrowEvent>`;
const linkCatch = (id, name) => `<bpmn:intermediateCatchEvent id="${id}"><bpmn:linkEventDefinition name="${name}" /></bpmn:intermediateCatchEvent>`;

async function run(name, body, data = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}<bpmn:process id="${name}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`);
  const made = await makeServer({ dir });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const complete = (server, id, el, data = {}) => server.engine.invoke({ id, 'items.elementId': el, 'items.status': 'wait' }, data);

// ------------------------------------------------------------------------------------------------------- link events
const linked = `<bpmn:startEvent id="S" /><bpmn:userTask id="T1" />${linkThrow('Go', 'Next')}
  ${linkCatch('Land', 'Next')}<bpmn:userTask id="T2" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'T1')}${flow('f2', 'T1', 'Go')}${flow('f3', 'Land', 'T2')}${flow('f4', 'T2', 'E')}`;

test('LK1 a link throw goes on at the link catch of its name, once, and the case ends there @spec:link-event @never:link-event', async () => {
  const { server, id } = await run('LK1', linked);
  await complete(server, id, 'T1');
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Go'), 'end', summary(inst));
  assert.equal(st(inst, 'Land'), 'end', 'the catch passes, it does not wait: ' + summary(inst));
  assert.equal(st(inst, 'T2'), 'wait', 'once: ' + summary(inst));
  assert.equal(inst.status, 'running', summary(inst));
  await complete(server, id, 'T2');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('LK2 a link in a sub-process goes on at the catch of its name in that sub-process, not one of the same name outside @spec:link-event-scope @never:link-event-scope', async () => {
  const { server, id } = await run('LK2', `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sp"><bpmn:startEvent id="S2" />${linkThrow('Go', 'Next')}${linkCatch('In', 'Next')}<bpmn:userTask id="Inside" />
      ${flow('g1', 'S2', 'Go')}${flow('g2', 'In', 'Inside')}</bpmn:subProcess>
    ${linkCatch('Out', 'Next')}<bpmn:userTask id="Outside" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sp')}${flow('f2', 'Sp', 'After')}${flow('f3', 'Out', 'Outside')}`);
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Inside'), 'wait', summary(inst));
  assert.equal(items(inst, 'Outside').length, 0, 'the catch outside is not reached: ' + summary(inst));
  await server.shutdown();
});

test('LK3 a case that went along a link, read back by another server, goes on @spec:link-event-read-back', async () => {
  const first = await run('LK3', linked); const { server, id, dir } = first;
  await complete(server, id, 'T1');
  await server.shutdown();
  const other = await makeServer({ dir, store: first.store });
  await complete(other.server, id, 'T2');
  const inst = await stored(other.server, id);
  assert.equal(inst.status, 'end', summary(inst));
  assert.equal(st(inst, 'Land'), 'end', summary(inst));
  await other.server.shutdown();
});

// -------------------------------------------------------------------------------------------------- complex gateway
/** A parallel split to the user tasks A, B and C, all three into the complex gateway Cx; out of it, After while waiting
 *  for start, Late at the reset. */
const complex = (name, activation, out = null) => `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="P" />
  <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />
  <bpmn:complexGateway id="Cx">${activation ? `<bpmn:activationCondition xsi:type="bpmn:tFormalExpression">${activation}</bpmn:activationCondition>` : ''}</bpmn:complexGateway>
  <bpmn:userTask id="After" /><bpmn:userTask id="Late" />
  ${flow('f0', 'S', 'P')}${flow('fp1', 'P', 'A')}${flow('fp2', 'P', 'B')}${flow('fp3', 'P', 'C')}
  ${flow('fa', 'A', 'Cx')}${flow('fb', 'B', 'Cx')}${flow('fc', 'C', 'Cx')}
  ${out ?? `${flow('fx', 'Cx', 'After', '${item.waitingForStart}')}${flow('fy', 'Cx', 'Late', '${!item.waitingForStart}')}`}`;

test('CX1 two of three: the activation condition holds at the second token; the gateway goes on once, then resets at the third, by the flows that hold then @spec:complex-gateway-activation @never:complex-gateway-activation @spec:complex-gateway-reset @never:complex-gateway-reset', async () => {
  const { server, id } = await run('CX1', complex('CX1', '${item.activationCount >= 2}'));
  await complete(server, id, 'A');
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'one token: the condition does not hold: ' + summary(inst));
  await complete(server, id, 'C');
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', 'activated at the second: ' + summary(inst));
  assert.equal(items(inst, 'Late').length, 0, summary(inst));
  await complete(server, id, 'B');
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, 'the third does not activate it again: ' + summary(inst));
  assert.equal(st(inst, 'Late'), 'wait', 'it resets, by the flow whose condition holds then: ' + summary(inst));
  await complete(server, id, 'After');
  await complete(server, id, 'Late');
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

test('CX2 the activation condition reads the tokens by flow: it waits for A whatever else arrives @spec:complex-gateway-counts', async () => {
  const { server, id } = await run('CX2', complex('CX2', "${(item.activationCounts['fa'] ?? 0) >= 1 &amp;&amp; item.activationCount >= 2}"));
  await complete(server, id, 'B');
  await complete(server, id, 'C');
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'B and C, no A: ' + summary(inst));
  await complete(server, id, 'A');
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', 'A arrived: activated, with all three: ' + summary(inst));
  assert.equal(items(inst, 'Late').length, 0, 'it took a token from all three: no reset with nothing to take: ' + summary(inst));
  await server.shutdown();
});

test('CX3 activated with no flow that holds and no default: the step fails, as an exclusive gateway does @spec:complex-gateway-no-way-out @never:complex-gateway-no-way-out', async () => {
  const { server, id } = await run('CX3', complex('CX3', '${item.activationCount >= 2}',
    `${flow('fx', 'Cx', 'After', '${data.never === true}')}`));
  await complete(server, id, 'A');
  await assert.rejects(complete(server, id, 'B'), /no way out/);
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  assert.ok(items(inst, 'Cx').some(i => i.status === 'error'), 'the gateway is error: ' + summary(inst));
  await server.shutdown();
});

test('CX4 without an activation condition it joins as an inclusive join: once all that can arrive have @spec:complex-gateway-no-condition @never:complex-gateway-no-condition', async () => {
  const { server, id } = await run('CX4', complex('CX4', null, `${flow('fx', 'Cx', 'After')}`));
  await complete(server, id, 'A');
  await complete(server, id, 'B');
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'C can still arrive: ' + summary(inst));
  await complete(server, id, 'C');
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, 'once: ' + summary(inst));
  await server.shutdown();
});

test('CX5 waiting for reset, read back by another server: the third token resets it, it does not start it again @spec:complex-gateway-read-back @never:complex-gateway-read-back', async () => {
  const first = await run('CX5', complex('CX5', '${item.activationCount >= 2}')); const { server, id, dir } = first;
  await complete(server, id, 'A');
  await complete(server, id, 'B');
  const saved = (await stored(server, id)).items.find(i => i.elementId === 'Cx' && i.complex);
  assert.deepEqual(saved?.complex, { waitingForStart: false, consumed: ['fb', 'fa'] }, 'saved: it waits for reset, and the flows it took from');
  await server.shutdown();
  const other = await makeServer({ dir, store: first.store });
  await complete(other.server, id, 'C');
  const inst = await stored(other.server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(st(inst, 'Late'), 'wait', 'it reset there: ' + summary(inst));
  await other.server.shutdown();
});

test('CX6 in a loop: having taken a token from every flow, it has nothing to reset with; the next pass activates it again @spec:complex-gateway-loop @never:complex-gateway-loop', async () => {
  const { server, id } = await run('CX6', `<bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="M" /><bpmn:parallelGateway id="P" />
    <bpmn:userTask id="A" /><bpmn:userTask id="B" />
    <bpmn:complexGateway id="Cx"><bpmn:activationCondition xsi:type="bpmn:tFormalExpression">\${item.activationCount >= 2}</bpmn:activationCondition></bpmn:complexGateway>
    <bpmn:userTask id="After" /><bpmn:exclusiveGateway id="Again" default="fend" /><bpmn:endEvent id="E" />
    ${flow('f0', 'S', 'M')}${flow('fm', 'M', 'P')}${flow('fp1', 'P', 'A')}${flow('fp2', 'P', 'B')}
    ${flow('fa', 'A', 'Cx')}${flow('fb', 'B', 'Cx')}${flow('fx', 'Cx', 'After')}${flow('fz', 'After', 'Again')}
    ${flow('fback', 'Again', 'M', '${data.again === true}')}${flow('fend', 'Again', 'E')}`);
  await complete(server, id, 'A');
  await complete(server, id, 'B');
  await complete(server, id, 'After', { again: true });
  await complete(server, id, 'A');
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, 'the second pass, one token: it waits: ' + summary(inst));
  await complete(server, id, 'B');
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'end,wait', 'activated again: ' + summary(inst));
  await complete(server, id, 'After', { again: false });
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});
