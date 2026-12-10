// @features: standard-loop
// A standard loop repeats its step while its loopCondition holds (tested after each round), at most loopMaximum
// times, or until end() is called; its rounds work on the case's data, so the condition reads what a round set; the
// step after it runs once. Found by the engine-semantics review of 2026-12-06 (bpmn-internal
// work/execution-specification/review-2026-12-06.md, Q6): the condition was never read, each round had data of its
// own (<step>.<n>), a loop of automatic steps went round for ever, and an ended loop went on twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const model = (step, loop) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:process id="Loop" isExecutable="true">
  <bpmn:startEvent id="S" />${step(loop)}<bpmn:userTask id="After" />
  <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="W" /><bpmn:sequenceFlow id="f2" sourceRef="W" targetRef="After" />
</bpmn:process></bpmn:definitions>`;
const scriptStep = loop => `<bpmn:scriptTask id="W" scriptFormat="JavaScript">${loop}<bpmn:script>data.n = (data.n||0) + 1;</bpmn:script></bpmn:scriptTask>`;
const userStep = loop => `<bpmn:userTask id="W">${loop}</bpmn:userTask>`;
const until = (condition, attrs = '') => `<bpmn:standardLoopCharacteristics${attrs}><bpmn:loopCondition>${condition}</bpmn:loopCondition></bpmn:standardLoopCharacteristics>`;

async function start(source, data = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Loop.bpmn'), source);
  const { server, store } = await makeServer({ dir });
  const { id } = await server.engine.start('Loop', data);
  return { server, store, dir, id };
}
const read = async (server, id) => server.dataStore.findInstance({ id }, 'full');
const count = (inst, id) => inst.items.filter(i => i.elementId === id).length;

test('a loop of automatic steps ends when its condition no longer holds: the rounds share the case\'s data; After once @spec:loop-condition @never:loop-condition', async () => {
  const { server, id } = await start(model(scriptStep, until('${data.n &lt; 3}')));
  const inst = await read(server, id);
  assert.equal(inst.data.n, 3);
  assert.equal(count(inst, 'W'), 3);
  assert.equal(count(inst, 'f2'), 1, 'the flow after it taken once');
  assert.equal(count(inst, 'After'), 1);
  await server.shutdown();
});

test('loopMaximum: at most that many rounds, whatever the condition says @spec:loop-condition @never:loop-condition', async () => {
  const { server, id } = await start(model(scriptStep, until('${true}', ' loopMaximum="4"')));
  const inst = await read(server, id);
  assert.equal(inst.data.n, 4);
  assert.equal(count(inst, 'After'), 1);
  await server.shutdown();
});

test('a loop of a user task: another round while the condition holds, read back by a new server between rounds @spec:loop-condition @never:loop-condition @spec:readback-loop', async () => {
  const { server, store, dir, id } = await start(model(userStep, until('${data.again == true}')), { again: true });
  await server.engine.invoke({ id, 'items.elementId': 'W', 'items.status': 'wait' }, { again: true });
  await server.shutdown();
  const { server: second } = await makeServer({ dir, store });
  let inst = await read(second, id);
  assert.equal(inst.items.filter(i => i.elementId === 'W' && i.status === 'wait').length, 1, 'the second round waits');
  await second.engine.invoke({ id, 'items.elementId': 'W', 'items.status': 'wait' }, { again: false });
  inst = await read(second, id);
  assert.equal(count(inst, 'W'), 2);
  assert.equal(inst.items.filter(i => i.elementId === 'W' && i.status === 'wait').length, 0);
  assert.equal(count(inst, 'After'), 1);
  await second.shutdown();
});

test('with no condition, end() still ends it (as before 3.9) @spec:loop-condition @never:loop-condition', async () => {
  const step = () => `<bpmn:scriptTask id="W" scriptFormat="JavaScript"><bpmn:standardLoopCharacteristics /><bpmn:script>data.n = (data.n||0) + 1; if (data.n == 2) this.token.loop.end();</bpmn:script></bpmn:scriptTask>`;
  const { server, id } = await start(model(step, ''));
  const inst = await read(server, id);
  assert.equal(count(inst, 'After'), 1);
  assert.ok(inst.data.n >= 2 && inst.data.n <= 3, `rounds: ${inst.data.n}`);
  await server.shutdown();
});
