// @features: engine-api, upgrade-running, messages-signals
// Specs (docs/specs.yaml), verified: probing round 24, server/Engine.ts by the branches no test took: what a call that
// fails leaves (its lock, the error its caller gets, a process.exception listener that throws), a call naming no case,
// engine.upgrade and upgradeRunning when one case fails, a signal whose first receiver ends another's case, a signal
// delivered again, and the engine with its cache (CacheManager) on.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as owf from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const { MemoryDocumentStore } = owf;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = (id, body, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D_${id}" targetNamespace="t">${extra}
<bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
const TWO_TASKS = model('Two', `<bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'B')}${flow('f3', 'B', 'E')}`);
// two waits for one signal, both ways ending the case (a terminate end event)
const BOTH_WAIT = model('BothWait', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="P" />
  <bpmn:intermediateCatchEvent id="C1"><bpmn:signalEventDefinition signalRef="G" /></bpmn:intermediateCatchEvent>
  <bpmn:intermediateCatchEvent id="C2"><bpmn:signalEventDefinition signalRef="G" /></bpmn:intermediateCatchEvent>
  <bpmn:endEvent id="T1"><bpmn:terminateEventDefinition /></bpmn:endEvent><bpmn:endEvent id="T2"><bpmn:terminateEventDefinition /></bpmn:endEvent>
  ${flow('f1', 'S', 'P')}${flow('f2', 'P', 'C1')}${flow('f3', 'P', 'C2')}${flow('f4', 'C1', 'T1')}${flow('f5', 'C2', 'T2')}`,
  '<bpmn:signal id="G" name="go" />');
// starts on the signal 'kick'
const ON_KICK = model('OnKick', `<bpmn:startEvent id="S"><bpmn:signalEventDefinition signalRef="K" /></bpmn:startEvent><bpmn:userTask id="T" />
  ${flow('f1', 'S', 'T')}`, '<bpmn:signal id="K" name="kick" />');

async function serverWith(extra = {}) {
    const dir = definitionsFolder();
    for (const [name, xml] of Object.entries({ Two: TWO_TASKS, BothWait: BOTH_WAIT, OnKick: ON_KICK })) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
    return (await makeServer({ dir, store: new MemoryDocumentStore(), locks: { retryDelay: 10, maxTries: 3 }, extra: { addOns: () => [], ...extra } })).server;
}
const itemOf = (execution, elementId) => execution.instance.items.find(i => i.elementId === elementId);
const full = async (server, id) => (await server.dataStore.findInstances({ id }, 'full'))[0];

test('a call that fails leaves its case free: the next call on it goes, at once @spec:call-fails-free @never:call-fails-free', async () => {
    const server = await serverWith();
    const { id } = await server.engine.start('Two', {});
    const a = (await full(server, id)).items.find(i => i.elementId === 'A');
    // a call on the case that fails after taking its lock (the item is not waiting: it was completed)
    await server.engine.invoke({ 'items.id': a.id }, {});
    await assert.rejects(() => server.engine.invoke({ 'items.id': a.id }, {}), /not waiting|wait/i);
    await assert.rejects(() => server.engine.raiseError({ 'items.id': a.id }, 'E1'), /wait/i);
    const b = (await full(server, id)).items.find(i => i.elementId === 'B');
    const t0 = Date.now();
    const done = await server.engine.invoke({ 'items.id': b.id }, {});
    assert.equal(done.instance.status, 'end', 'the next call went');
    assert.ok(Date.now() - t0 < 2000, 'not after a stale lock');
    await server.shutdown();
});

test('a call that fails: its caller gets its error, even when a process.exception listener throws @spec:call-fails-free @never:call-fails-free', async () => {
    const server = await serverWith();
    const seen = [];
    server.listener.on('process.exception', ({ context, error }) => { seen.push('exception'); throw new Error('the listener broke'); });
    const { id } = await server.engine.start('Two', {});
    const a = (await full(server, id)).items.find(i => i.elementId === 'A');
    await server.engine.invoke({ 'items.id': a.id }, {});
    await assert.rejects(() => server.engine.invoke({ 'items.id': a.id }, {}), err => !/the listener broke/.test(err.message));
    assert.ok(seen.length >= 1, 'the listener was told');
    await server.shutdown();
});

test('a call naming no case fails saying so: get, cancel, updateData, startEvent, restart, invoke, assign @spec:call-no-case @never:call-no-case', async () => {
    const server = await serverWith();
    const none = { id: 'no-such-case' };
    const calls = {
        get: () => server.engine.get(none),
        cancel: () => server.engine.cancel(none),
        updateData: () => server.engine.updateData(none, { a: 1 }),
        startEvent: () => server.engine.startEvent('no-such-case', 'S', {}),
        restart: () => server.engine.restart({ 'items.id': 'no-such-item' }, {}, null),
        invoke: () => server.engine.invoke({ 'items.id': 'no-such-item' }, {}),
        assign: () => server.engine.assign({ 'items.id': 'no-such-item' }, {}, {}, null),
    };
    const said = {};
    for (const [name, call] of Object.entries(calls)) {
        try { await call(); said[name] = 'answered'; }
        catch (error) { said[name] = error?.message ?? String(error); }
    }
    for (const [name, message] of Object.entries(said)) {
        assert.notEqual(message, 'answered', `${name} fails`);
        assert.doesNotMatch(message, /Cannot read properties|undefined|null \(reading/, `${name}: ${message}`);
        assert.match(message, /no-such-(case|item)|no items|not found|no instance/i, `${name} names what it did not find: ${message}`);
    }
    // the lock of a case named but not there is free
    assert.equal(server.engine.status().running, 0);
    await server.shutdown();
});

test('engine.upgrade when one case cannot be moved: the others are, and it says which failed @spec:engine-upgrade-fails @never:engine-upgrade-fails', async () => {
    const server = await serverWith();
    const ids = [];
    for (let n = 0; n < 3; n++) ids.push((await server.engine.start('Two', {})).id);
    const ds = server.dataStore;
    const update = ds.updateInstanceSource.bind(ds);
    ds.updateInstanceSource = async (id, ...rest) => { if (id === ids[0]) throw new Error('the store refused'); return update(id, ...rest); };
    const answer = await server.engine.upgrade('Two', []);
    ds.updateInstanceSource = update;
    assert.ok(!Array.isArray(answer) && answer.errors, 'answered with errors, as before');
    assert.deepEqual([...answer.upgraded].sort(), [ids[1], ids[2]].sort(), 'the others moved');
    assert.match(String(answer.errors), new RegExp(`${ids[0]} \\(the store refused\\)`), 'the failed one named, and why');
    assert.deepEqual(answer.failed, [{ instanceId: ids[0], error: 'the store refused' }], 'as data too (an Error does not cross JSON)');
    assert.equal((await full(server, ids[1])).source, (await full(server, ids[2])).source);
    // its lock is free
    const a = (await full(server, ids[0])).items.find(i => i.elementId === 'A');
    assert.equal((await server.engine.invoke({ 'items.id': a.id }, {})).instance.id, ids[0]);
    await server.shutdown();
});

test('engine.upgrade when another call holds a case past the lock\'s wait: the others move, that one is named @spec:engine-upgrade-fails @never:engine-upgrade-fails', async () => {
    const server = await serverWith();
    const ids = [];
    for (let n = 0; n < 2; n++) ids.push((await server.engine.start('Two', {})).id);
    await server.engine.lockManager.lock(ids[0]);
    let answer;
    try { answer = await server.engine.upgrade('Two', []); }
    finally { await server.engine.lockManager.release(ids[0]); }
    assert.deepEqual(answer.upgraded, [ids[1]]);
    assert.equal(answer.failed.length, 1);
    assert.equal(answer.failed[0].instanceId, ids[0]);
    await server.shutdown();
});

test('upgradeRunning when one case cannot be moved: reported failed, the others moved @spec:upgrade-running-moves', async () => {
    const server = await serverWith();
    const ids = [];
    for (let n = 0; n < 2; n++) ids.push((await server.engine.start('Two', {})).id);
    // the saved model, changed (a new source): both cases are behind it
    const source = (await server.definitions.getSource('Two')).replace('<bpmn:userTask id="B" />', '<bpmn:userTask id="B" name="Check" />');
    await server.definitions.save('Two', source, null);
    const ds = server.dataStore;
    const update = ds.updateInstanceSource.bind(ds);
    ds.updateInstanceSource = async (id, ...rest) => { if (id === ids[0]) throw new Error('the store refused'); return update(id, ...rest); };
    const [report] = await server.engine.upgradeRunning(['Two']);
    ds.updateInstanceSource = update;
    const by = Object.fromEntries(report.instances.map(i => [i.instanceId, i]));
    assert.equal(by[ids[0]].outcome, 'failed');
    assert.match(by[ids[0]].detail, /the store refused/);
    assert.equal(by[ids[1]].outcome, 'upgraded');
    await server.shutdown();
});

test('a signal whose first receiver ends the case of a second: the second is passed over, not a failure @spec:signal-receiver-gone @never:signal-receiver-gone', async () => {
    const server = await serverWith();
    const { id } = await server.engine.start('BothWait', {});
    assert.equal((await full(server, id)).items.filter(i => i.status === 'wait').length, 2);
    const reached = await server.engine.throwSignal('go', {}, {});
    assert.equal(reached.length, 1, 'one reached; the other was no longer waiting');
    assert.equal((await full(server, id)).status, 'end');
    await server.shutdown();
});

test('a signal delivered again (the same key) does not start its process again @spec:outbox-left-delivered @never:outbox-left-delivered', async () => {
    const server = await serverWith();
    await server.engine.throwSignal('kick', {}, {}, null, { messageKey: 'signal:k1' });
    await server.engine.throwSignal('kick', {}, {}, null, { messageKey: 'signal:k1' });
    assert.equal((await server.dataStore.findInstances({ name: 'OnKick' }, 'summary')).length, 1, 'once');
    await server.engine.throwSignal('kick', {}, {}, null, { messageKey: 'signal:k2' });
    assert.equal((await server.dataStore.findInstances({ name: 'OnKick' }, 'summary')).length, 2, 'another key: another start');
    await server.shutdown();
});

test('with its cache on (CacheManager), a case runs as without it: started, invoked, cancelled, ended @spec:engine-cache @never:engine-cache', async () => {
    assert.ok(owf.CacheManager, 'CacheManager is exported');
    const server = await serverWith({ cacheManager: s => new owf.CacheManager(s) });
    const first = await server.engine.start('Two', { n: 1 });
    const a = itemOf(first, 'A');
    const second = await server.engine.invoke({ 'items.id': a.id }, { n: 2 });
    assert.equal(itemOf(second, 'A').status, 'end');
    assert.equal(itemOf(second, 'B').status, 'wait');
    assert.equal((await full(server, first.id)).data.n, 2, 'saved');
    const ended = await server.engine.invoke({ 'items.id': itemOf(second, 'B').id }, {});
    assert.equal(ended.instance.status, 'end');
    // a call that fails drops the case from the cache: the next one reads what was saved
    const other = await server.engine.start('Two', {});
    await assert.rejects(() => server.engine.invoke({ 'items.id': itemOf(second, 'B').id }, {}));
    const cancelled = await server.engine.cancel({ id: other.id });
    assert.equal(cancelled.instance.status, 'terminated');
    assert.equal((await full(server, other.id)).status, 'terminated');
    await server.shutdown();
});
