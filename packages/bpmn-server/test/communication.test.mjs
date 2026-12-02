// @features: item-sync, messaging
// Communication (docs/design/communication-interaction.md): the outbox written in the instance's own save transaction, the
// dispatcher's delivery and retries, the inbox's duplicate drop and its application, item sync's snapshots; and the refusal to
// run on a store with no transactions. Most tests use a store with transactions made for them (TxStore, over the memory store);
// the last runs on a real MongoDB replica set when MONGO_REPLSET_URL names one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { MemoryDocumentStore, MongoDB, runWithCorrelation, correlationFrom } from '../dist/index.js';
// the add-ons are the host's (docs/design/add-ons.md): bpmn-web's
import {
    messagingAddOn, itemSyncAddOn, Dispatcher, InboxProcessor, receiver,
    OUTBOX_COLLECTION, INBOX_COLLECTION, listOutbox, outboxCounts, retryOutbox, discardOutbox, listInbox, retryInbox,
    itemSyncRules, itemSelected, snapshotOf,
} from '../../bpmn-web/dist/addons/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const DB = 'bpmn_test';

/**
 * The memory store with transactions, for these tests: a transaction's writes are kept aside and applied when `fn` returns,
 * dropped when it throws (or when `failCommits` says the commit fails). Reads in a transaction see what is committed.
 */
class TxStore extends MemoryDocumentStore {
    failCommits = 0;
    commits = 0;
    rollbacks = 0;
    async transactionsSupported() { return true; }
    async transaction(fn) {
        const writes = [];
        const tx = {
            find: (...args) => this.find(...args),
            count: (...args) => this.count(...args),
            insert: async (database, collection, documents) => { writes.push(() => super.insert(database, collection, documents)); return documents.length; },
            update: async (database, collection, query, update, options) => { writes.push(() => super.update(database, collection, query, update, options)); return 1; },
            remove: async (database, collection, query) => { writes.push(() => super.remove(database, collection, query)); return { deletedCount: 0 }; },
        };
        let result;
        try { result = await fn(tx); }
        catch (error) { this.rollbacks++; throw error; }
        if (this.failCommits > 0) { this.failCommits--; this.rollbacks++; throw new Error('the commit failed'); }
        for (const write of writes) await write();
        this.commits++;
        return result;
    }
}

const NOTIFY = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="Defs" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:message id="Msg_1" name="leaveApproved" />
  <bpmn:process id="Notify" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:intermediateThrowEvent id="Throw"><bpmn:extensionElements><camunda:inputOutput><camunda:outputParameter name="days">$(data.days)</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing><bpmn:messageEventDefinition id="m1" messageRef="Msg_1" /></bpmn:intermediateThrowEvent>
    <bpmn:userTask id="Wait" name="Wait"><bpmn:incoming>f2</bpmn:incoming><bpmn:outgoing>f3</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Throw" /><bpmn:sequenceFlow id="f2" sourceRef="Throw" targetRef="Wait" /><bpmn:sequenceFlow id="f3" sourceRef="Wait" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

const TASK = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs2" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Leave" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Approve"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:scriptTask id="Script" name="Script"><bpmn:incoming>f2</bpmn:incoming><bpmn:outgoing>f3</bpmn:outgoing><bpmn:script>this.data.done = true;</bpmn:script></bpmn:scriptTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Approve" /><bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="Script" /><bpmn:sequenceFlow id="f3" sourceRef="Script" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

/** A web server for a webhook: what it received, and the status it answers (a function of the call's number). */
async function hook(status = () => 200) {
    const received = [];
    const server = http.createServer((req, res) => {
        let body = '';
        req.on('data', c => { body += c; });
        req.on('end', () => {
            received.push({ headers: req.headers, body: body ? JSON.parse(body) : null });
            res.statusCode = status(received.length);
            res.end();
        });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { url: `http://127.0.0.1:${server.address().port}/hook`, received, close: () => new Promise(r => server.close(r)) };
}

/** A server with messaging (and item sync when asked) on a TxStore; the application's contract as given. */
async function serverWith({ addOns = [messagingAddOn], contract = {}, store = new TxStore(), models = { Notify: NOTIFY, Leave: TASK } } = {}) {
    const dir = definitionsFolder();
    for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
    const made = await makeServer({ dir, store, extra: { addOns: () => addOns } });
    made.server.appDelegate.describe = () => contract;
    return { ...made, store };
}

const outbox = (store, query = {}) => store.find(DB, OUTBOX_COLLECTION, query);
const inbox = (store, query = {}) => store.find(DB, INBOX_COLLECTION, query);

// ---- the refusal

test('messaging refuses to start on a store with no transactions, and says why', async () => {
    await assert.rejects(() => makeServer({ store: new MemoryDocumentStore(), extra: { addOns: () => [messagingAddOn] } }),
        /runs on MongoDB \(a replica set\)/);
});

test('messaging refuses MongoDB that is not a replica set', async () => {
    class Standalone extends TxStore { async transactionsSupported() { return false; } }
    await assert.rejects(() => makeServer({ store: new Standalone(), extra: { addOns: () => [messagingAddOn] } }), /only a replica set has/);
});

test('a save trigger registered with a store that has no transaction: the save is refused, not done without it', async () => {
    const dir = definitionsFolder();
    fs.writeFileSync(path.join(dir, 'Leave.bpmn'), TASK);
    const addOn = { name: 'trigger-only', register(server) { server.registrations.addSaveTrigger(async () => { }); } };
    const { server } = await makeServer({ dir, store: new MemoryDocumentStore(), extra: { addOns: () => [addOn] } });
    await assert.rejects(() => server.engine.start('Leave', {}, null, 'ann').then(r => { if (r?.error) throw r.error; return r; }), /needs MongoDB transactions/);
    await server.shutdown();
});

test('with no save trigger, a save is as before: no transaction asked for', async () => {
    const store = new TxStore();
    const { server } = await serverWith({ addOns: [], store });
    await server.engine.start('Leave', {}, null, 'ann');
    assert.equal(store.commits, 0);
    assert.equal((await server.dataStore.findInstances({ name: 'Leave' })).length, 1);
    await server.shutdown();
});

// ---- the outbox

test('a thrown message nobody receives is written to the outbox in the instance\'s own transaction, routed by the contract', async () => {
    const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: 'https://hr.example.test/hook' } }] } });
    const { id } = await server.engine.start('Notify', { days: 3 }, null, 'ann');
    const [entry] = await outbox(store);
    assert.ok(entry, 'written');
    assert.equal(entry.kind, 'message');
    assert.equal(entry.adapter, 'webhook');
    assert.equal(entry.target, 'https://hr.example.test/hook');
    assert.equal(entry.status, 'pending');
    assert.equal(entry.instanceId, id);
    assert.equal(entry.payload.id, 'leaveApproved');
    assert.equal(entry.payload.data.days, 3, 'the message carries the data');
    assert.match(entry.key, new RegExp(`^${id}:`));
    assert.ok(store.commits >= 1, 'through a transaction');
    await server.shutdown();
});

test('a message with no route is kept as dead with the reason, not dropped', async () => {
    const { server, store } = await serverWith();
    await server.engine.start('Notify', {}, null, 'ann');
    const [entry] = await outbox(store);
    assert.equal(entry.status, 'dead');
    assert.match(entry.lastError, /No route for the message 'leaveApproved'/);
    await server.shutdown();
});

test('the state and the outbox together, or neither: a failed commit leaves no instance and no entry', async () => {
    const store = new TxStore();
    const { server } = await serverWith({ store, contract: { messages: [{ id: 'leaveApproved', to: { webhook: 'https://x.test/h' } }] } });
    store.failCommits = 1;
    await server.engine.start('Notify', {}, null, 'ann').catch(() => undefined);
    assert.equal((await outbox(store)).length, 0, 'no entry');
    assert.equal((await server.dataStore.findInstances({ name: 'Notify' })).length, 0, 'no instance');
    assert.ok(store.rollbacks >= 1);
    await server.shutdown();
});

test('the same message of the same step is one entry, however often the instance is saved after it', async () => {
    const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: 'https://x.test/h' } }] } });
    const { id } = await server.engine.start('Notify', {}, null, 'ann');
    await server.engine.invoke({ id, 'items.elementId': 'Wait' }, {}, 'ann');
    assert.equal((await outbox(store)).length, 1);
    await server.shutdown();
});

test('an entry carries the correlation id of the request that made it', async () => {
    const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: 'https://x.test/h' } }] } });
    await runWithCorrelation(correlationFrom({ 'x-correlation-id': 'order-42' }), () => server.engine.start('Notify', {}, null, 'ann'));
    const [entry] = await outbox(store);
    assert.equal(entry.correlationId, 'order-42');
    await server.shutdown();
});

test('the correlation is one per process: a second copy of the module sees what the first set', async () => {
    const copy = await import('../dist/common/correlation.js?copy');   // another instance of the module, as a host reaching it by another path gets
    const seen = await runWithCorrelation(correlationFrom({ 'x-correlation-id': 'order-43' }), async () => copy.currentCorrelation()?.id);
    assert.equal(seen, 'order-43');
});

// ---- the dispatcher

test('the dispatcher delivers a webhook with the entry\'s key, signed, and marks it sent', async () => {
    const target = await hook();
    process.env.OUTBOX_WEBHOOK_SECRET = 'test-secret';
    try {
        const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: target.url } }] } });
        await server.engine.start('Notify', { days: 3 }, null, 'ann');
        const delivered = await new Dispatcher(server).tick();
        assert.equal(delivered, 1);
        const [entry] = await outbox(store);
        assert.equal(entry.status, 'sent');
        assert.equal(target.received.length, 1);
        const [{ headers, body }] = target.received;
        assert.equal(headers['x-owf-key'], entry.key);
        assert.match(headers['x-owf-signature'], /^sha256=[0-9a-f]{64}$/);
        assert.ok(headers['traceparent'], 'the trace goes on');
        assert.equal(body.key, entry.key);
        assert.equal(body.data.days, 3);
        // sent once
        assert.equal(await new Dispatcher(server).tick(), 0);
        await server.shutdown();
    }
    finally { delete process.env.OUTBOX_WEBHOOK_SECRET; await target.close(); }
});

test('an entry left `sending` by a server that stopped part way is sent once its lease is over, not before', async () => {
    const target = await hook();
    try {
        const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: target.url } }] } });
        await server.engine.start('Notify', { days: 3 }, null, 'ann');
        let [entry] = await outbox(store);
        // a dispatcher took it and stopped (a restart): `sending`, held for its lease
        await store.update(DB, OUTBOX_COLLECTION, { id: entry.id }, { $set: { status: 'sending', attempts: 1, nextAt: new Date(Date.now() + 60_000).toISOString() } });
        const dispatcher = new Dispatcher(server);
        assert.equal(await dispatcher.tick(), 0, 'held while its lease runs');
        // the lease over: due again, and sent
        await store.update(DB, OUTBOX_COLLECTION, { id: entry.id }, { $set: { nextAt: new Date(0).toISOString() } });
        assert.equal(await dispatcher.tick(), 1);
        [entry] = await outbox(store);
        assert.equal(entry.status, 'sent');
        assert.equal(entry.attempts, 2, 'the stopped attempt counted');
        assert.equal(target.received.length, 1);
        await server.shutdown();
    }
    finally { await target.close(); }
});

test('a failed delivery is tried again later, then given up (dead); Retry and Discard', async () => {
    const target = await hook(() => 500);
    process.env.OUTBOX_MAX_ATTEMPTS = '2';
    try {
        const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { webhook: target.url } }] } });
        await server.engine.start('Notify', {}, null, 'ann');
        const dispatcher = new Dispatcher(server);
        await dispatcher.tick();
        let [entry] = await outbox(store);
        assert.equal(entry.status, 'failed');
        assert.equal(entry.attempts, 1);
        assert.match(entry.lastError, /HTTP 500/);
        assert.ok(Date.parse(entry.nextAt) > Date.now(), 'later');
        assert.equal(await dispatcher.tick(), 0, 'not before its time');
        // its time has come
        await store.update(DB, OUTBOX_COLLECTION, { id: entry.id }, { $set: { nextAt: new Date(0).toISOString() } });
        await dispatcher.tick();
        [entry] = await outbox(store);
        assert.equal(entry.status, 'dead', 'the second attempt was the last');
        assert.deepEqual((await outboxCounts(server)).dead, 1);
        assert.equal(await retryOutbox(server, entry.id), true);
        [entry] = await outbox(store);
        assert.deepEqual([entry.status, entry.attempts], ['pending', 0]);
        assert.equal(await discardOutbox(server, entry.id, 'Not needed'), true);
        [entry] = await listOutbox(server);
        assert.deepEqual([entry.status, entry.lastError], ['dead', 'Not needed']);
        await server.shutdown();
    }
    finally { delete process.env.OUTBOX_MAX_ATTEMPTS; await target.close(); }
});

test('an entry whose adapter does not exist is dead at once', async () => {
    const { server, store } = await serverWith({ contract: { messages: [{ id: 'leaveApproved', to: { queue: 'tasks' } }] } });
    await server.engine.start('Notify', {}, null, 'ann');
    await new Dispatcher(server).tick();
    const [entry] = await outbox(store);
    assert.equal(entry.status, 'dead');
    assert.match(entry.lastError, /No adapter 'queue'/);
    await server.shutdown();
});

// ---- the inbox

test('the inbox keeps what comes in once: a second delivery of the same message is taken, not kept again', async () => {
    const { server, store } = await serverWith();
    const take = receiver(server);
    const first = await take({ source: 'crm', externalId: 'evt-1', type: 'start', target: 'Leave', payload: { days: 2 }, actsAs: { userName: 'ann' } });
    const second = await take({ source: 'crm', externalId: 'evt-1', type: 'start', target: 'Leave', payload: { days: 2 } });
    assert.deepEqual([first.accepted, first.deferred, !!first.id], [true, true, true]);
    assert.deepEqual([second.accepted, second.duplicate], [true, true]);
    assert.equal((await inbox(store)).length, 1);
    // no external id: no duplicate check
    await take({ source: 'crm', type: 'start', target: 'Leave' });
    await take({ source: 'crm', type: 'start', target: 'Leave' });
    assert.equal((await inbox(store)).length, 3);
    await server.shutdown();
});

test('the processor applies an entry as the person it is for; it is marked done with the instance it changed', async () => {
    const { server, store } = await serverWith();
    await receiver(server)({ source: 'crm', externalId: 'evt-2', type: 'start', target: 'Leave', payload: { days: 4 }, actsAs: { userName: 'ann' } });
    assert.equal(await new InboxProcessor(server).tick(), 1);
    const [entry] = await inbox(store);
    assert.equal(entry.status, 'done');
    const [instance] = await server.dataStore.findInstances({ name: 'Leave' }, 'full');
    assert.ok(instance, 'started');
    assert.equal(instance.data.days, 4);
    assert.equal(entry.result?.instanceId, instance.id, 'marked in the save of the instance it started');
    await server.shutdown();
});

test('an inbox entry left `processing` by a server that stopped part way is applied once its lease is over', async () => {
    const { server, store } = await serverWith();
    await receiver(server)({ source: 'crm', externalId: 'evt-lease', type: 'start', target: 'Leave', payload: { days: 2 }, actsAs: { userName: 'ann' } });
    let [entry] = await inbox(store);
    await store.update(DB, INBOX_COLLECTION, { id: entry.id }, { $set: { status: 'processing', attempts: 1, nextAt: new Date(Date.now() + 60_000).toISOString() } });
    const processor = new InboxProcessor(server);
    assert.equal(await processor.tick(), 0, 'held while its lease runs');
    await store.update(DB, INBOX_COLLECTION, { id: entry.id }, { $set: { nextAt: new Date(0).toISOString() } });
    assert.equal(await processor.tick(), 1);
    [entry] = await inbox(store);
    assert.equal(entry.status, 'done');
    assert.equal((await server.dataStore.findInstances({ name: 'Leave' }, 'full')).length, 1, 'started once');
    await server.shutdown();
});

test('a message nobody waits for yet is tried again for a while, then given up; Retry', async () => {
    const { server, store } = await serverWith();
    await receiver(server)({ source: 'crm', externalId: 'evt-3', type: 'message', target: 'nobodyWaits', payload: {} });
    const processor = new InboxProcessor(server);
    await processor.tick();
    let [entry] = await inbox(store);
    assert.equal(entry.status, 'failed');
    assert.match(entry.lastError, /No process is waiting/);
    // received long ago: past the race window
    await store.update(DB, INBOX_COLLECTION, { id: entry.id }, { $set: { receivedAt: new Date(Date.now() - 3600_000).toISOString(), nextAt: new Date(0).toISOString() } });
    await processor.tick();
    [entry] = await inbox(store);
    assert.equal(entry.status, 'dead');
    assert.equal(await retryInbox(server, entry.id), true);
    [entry] = await listInbox(server);
    assert.equal(entry.status, 'received');
    await server.shutdown();
});

// ---- item sync

test('item sync: the filter by type, process, element and change, with wildcards', () => {
    const rules = itemSyncRules(['userTask', { process: 'Leave', element: 'Appr*' }, { type: '*Event', on: ['end'] }]);
    const t = (type, process, element, change) => itemSelected(rules, { type, process, element }, change);
    assert.equal(t('bpmn:UserTask', 'X', 'a', 'wait'), true);
    assert.equal(t('bpmn:ScriptTask', 'Leave', 'Approve', 'start'), true);
    assert.equal(t('bpmn:ScriptTask', 'Other', 'Approve', 'start'), false);
    assert.equal(t('bpmn:BoundaryEvent', 'X', 'b', 'end'), true);
    assert.equal(t('bpmn:BoundaryEvent', 'X', 'b', 'start'), false);
    assert.equal(itemSelected(itemSyncRules(undefined), { type: 'bpmn:UserTask' }, 'end'), true, 'by default every user task');
    const snap = snapshotOf({ id: 'i', version: 3, name: 'Leave', data: { days: 2, secret: 'x' } }, { id: 't', elementId: 'Approve', type: 'bpmn:UserTask', status: 'wait' }, ['days'], ['start', 'wait']);
    assert.deepEqual(snap.data, { days: 2 }, 'only the fields named');
    assert.deepEqual(snap.changes, ['start', 'wait']);
});

test('item sync: a user task\'s changes are written to the outbox in the save\'s transaction, one snapshot per save', async () => {
    const { server, store } = await serverWith({ addOns: [messagingAddOn, itemSyncAddOn], contract: { itemSync: { to: { webhook: 'https://app.example.test/tasks' }, data: ['days'] } } });
    const { id } = await server.engine.start('Leave', { days: 5, secret: 'x' }, null, 'ann');
    let entries = (await outbox(store)).filter(e => e.payload?.kind === 'item');
    assert.equal(entries.length, 1, 'the start: one snapshot');
    const [first] = entries;
    assert.equal(first.kind, 'call');
    assert.equal(first.adapter, 'webhook');
    assert.equal(first.payload.elementId, 'Approve');
    assert.equal(first.payload.status, 'wait');
    assert.deepEqual(first.payload.data, { days: 5 });
    assert.ok(first.payload.changes.includes('wait'));
    assert.match(first.key, /^itemsync:/);
    await server.engine.invoke({ id, 'items.elementId': 'Approve' }, {}, 'ann');
    entries = (await outbox(store)).filter(e => e.payload?.kind === 'item');
    const ended = entries.find(e => e.payload.status === 'end');
    assert.ok(ended, 'its end, in the next save');
    assert.ok(!entries.some(e => e.payload.elementId === 'Script'), 'a script task is not a user task');
    assert.ok(ended.payload.instanceVersion >= first.payload.instanceVersion);
    await server.shutdown();
});

test('item sync without messaging refuses to start', async () => {
    await assert.rejects(() => serverWith({ addOns: [itemSyncAddOn] }), /through the messaging add-on/);
});

// ---- a real MongoDB replica set

const REPLSET = process.env.MONGO_REPLSET_URL;
test('on a MongoDB replica set: transactions commit together and roll back together', { skip: !REPLSET && 'MONGO_REPLSET_URL names no replica set' }, async () => {
    const db = `owf_tx_${Date.now()}`;
    const store = new MongoDB({ db_url: REPLSET, db }, console);
    try {
        assert.equal(await store.transactionsSupported(), true);
        await store.transaction(async tx => {
            await tx.insert(db, 'a', [{ id: 1 }]);
            await tx.insert(db, 'b', [{ id: 1 }]);
        });
        assert.equal((await store.find(db, 'a', {})).length, 1);
        assert.equal((await store.find(db, 'b', {})).length, 1);
        await assert.rejects(() => store.transaction(async tx => {
            await tx.insert(db, 'a', [{ id: 2 }]);
            throw new Error('stop');
        }), /stop/);
        assert.equal((await store.find(db, 'a', {})).length, 1, 'rolled back');
    }
    finally {
        const client = await store.getClient();
        await client.db(db).dropDatabase().catch(() => undefined);
        await store.close();
    }
});
