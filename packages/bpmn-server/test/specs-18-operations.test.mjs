// @features: start-invoke, upgrade-running, timers, messages-signals, parallel-gateway
// Specs (docs/specs.yaml), verified: probing round 18, the rest of the engine's operations (server/Engine.ts), chosen by
// coverage after round 17: deleteInstances, upgrade, upgradeRunning's dry run, stuckJoins, a signal narrowed by a query.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryDocumentStore } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t, cond) => cond
  ? `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${cond}</bpmn:conditionExpression></bpmn:sequenceFlow>`
  : `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const proc = (name, inner, extra = '') => `${head}${extra}<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process></bpmn:definitions>`;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function serverWith(models, options = {}) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, name + '.bpmn'), xml);
  return (await makeServer({ dir, ...options })).server;
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

// ---- deleteInstances

const TIMED = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="Work" />
  <bpmn:boundaryEvent id="Late" attachedToRef="Work" cancelActivity="false"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
  <bpmn:scriptTask id="Remind" scriptFormat="JavaScript"><bpmn:script>globalThis.__d2reminded = (globalThis.__d2reminded || 0) + 1;</bpmn:script></bpmn:scriptTask>
  <bpmn:endEvent id="E" /><bpmn:endEvent id="E2" />
  ${flow('f1', 'S', 'Work')}${flow('f2', 'Work', 'E')}${flow('f3', 'Late', 'Remind')}${flow('f4', 'Remind', 'E2')}`);

test('D1 engine.deleteInstances removes the cases its query matches, saying how many, and no other @spec:engine-delete @never:engine-delete', async () => {
  const server = await serverWith({ D1: TIMED('D1') });
  const a = (await server.engine.start('D1', { region: 'east' })).id;
  const b = (await server.engine.start('D1', { region: 'east' })).id;
  const c = (await server.engine.start('D1', { region: 'west' })).id;
  const { deletedCount } = await server.engine.deleteInstances({ name: 'D1', 'data.region': 'east' });
  assert.equal(deletedCount, 2);
  const left = (await server.dataStore.findInstances({ name: 'D1' }, 'summary')).map(i => i.id);
  assert.deepEqual(left, [c], 'the west case is kept');
  assert.ok(a && b);
  await server.shutdown();
});

test('D2 a deleted case\'s timers are gone with it: nothing fires for it after @spec:engine-delete', async () => {
  globalThis.__d2reminded = 0;
  const server = await serverWith({ D2: TIMED('D2') }, { timers: { forceTimersDelay: 300, precision: 50 } });
  const kept = (await server.engine.start('D2', {})).id;
  const gone = (await server.engine.start('D2', {})).id;
  await server.engine.deleteInstances({ id: gone });
  await wait(900);
  assert.equal(globalThis.__d2reminded, 1, 'only the kept case\'s timer fired');
  assert.equal(st(await stored(server, kept), 'Remind'), 'end');
  await server.shutdown();
});

// ---- upgrade

/** S -> A (user) -> Svc (script writes `version`) -> B (user) -> E; v2 writes 2, and names its last task `last`. */
const VERSIONED = (name, version, last = 'B') => proc(name, `<bpmn:startEvent id="S" /><bpmn:userTask id="A" />
  <bpmn:scriptTask id="Svc" scriptFormat="JavaScript"><bpmn:script>item.data.version = ${version};</bpmn:script></bpmn:scriptTask>
  <bpmn:userTask id="${last}" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'Svc')}${flow('f3', 'Svc', last)}${flow('f4', last, 'E')}`);

async function upgradeServer(name) {
  const server = (await makeServer({ store: new MemoryDocumentStore(), dir: definitionsFolder() })).server;
  server.dataStore.saveSource = true;
  await server.definitions.save(name, VERSIONED(name, 1), null);
  return server;
}
const at = (server, id, task) => server.engine.invoke({ id, 'items.elementId': task, 'items.status': 'wait' }, {});

test('U1 engine.upgrade moves the model\'s cases onto its saved source: a running one runs it from where it is @spec:engine-upgrade', async () => {
  const server = await upgradeServer('U1');
  const id = (await server.engine.start('U1', {})).id;
  await server.definitions.save('U1', VERSIONED('U1', 2), null);
  const upgraded = await server.engine.upgrade('U1', []);
  assert.deepEqual(upgraded, [id]);
  await at(server, id, 'A');
  assert.equal((await stored(server, id)).data.version, 2, 'the saved version ran');
  await server.shutdown();
});

test('U2 engine.upgrade with node ids leaves the cases that have reached any of them @spec:engine-upgrade @never:engine-upgrade', async () => {
  const server = await upgradeServer('U2');
  const early = (await server.engine.start('U2', {})).id;
  const past = (await server.engine.start('U2', {})).id;
  await at(server, past, 'A');
  await server.definitions.save('U2', VERSIONED('U2', 2), null);
  const upgraded = await server.engine.upgrade('U2', ['Svc']);
  assert.deepEqual(upgraded, [early]);
  const kept = await stored(server, past);
  assert.match(kept.source, /item\.data\.version = 1/, 'its source kept');
  await server.shutdown();
});

test('U3 engine.upgrade leaves an ended case\'s source, the record of what ran, as upgradeRunning does @spec:engine-upgrade-ended', { todo: 'a decision (docs/specs.yaml engine-upgrade-ended): upgrade rewrites the ended cases too' }, async () => {
  const server = await upgradeServer('U3');
  const done = (await server.engine.start('U3', {})).id;
  await at(server, done, 'A');
  await at(server, done, 'B');
  assert.equal((await stored(server, done)).status, 'end');
  await server.definitions.save('U3', VERSIONED('U3', 2), null);
  const upgraded = await server.engine.upgrade('U3', []);
  assert.deepEqual(upgraded, [], 'none to move');
  assert.match((await stored(server, done)).source, /item\.data\.version = 1/, 'the source it ran');
  await server.shutdown();
});

test('U4 upgradeRunning with dryRun says what would change and changes nothing @spec:upgrade-running-dry @never:upgrade-running-dry', async () => {
  const server = await upgradeServer('U4');
  const id = (await server.engine.start('U4', {})).id;
  await server.definitions.save('U4', VERSIONED('U4', 2), null);
  const [report] = await server.engine.upgradeRunning(['U4'], { dryRun: true });
  assert.deepEqual(report.instances.map(i => [i.instanceId, i.outcome]), [[id, 'would-upgrade']]);
  assert.match((await stored(server, id)).source, /item\.data\.version = 1/);
  await server.shutdown();
});

// ---- stuckJoins

/** S -> X (exclusive: go) -> [ P1 -> J ] or straight to J; S also -> P2 -> J: the parallel join J waits for P1, bypassed. */
const BYPASS = name => proc(name, `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Fork" />
  <bpmn:exclusiveGateway id="X" default="skip" /><bpmn:userTask id="P1" /><bpmn:userTask id="P2" />
  <bpmn:parallelGateway id="J" name="Both done" /><bpmn:endEvent id="E" />
  ${flow('f0', 'S', 'Fork')}${flow('a', 'Fork', 'X')}${flow('b', 'Fork', 'P2')}
  ${flow('go', 'X', 'P1', '$(data.go)')}${flow('skip', 'X', 'J')}${flow('p1', 'P1', 'J')}${flow('p2', 'P2', 'J')}${flow('fe', 'J', 'E')}`);

test('J1 engine.stuckJoins lists the running cases held at a join nothing can reach any more, each join once (it was listed for each branch arrived) @spec:stuck-joins @never:stuck-joins', async () => {
  const server = await serverWith({ J1: BYPASS('J1') });
  const stuck = (await server.engine.start('J1', { go: false })).id;
  const open = (await server.engine.start('J1', { go: false })).id;
  const fine = (await server.engine.start('J1', { go: true })).id;
  await at(server, stuck, 'P2');
  // `open`: P2 still waits, so a token may still come; `fine`: P1 and P2 wait
  const listed = await server.engine.stuckJoins({ name: 'J1' });
  const inst = await stored(server, stuck);
  assert.deepEqual(listed.map(s => s.instanceId), [stuck], summary(inst));
  // two branches reached J (the bypass, and P2 done): one entry for it, since the first came
  assert.deepEqual(listed[0].joins.map(j => [j.elementId, j.name]), [['J', 'Both done']], 'one each join');
  assert.ok(listed[0].joins[0].since);
  assert.ok(![open, fine].some(id => listed.some(s => s.instanceId === id)));
  await server.shutdown();
});

// ---- a signal narrowed by a query

test('S1 a signal thrown with a query reaches only the waiting cases it matches @spec:signal-query @never:signal-query', async () => {
  const body = proc('S1', `<bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="Hear"><bpmn:signalEventDefinition signalRef="Sig" /></bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'Hear')}${flow('f2', 'Hear', 'E')}`, `<bpmn:signal id="Sig" name="closing" />`);
  const server = await serverWith({ S1: body });
  const east = (await server.engine.start('S1', { region: 'east' })).id;
  const west = (await server.engine.start('S1', { region: 'west' })).id;
  await server.engine.throwSignal('closing', { at: 'noon' }, { 'data.region': 'east' });
  const e = await stored(server, east), w = await stored(server, west);
  assert.equal(e.status, 'end', summary(e));
  assert.equal(e.data.at, 'noon');
  assert.equal(st(w, 'Hear'), 'wait', summary(w));
  await server.shutdown();
});
