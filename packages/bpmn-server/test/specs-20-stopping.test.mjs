// @features: health-operations, upgrade-running, messages-signals, conditional-event, messaging
// Specs (docs/specs.yaml), verified: probing round 20, what was left in server/Engine.ts after round 19: the calls a
// stopping server still took (upgrade, upgradeRunning), appendOutbox, and a broadcast (a signal, evaluateConditions)
// one of whose receivers fails.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryDocumentStore } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = (id, body, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="D_${id}" targetNamespace="t">${extra}
<bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
async function serverWith(models) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
  return (await makeServer({ dir, store: new MemoryDocumentStore() })).server;
}
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const said = inst => inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
/** S -> A (user) -> E; version 2: S -> A -> B (user) -> E */
const SIMPLE = (id, v2 = false) => model(id, v2
  ? `<bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'B')}${flow('f3', 'B', 'E')}`
  : `<bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'E')}`);
const catching = (id, kind, ref, def) => model(id, `<bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="W"><bpmn:${kind}EventDefinition ${kind}Ref="${ref}" /></bpmn:intermediateCatchEvent>
  <bpmn:userTask id="A" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'A')}${flow('f3', 'A', 'E')}`, def);

// ---- a stopping server

test('C1 a stopping server refuses each call that changes a case, upgrade and upgradeRunning too, and nothing changes; a dry run still answers @spec:shutdown-refuses-calls @never:shutdown-refuses-calls', async () => {
  const server = await serverWith({
    Simple: SIMPLE('Simple'),
    Sig: catching('Sig', 'signal', 'sg', '<bpmn:signal id="sg" name="go" />'),
    Msg: catching('Msg', 'message', 'mg', '<bpmn:message id="mg" name="ping" />'),
  });
  server.dataStore.saveSource = true;
  const simple = (await server.engine.start('Simple', {})).id;
  const sig = (await server.engine.start('Sig', {})).id;
  const msg = (await server.engine.start('Msg', {})).id;
  await server.definitions.save('Simple', SIMPLE('Simple', true), null);	// a new version, for an upgrade to move to
  server.engine.close();
  const refused = {
    upgrade: () => server.engine.upgrade('Simple', []),
    upgradeRunning: () => server.engine.upgradeRunning(['Simple']),
    throwSignal: () => server.engine.throwSignal('go', {}),
    throwMessage: () => server.engine.throwMessage('ping', {}),
    invokeItem: () => server.engine.invokeItem({ id: simple, 'items.elementId': 'A' }, {}),
    evaluateConditions: () => server.engine.evaluateConditions({}),
    appendOutbox: () => server.engine.appendOutbox(simple, [{ kind: 'call', data: {} }]),
  };
  for (const [call, run] of Object.entries(refused))
    await assert.rejects(run(), /shutting down/, call);
  const [dry] = await server.engine.upgradeRunning(['Simple'], { dryRun: true });
  assert.deepEqual(dry.instances.map(i => i.outcome), ['would-upgrade'], 'a dry run only reads: it answers');
  assert.doesNotMatch((await stored(server, simple)).source, /userTask id="B"/, 'its source kept');
  assert.equal((await stored(server, simple)).outbox?.length ?? 0, 0, 'nothing added');
  assert.match(said(await stored(server, sig)), /W:wait/, 'the signal reached none');
  assert.match(said(await stored(server, msg)), /W:wait/, 'the message reached none');
  await server.shutdown();
});

// ---- appendOutbox

test('A1 appendOutbox adds to a saved case\'s outbox, an ended one too, and delivers; no case, or nothing to add: false @spec:engine-append-outbox @never:engine-append-outbox', async () => {
  const server = await serverWith({ Simple: SIMPLE('Simple') });
  const seen = [];
  server.registrations.addOutboxHandler('call', async entry => { seen.push(entry.data); });
  assert.equal(await server.engine.appendOutbox('no-such-case', [{ kind: 'call', data: { n: 0 } }]), false);
  const id = (await server.engine.start('Simple', {})).id;
  assert.equal(await server.engine.appendOutbox(id, []), false, 'nothing to add');
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  assert.equal((await stored(server, id)).status, 'end');
  assert.equal(await server.engine.appendOutbox(id, [{ kind: 'call', data: { n: 1 } }]), true);
  assert.deepEqual(seen, [{ n: 1 }], 'delivered, once: the one for no case was not');
  assert.deepEqual((await stored(server, id)).outbox, [], 'out of the case once delivered');
  await server.shutdown();
});

// ---- a broadcast one of whose receivers fails

test('E1 a signal one of whose receivers fails still reaches the others; the call fails after, saying which @spec:broadcast-receiver-fails @never:broadcast-receiver-fails', async () => {
  const sg = '<bpmn:signal id="sg" name="go" />';
  const startsOn = (id, body) => model(id, `<bpmn:startEvent id="S"><bpmn:signalEventDefinition signalRef="sg" /></bpmn:startEvent>${body}`, sg);
  const bad = `<bpmn:scriptTask id="X" scriptFormat="JavaScript"><bpmn:script>throw new Error('boom');</bpmn:script></bpmn:scriptTask><bpmn:endEvent id="E" />${flow('f1', 'S', 'X')}${flow('f2', 'X', 'E')}`;
  const good = `<bpmn:userTask id="H" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'H')}${flow('f2', 'H', 'E')}`;
  const server = await serverWith({ A1: startsOn('A1', bad), B2: startsOn('B2', good), C3: startsOn('C3', good) });
  await assert.rejects(server.engine.throwSignal('go', {}), err => {
    assert.equal(err.name, 'BroadcastError');
    assert.match(err.message, /A1 at S \(boom\)/, 'it names the one that failed, and why');
    assert.deepEqual(err.failures.map(f => f.receiver), ['A1 at S']);
    assert.equal(err.reached.length, 2, 'with what it reached');
    return true;
  });
  const cases = (await server.dataStore.findInstances({}, 'summary')).map(i => i.name).sort();
  assert.deepEqual(cases, ['A1', 'B2', 'C3'], 'each receiver started');
  await server.shutdown();
});

test('E2 a signal whose waiting case fails as it takes it still reaches the other waiting cases @spec:broadcast-receiver-fails', async () => {
  const sg = '<bpmn:signal id="sg" name="go" />';
  // S -> W (catches the signal) -> X (a script that throws unless data.ok) -> E
  const waits = id => model(id, `<bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="W"><bpmn:signalEventDefinition signalRef="sg" /></bpmn:intermediateCatchEvent>
    <bpmn:scriptTask id="X" scriptFormat="JavaScript"><bpmn:script>if (!data.ok) throw new Error('not ok');</bpmn:script></bpmn:scriptTask>
    <bpmn:userTask id="A" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'X')}${flow('f3', 'X', 'A')}${flow('f4', 'A', 'E')}`, sg);
  const server = await serverWith({ W1: waits('W1') });
  const ids = [];
  for (const ok of [true, false, true]) ids.push((await server.engine.start('W1', { ok })).id);
  await assert.rejects(server.engine.throwSignal('go', {}), err => err.name === 'BroadcastError' && err.failures.length === 1 && /not ok/.test(err.message));
  const states = [];
  for (const id of ids) { const inst = await stored(server, id); states.push(inst.items.find(i => i.elementId === 'X')?.status); }
  assert.deepEqual(states, ['end', 'error', 'end'], 'each waiting case took it; the one that failed shows it');
  await server.shutdown();
});

test('E3 evaluateConditions one of whose processes fails as it starts still starts the others @spec:broadcast-receiver-fails', async () => {
  const cond = `<bpmn:conditionalEventDefinition><bpmn:condition xsi:type="bpmn:tFormalExpression">$(data.go == true)</bpmn:condition></bpmn:conditionalEventDefinition>`;
  const startsOn = (id, body) => model(id, `<bpmn:startEvent id="S">${cond}</bpmn:startEvent>${body}`);
  const bad = `<bpmn:scriptTask id="X" scriptFormat="JavaScript"><bpmn:script>throw new Error('boom');</bpmn:script></bpmn:scriptTask><bpmn:endEvent id="E" />${flow('f1', 'S', 'X')}${flow('f2', 'X', 'E')}`;
  const good = `<bpmn:userTask id="H" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'H')}${flow('f2', 'H', 'E')}`;
  const server = await serverWith({ A1: startsOn('A1', bad), B2: startsOn('B2', good), C3: startsOn('C3', good) });
  await assert.rejects(server.engine.evaluateConditions({ go: true }), err => err.name === 'BroadcastError' && /A1 at S \(boom\)/.test(err.message) && err.reached.length === 2);
  const cases = (await server.dataStore.findInstances({}, 'summary')).map(i => i.name).sort();
  assert.deepEqual(cases, ['A1', 'B2', 'C3'], 'each started');
  await server.shutdown();
});
