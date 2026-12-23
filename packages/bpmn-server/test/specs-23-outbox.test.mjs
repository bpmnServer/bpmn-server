// @features: messaging
// Specs (docs/specs.yaml), verified: probing round 23, the outbox (engine/Outbox.ts), by the branches no test took: an
// entry given up and its Retry after a pass, Discard and Retry on what is not theirs, the Messages page's lists and counts,
// an entry done that a save wrote back, two deliveries of one entry at once, the pass (not overlapping, an add-on's part
// failing, the store failing, more instances than one pass reads), an add-on's outgoing handler, an entry's key replacing.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUTBOX_STATUS, OutboxGiveUp, MemoryDocumentStore } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const DB = 'bpmn_test';
const NS = 'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"';
const flows = (...pairs) => pairs.map(([a, b], i) => `<bpmn:sequenceFlow id="f${i}" sourceRef="${a}" targetRef="${b}" />`).join('');
const WAIT = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="DW" targetNamespace="t">
  <bpmn:process id="Wait" isExecutable="true"><bpmn:startEvent id="S" /><bpmn:userTask id="T" /><bpmn:endEvent id="E" />
  ${flows(['S', 'T'], ['T', 'E'])}</bpmn:process></bpmn:definitions>`;
// throws 'nobodyWaits' (no model takes it), then waits
const THROW = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="DT" targetNamespace="t">
  <bpmn:message id="M" name="nobodyWaits" /><bpmn:signal id="G" name="nobodyListens" />
  <bpmn:process id="Throw" isExecutable="true"><bpmn:startEvent id="S" />
  <bpmn:intermediateThrowEvent id="Msg"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateThrowEvent>
  <bpmn:intermediateThrowEvent id="Sig"><bpmn:signalEventDefinition signalRef="G" /></bpmn:intermediateThrowEvent>
  <bpmn:userTask id="T" />${flows(['S', 'Msg'], ['Msg', 'Sig'], ['Sig', 'T'])}</bpmn:process></bpmn:definitions>`;
// a service that adds to the case's outbox twice under one key
const TWICE = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="DS" targetNamespace="t">
  <bpmn:process id="Twice" isExecutable="true"><bpmn:startEvent id="S" />
  <bpmn:serviceTask id="Book" camunda:delegateExpression="book" /><bpmn:userTask id="T" />
  ${flows(['S', 'Book'], ['Book', 'T'])}</bpmn:process></bpmn:definitions>`;

async function serverWith(services = {}) {
    const dir = definitionsFolder();
    for (const [name, xml] of Object.entries({ Wait: WAIT, Throw: THROW, Twice: TWICE })) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
    const logged = [];
    const { server } = await makeServer({ dir, store: new MemoryDocumentStore(), services, extra: { addOns: () => [] } });
    const log = server.logger.log.bind(server.logger);
    server.logger.log = (...args) => { logged.push(args.join(' ')); return log(...args); };
    return { server, logged };
}
const instances = server => server.dataStore.dbConfiguration.Instance_collection;
const outboxOf = async (server, id) => (await server.dataStore.findInstances({ id }, 'full'))[0].outbox ?? [];
const statusOf = async (server, key) => (await server.dataStore.db.find(DB, OUTBOX_STATUS, { key }))[0];
const due = (server, key) => server.dataStore.db.update(DB, OUTBOX_STATUS, { key }, { $set: { nextAt: new Date(0).toISOString() } });
/** An entry kept in a saved case, as a stop leaves it (saved, not delivered). */
async function left(server, id, entry) {
    const made = { at: new Date().toISOString(), data: {}, ...entry };
    await server.dataStore.db.update(DB, instances(server), { id }, { $push: { outbox: made } });
    return made;
}

test('an entry given up stays in its case for Retry, through the passes after; Retry then delivers it @spec:outbox-retry @never:outbox-retry', async () => {
    const { server } = await serverWith();
    let refuse = true;
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); if (refuse) throw new OutboxGiveUp('the receiver refused it'); });
    const { id } = await server.engine.start('Wait', {});
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:1', data: {} }]);
    assert.equal((await statusOf(server, 'call:1')).status, 'dead');
    await server.outbox.pass();
    await server.outbox.pass();
    assert.deepEqual(seen, ['call:1'], 'a dead entry is not delivered by a pass');
    assert.equal((await outboxOf(server, id)).length, 1, 'still in its case, for Retry');
    refuse = false;
    assert.equal(await server.outbox.retry('call:1'), true);
    await server.outbox.pass();
    assert.equal((await statusOf(server, 'call:1')).status, 'sent', 'Retry delivered it');
    assert.deepEqual(await outboxOf(server, id), [], 'out of its case once sent');
    await server.shutdown();
});

test('Discard gives up an entry that failed, for good: out of its case, not delivered by the passes after, not retried @spec:outbox-discard @never:outbox-discard', async () => {
    const { server } = await serverWith();
    let refuse = true;
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); if (refuse) throw new Error('the receiver is down'); });
    const { id } = await server.engine.start('Wait', {});
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:2', data: {} }]);
    assert.equal((await statusOf(server, 'call:2')).status, 'failed');
    assert.equal(await server.outbox.discard('call:2', 'not wanted'), true);
    const status = await statusOf(server, 'call:2');
    assert.equal(status.status, 'dead');
    assert.equal(status.lastError, 'not wanted', 'with why');
    assert.deepEqual(await outboxOf(server, id), [], 'out of its case');
    assert.equal(await server.outbox.retry('call:2'), false, 'given up for good: Retry has nothing to send');
    refuse = false;
    await due(server, 'call:2');
    await server.outbox.pass();
    assert.deepEqual(seen, ['call:2'], 'not delivered after it was discarded');
    assert.equal((await statusOf(server, 'call:2')).status, 'dead');
    await server.shutdown();
});

test('Retry and Discard answer false for what is not theirs: an entry sent, a key no one has; Retry of a pending one too @spec:outbox-discard @never:outbox-discard', async () => {
    const { server } = await serverWith();
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); });
    const { id } = await server.engine.start('Wait', {});
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:3', data: {} }]);
    assert.equal((await statusOf(server, 'call:3')).status, 'sent');
    assert.equal(await server.outbox.discard('call:3'), false, 'a sent one is not discarded');
    assert.equal((await statusOf(server, 'call:3')).status, 'sent', 'it stays sent');
    assert.equal(await server.outbox.retry('call:3'), false, 'a sent one is not sent again');
    assert.equal(await server.outbox.retry('nobody:1'), false);
    assert.equal(await server.outbox.discard('nobody:1'), false);
    await left(server, id, { key: 'call:4', kind: 'call' });
    assert.equal(await server.outbox.retry('call:4'), false, 'pending: nothing to retry, the pass delivers it');
    assert.deepEqual(seen, ['call:3']);
    await server.shutdown();
});

test('the Messages page\'s list and counts: pending (no status yet), waiting (no handler), by status and by kind @spec:outbox-list', async () => {
    const { server } = await serverWith();
    server.registrations.addOutboxHandler('call', entry => { if (entry.data.fail) throw new Error('down'); });
    const { id } = await server.engine.start('Wait', {});
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:ok', data: {} }, { kind: 'call', key: 'call:bad', data: { fail: true } }]);
    await left(server, id, { key: 'call:left', kind: 'call' });
    await left(server, id, { key: 'odd:1', kind: 'odd' });
    const keys = list => list.map(e => e.key).sort();
    assert.deepEqual(keys(await server.outbox.list()), ['call:bad', 'call:left', 'call:ok', 'odd:1'], 'all of them');
    const pending = await server.outbox.list({ status: 'pending' });
    assert.deepEqual(keys(pending), ['call:left', 'odd:1'], 'pending: those with no status yet');
    assert.equal(pending.find(e => e.key === 'odd:1').status, 'waiting', 'nothing handles its kind');
    assert.equal(pending.find(e => e.key === 'call:left').status, 'pending');
    assert.deepEqual(keys(await server.outbox.list({ status: 'failed' })), ['call:bad']);
    assert.deepEqual(keys(await server.outbox.list({ kind: 'odd' })), ['odd:1'], 'by kind');
    assert.deepEqual(keys(await server.outbox.list({ kind: 'call' })), ['call:bad', 'call:left', 'call:ok']);
    assert.equal((await server.outbox.list({ limit: 2 })).length, 2, 'at most limit');
    const counts = await server.outbox.counts();
    assert.deepEqual(counts, { pending: 2, sending: 0, sent: 1, failed: 1, dead: 0, superseded: 0 });
    await server.shutdown();
});

test('an entry done that a save wrote back into its case is taken out by the pass, not delivered again @spec:outbox-done-once @never:outbox-done-once', async () => {
    const { server } = await serverWith();
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); });
    server.registrations.addOutboxHandler('snap', () => 'superseded');
    const { id } = await server.engine.start('Wait', {});
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:5', data: {} }, { kind: 'snap', key: 'snap:1', data: {} }]);
    assert.equal((await statusOf(server, 'snap:1')).status, 'superseded');
    // the case's next save writes them back (its copy, from before they were taken out)
    await left(server, id, { key: 'call:5', kind: 'call' });
    await left(server, id, { key: 'snap:1', kind: 'snap' });
    assert.equal(await server.outbox.pass(), 0, 'none sent by this pass');
    assert.deepEqual(seen, ['call:5'], 'once');
    assert.deepEqual(await outboxOf(server, id), [], 'taken out');
    await server.shutdown();
});

test('two deliveries of one entry at once (after its save, and a pass): it is handled once @spec:outbox-lease @never:outbox-lease', async () => {
    const { server } = await serverWith();
    const seen = [];
    let open;
    const gate = new Promise(r => { open = r; });
    server.registrations.addOutboxHandler('call', async entry => { seen.push(entry.key); await gate; });
    const { id } = await server.engine.start('Wait', {});
    const entry = await left(server, id, { key: 'call:6', kind: 'call' });
    const both = Promise.all([server.outbox.deliver(id, entry), server.outbox.deliver(id, entry)]);
    await new Promise(r => setTimeout(r, 50));
    open();
    const answers = (await both).sort();
    assert.deepEqual(answers, ['held', 'sent']);
    assert.deepEqual(seen, ['call:6'], 'once');
    await server.shutdown();
});

test('a pass does not overlap itself, and none runs on a server shutting down @spec:outbox-pass @never:outbox-pass', async () => {
    const { server } = await serverWith();
    const seen = [];
    let open;
    const gate = new Promise(r => { open = r; });
    server.registrations.addOutboxHandler('call', async entry => { seen.push(entry.key); await gate; });
    const { id } = await server.engine.start('Wait', {});
    await left(server, id, { key: 'call:7', kind: 'call' });
    const first = server.outbox.pass();
    await new Promise(r => setTimeout(r, 50));
    assert.equal(await server.outbox.pass(), 0, 'a second pass while one runs does nothing');
    open();
    assert.equal(await first, 1);
    assert.deepEqual(seen, ['call:7']);
    await left(server, id, { key: 'call:8', kind: 'call' });
    server.shuttingDown = true;
    assert.equal(await server.outbox.pass(), 0, 'shutting down: no pass');
    server.shuttingDown = false;
    assert.deepEqual(seen, ['call:7']);
    await server.shutdown();
});

test('an add-on\'s part of the pass that fails is logged; the others run, and the next pass too @spec:outbox-pass @never:outbox-pass', async () => {
    const { server, logged } = await serverWith();
    const ran = [];
    server.registrations.addPendingPass(() => { ran.push('a'); throw new Error('the inbox is broken'); });
    server.registrations.addPendingPass(() => { ran.push('b'); });
    await server.outbox.pass();
    await server.outbox.pass();
    assert.deepEqual(ran, ['a', 'b', 'a', 'b']);
    assert.ok(logged.some(l => /the inbox is broken/.test(l)), 'logged');
    // the store failing: the pass is logged, and the next one runs
    const find = server.dataStore.db.find.bind(server.dataStore.db);
    server.dataStore.db.find = async () => { throw new Error('the store is down'); };
    assert.equal(await server.outbox.pass(), 0);
    assert.ok(logged.some(l => /the store is down/.test(l)));
    server.dataStore.db.find = find;
    await server.outbox.pass();
    assert.deepEqual(ran.slice(-2), ['a', 'b'], 'the next pass ran');
    await server.shutdown();
});

test('passes reach every case with something due, however many cases hold entries not yet due @spec:outbox-pass @never:outbox-pass', async () => {
    const { server } = await serverWith();
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); if (entry.data.fail) throw new Error('down'); });
    // three cases whose entries failed (due again later), then one left by a stop
    for (let n = 0; n < 3; n++) {
        const { id } = await server.engine.start('Wait', {});
        await server.engine.appendOutbox(id, [{ kind: 'call', key: `call:f${n}`, data: { fail: true } }]);
    }
    const { id } = await server.engine.start('Wait', {});
    await left(server, id, { key: 'call:due', kind: 'call' });
    // passes that read two cases each
    for (let n = 0; n < 3; n++) await server.outbox.pass(2);
    assert.ok(seen.includes('call:due'), 'reached');
    assert.equal(seen.filter(k => k === 'call:due').length, 1, 'once');
    await server.shutdown();
});

test('a message or signal no model takes goes to the add-on\'s outgoing handler, when one is set, in the application\'s place @spec:outbox-to-application', async () => {
    const { server } = await serverWith();
    const out = [], issued = [];
    server.appDelegate.issueMessage = async (id) => { issued.push(id); };
    server.appDelegate.issueSignal = async (id) => { issued.push(id); };
    server.registrations.setOutgoing(async e => { out.push({ kind: e.kind, id: e.id, key: e.key, thrower: e.thrower?.instanceId }); });
    const { id } = await server.engine.start('Throw', {});
    assert.deepEqual(out.map(o => `${o.kind}:${o.id}`), ['message:nobodyWaits', 'signal:nobodyListens']);
    assert.ok(out.every(o => o.key && o.thrower === id), 'with its key and its thrower');
    assert.deepEqual(issued, [], 'not the application\'s hooks');
    await server.shutdown();
});

test('an entry added twice under one key in a step is sent once, the last one @spec:outbox-same-key @never:outbox-same-key', async () => {
    const book = async (input, context) => {
        context.outbox.add('courier.book', { n: 1 }, 'book:same');
        context.outbox.add('courier.book', { n: 2 }, 'book:same');
        return {};
    };
    const { server } = await serverWith({ book });
    const sent = [];
    server.registrations.addOutboxHandler('courier.book', entry => { sent.push(entry.data.n); });
    await server.engine.start('Twice', {});
    assert.deepEqual(sent, [2]);
    await server.shutdown();
});

test('an entry that could not be taken out of its case is logged; its status says sent, and the next pass takes it out, not delivering it again @spec:outbox-done-once @never:outbox-done-once', async () => {
    const { server, logged } = await serverWith();
    const seen = [];
    server.registrations.addOutboxHandler('call', entry => { seen.push(entry.key); });
    const { id } = await server.engine.start('Wait', {});
    const update = server.dataStore.db.update.bind(server.dataStore.db);
    server.dataStore.db.update = async (db, coll, query, change, ...rest) => {
        if (coll === instances(server) && change.$pull) throw new Error('the store is busy');
        return update(db, coll, query, change, ...rest);
    };
    await server.engine.appendOutbox(id, [{ kind: 'call', key: 'call:9', data: {} }]);
    assert.ok(logged.some(l => /call:9 not taken out/.test(l)), 'logged');
    assert.equal((await statusOf(server, 'call:9')).status, 'sent');
    assert.equal((await outboxOf(server, id)).length, 1, 'still in its case');
    server.dataStore.db.update = update;
    await server.outbox.pass();
    assert.deepEqual(seen, ['call:9'], 'not delivered again');
    assert.deepEqual(await outboxOf(server, id), [], 'taken out');
    await server.shutdown();
});
