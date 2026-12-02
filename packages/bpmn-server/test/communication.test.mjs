// @features: item-sync, messaging
// Communication (docs/design/communication-interaction.md, "In brief"): the add-ons on the engine's outbox (test/outbox.test.mjs).
// Messaging: the inbox's duplicate drop and its application once. The Policies' notifications and item sync's snapshots kept in the instance and delivered after its save. All
// on the memory store (no transactions). The engine's generic save triggers (a transaction around the save) are tested here too,
// on a store with transactions made for them (TxStore), and on a real MongoDB replica set when MONGO_REPLSET_URL names one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { MemoryDocumentStore, MongoDB, runWithCorrelation, correlationFrom, OUTBOX_STATUS } from '../dist/index.js';
// the add-ons are the host's (docs/design/add-ons.md): bpmn-web's
import {
    messagingAddOn, itemSyncAddOn, InboxProcessor, receiver, inboxKey, ITEMSYNC_SENT,
    INBOX_COLLECTION, listInbox, retryInbox,
    itemSyncRules, itemSelected, snapshotOf, policiesAddOn,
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

/** A server with messaging (and item sync, the Policies, when asked) on the memory store; the application's contract as given. */
async function serverWith({ addOns = [messagingAddOn], contract = {}, store = new MemoryDocumentStore(), models = { Notify: NOTIFY, Leave: TASK } } = {}) {
    const dir = definitionsFolder();
    for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
    const made = await makeServer({ dir, store, extra: { addOns: () => addOns } });
    made.server.appDelegate.describe = () => contract;
    return { ...made, store };
}

const statusOf = (store, query = {}) => store.find(DB, OUTBOX_STATUS, query);
const inbox = (store, query = {}) => store.find(DB, INBOX_COLLECTION, query);

// ---- the engine's save triggers (a transaction around the save): generic, an add-on's to use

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

test('the correlation is one per process: a second copy of the module sees what the first set', async () => {
    const copy = await import('../dist/common/correlation.js?copy');   // another instance of the module, as a host reaching it by another path gets
    const seen = await runWithCorrelation(correlationFrom({ 'x-correlation-id': 'order-43' }), async () => copy.currentCorrelation()?.id);
    assert.equal(seen, 'order-43');
});

// ---- the inbox: what comes in, applied once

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

test('the inbox applies an entry once: one taken before a stop (its key in the instance) is marked done, not applied again', async () => {
    const { server, store } = await serverWith();
    await receiver(server)({ source: 'crm', externalId: 'evt-once', type: 'start', target: 'Leave', payload: { days: 1 } });
    let [entry] = await inbox(store);
    // applied, and the processor stopped before marking it done: the instance has its key
    await server.engine.start('Leave', { days: 1 }, null, null, { messageKey: inboxKey(entry) });
    await new InboxProcessor(server).tick();
    [entry] = await inbox(store);
    assert.equal(entry.status, 'done');
    assert.equal((await server.dataStore.findInstances({ name: 'Leave' })).length, 1, 'not started a second time');
    await server.shutdown();
});

test('the inbox is processed in the engine outbox\'s pass: one worker for all', async () => {
    const { server, store } = await serverWith();
    await receiver(server)({ source: 'crm', externalId: 'evt-pass', type: 'start', target: 'Leave', payload: {} });
    await server.outbox.pass();
    const [entry] = await inbox(store);
    assert.equal(entry.status, 'done');
    await server.shutdown();
});

// ---- notifications: the Policies', kept in the case's outbox

const TOLD = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="Defs3" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Told" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Do" name="Do" owf:policy="Tell"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Do" /><bpmn:sequenceFlow id="f2" sourceRef="Do" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

async function told(addOns = [policiesAddOn]) {
    const made = await serverWith({ addOns, models: { Told: TOLD } });
    fs.mkdirSync(path.join(made.dir, 'policies'), { recursive: true });
    fs.writeFileSync(path.join(made.dir, 'policies', 'Tell.rules'), `Policy: Tell

Rule: Tell ann
  on <task created>
    then <notify> user "ann" with "A task for you"
`);
    return made;
}

test('a policy\'s notification is kept in the case\'s outbox and told after its save; kept in wf_notifications as sent', async () => {
    const { server, store } = await told();
    const said = [];
    server.appDelegate.notify = async (n) => { said.push(n); };
    const { id } = await server.engine.start('Told', {}, null, 'bob');
    assert.equal(said.length, 1, 'told by the time the call returns');
    assert.deepEqual(said[0].to, ['ann']);
    const [kept] = await store.find(DB, 'wf_notifications', { id: said[0].id });
    assert.equal(kept.status, 'sent');
    const [status] = await statusOf(store, { kind: 'notification' });
    assert.equal(status.status, 'sent');
    assert.deepEqual((await server.dataStore.findInstances({ id }, 'full'))[0].outbox, [], 'out of the case once told');
    await server.shutdown();
});

test('a notification the application fails to take is kept as failed, and told again later', async () => {
    const { server, store } = await told();
    let refuse = true;
    const said = [];
    server.appDelegate.notify = async (n) => { if (refuse) throw new Error('mail is down'); said.push(n); };
    await server.engine.start('Told', {}, null, 'bob');
    let [status] = await statusOf(store, { kind: 'notification' });
    assert.equal(status.status, 'failed');
    let [kept] = await store.find(DB, 'wf_notifications', {});
    assert.equal(kept.status, 'failed');
    assert.match(kept.error, /mail is down/);
    refuse = false;
    await store.update(DB, OUTBOX_STATUS, { key: status.key }, { $set: { nextAt: new Date(0).toISOString() } });
    await server.outbox.pass();
    [kept] = await store.find(DB, 'wf_notifications', {});
    assert.equal(kept.status, 'sent');
    assert.equal(said.length, 1);
    await server.shutdown();
});

// ---- item sync: snapshots kept in the case's outbox, delivered after its save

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

test('item sync: a user task\'s snapshots, one per save, delivered after it with the instance\'s version; only the fields named', async () => {
    const target = await hook();
    try {
        const { server } = await serverWith({ addOns: [messagingAddOn, itemSyncAddOn], contract: { itemSync: { to: { webhook: target.url }, data: ['days'] } } });
        const { id } = await server.engine.start('Leave', { days: 5, secret: 'x' }, null, 'ann');
        assert.equal(target.received.length, 1, 'the start: one snapshot');
        const first = target.received[0].body;
        assert.equal(first.elementId, 'Approve');
        assert.equal(first.status, 'wait');
        assert.deepEqual(first.data, { days: 5 });
        assert.ok(first.changes.includes('wait'));
        assert.match(target.received[0].headers['x-owf-key'], /^itemsync:/);
        await server.engine.invoke({ id, 'items.elementId': 'Approve' }, {}, 'ann');
        const ended = target.received.map(r => r.body).find(b => b.status === 'end');
        assert.ok(ended, 'its end, in the next save');
        assert.ok(!target.received.some(r => r.body.elementId === 'Script'), 'a script task is not a user task');
        assert.ok(ended.instanceVersion > first.instanceVersion);
        await server.shutdown();
    }
    finally { await target.close(); }
});

test('item sync sees every way a task changes, once each, in the save that made it: waits, assigned, done; cancelled', async () => {
    const target = await hook();
    try {
        const { server } = await serverWith({ addOns: [messagingAddOn, itemSyncAddOn], contract: { itemSync: { to: { webhook: target.url } } } });
        const changes = id => target.received.map(r => r.body).filter(b => b.instanceId === id && b.elementId === 'Approve').map(b => b.changes.join('+'));
        const { id } = await server.engine.start('Leave', {}, null, 'ann');
        await server.engine.assign({ id, 'items.elementId': 'Approve' }, {}, { assignee: 'bob' }, 'bob');
        await server.engine.invoke({ id, 'items.elementId': 'Approve' }, {}, 'bob');
        assert.ok(changes(id).some(c => c.includes('wait')), 'waits: ' + changes(id));
        assert.ok(changes(id).some(c => c.includes('assign')), 'assigned: ' + changes(id));
        assert.ok(changes(id).some(c => c.includes('end')), 'done: ' + changes(id));
        const versions = target.received.map(r => r.body).filter(b => b.instanceId === id).map(b => b.instanceVersion);
        assert.deepEqual(versions, [...versions].sort((a, b) => a - b), 'in the order of the saves');
        // cancelled: its task terminated, said in the cancel's save
        const other = await server.engine.start('Leave', {}, null, 'ann');
        await server.engine.cancel({ id: other.id }, 'ann');
        assert.ok(changes(other.id).some(c => c.includes('terminated')), 'cancelled: ' + changes(other.id));
        await server.shutdown();
    }
    finally { await target.close(); }
});

test('item sync: a snapshot older than one already sent for the item is superseded, not sent (no stale write)', async () => {
    const target = await hook();
    try {
        const { server, store } = await serverWith({ addOns: [messagingAddOn, itemSyncAddOn], contract: { itemSync: { to: { webhook: target.url } } } });
        const { id } = await server.engine.start('Leave', {}, null, 'ann');
        const sentBefore = target.received.length;
        const [approve] = (await server.dataStore.findInstances({ id }, 'full'))[0].items.filter(i => i.elementId === 'Approve');
        // a newer version of the item has gone already (a later save's, delivered first)
        await store.update(DB, ITEMSYNC_SENT, { itemId: approve.id }, { $set: { itemId: approve.id, version: 99 } }, { upsert: true });
        await server.engine.assign({ id, 'items.elementId': 'Approve' }, {}, { assignee: 'bob' }, 'bob');
        assert.equal(target.received.length, sentBefore, 'nothing sent');
        const statuses = await statusOf(store, { kind: 'itemsync' });
        assert.ok(statuses.some(s => s.status === 'superseded'));
        await server.shutdown();
    }
    finally { await target.close(); }
});

test('item sync without messaging refuses to start', async () => {
    await assert.rejects(() => serverWith({ addOns: [itemSyncAddOn] }), /through the messaging add-on/);
});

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
