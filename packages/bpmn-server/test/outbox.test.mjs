// @features: messaging
// The engine's outbox (engine/Outbox.ts, docs/design/communication-interaction.md "In brief"): what a step sends is kept in its
// instance, saved with its state, and delivered after the save; a message to another instance reaches it only from a saved
// state, and once; what a stop left is delivered by the pass; a failure is tried again, then given up; on every store (here
// the memory one, with no transactions).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUTBOX_STATUS, OutboxGiveUp } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const DB = 'bpmn_test';
const NS = 'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"';
const flows = (...pairs) => pairs.map(([a, b], i) => `<bpmn:sequenceFlow id="f${i}" sourceRef="${a}" targetRef="${b}" />`).join('');

// throws 'leaveApproved' (with its days), then waits
const SENDER = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D1" targetNamespace="t">
  <bpmn:message id="M1" name="leaveApproved" />
  <bpmn:process id="Sender" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:intermediateThrowEvent id="Throw"><bpmn:extensionElements><camunda:inputOutput><camunda:outputParameter name="days">$(data.days)</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements><bpmn:messageEventDefinition messageRef="M1" /></bpmn:intermediateThrowEvent>
    <bpmn:userTask id="Wait" name="Wait" />
    <bpmn:endEvent id="End" />
    ${flows(['Start', 'Throw'], ['Throw', 'Wait'], ['Wait', 'End'])}
  </bpmn:process></bpmn:definitions>`;
// waits for 'leaveApproved', then a task
const RECEIVER = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D2" targetNamespace="t">
  <bpmn:message id="M1" name="leaveApproved" />
  <bpmn:process id="Receiver" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:intermediateCatchEvent id="Catch"><bpmn:messageEventDefinition messageRef="M1" /></bpmn:intermediateCatchEvent>
    <bpmn:userTask id="Record" name="Record" />
    <bpmn:endEvent id="End" />
    ${flows(['Start', 'Catch'], ['Catch', 'Record'], ['Record', 'End'])}
  </bpmn:process></bpmn:definitions>`;
// starts on 'orderPlaced'
const ORDERS = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D3" targetNamespace="t">
  <bpmn:message id="M2" name="orderPlaced" />
  <bpmn:process id="Orders" isExecutable="true">
    <bpmn:startEvent id="OnOrder"><bpmn:messageEventDefinition messageRef="M2" /></bpmn:startEvent>
    <bpmn:userTask id="Handle" name="Handle" />
    <bpmn:endEvent id="End" />
    ${flows(['OnOrder', 'Handle'], ['Handle', 'End'])}
  </bpmn:process></bpmn:definitions>`;
const ORDERER = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D4" targetNamespace="t">
  <bpmn:message id="M2" name="orderPlaced" />
  <bpmn:process id="Orderer" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:intermediateThrowEvent id="Place"><bpmn:messageEventDefinition messageRef="M2" /></bpmn:intermediateThrowEvent>
    <bpmn:endEvent id="End" />
    ${flows(['Start', 'Place'], ['Place', 'End'])}
  </bpmn:process></bpmn:definitions>`;
// a signal 'go', thrown and waited for
const SIGNALS = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D5" targetNamespace="t">
  <bpmn:signal id="S1" name="go" />
  <bpmn:process id="Goer" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:intermediateThrowEvent id="Go"><bpmn:signalEventDefinition signalRef="S1" /></bpmn:intermediateThrowEvent>
    <bpmn:endEvent id="End" />
    ${flows(['Start', 'Go'], ['Go', 'End'])}
  </bpmn:process></bpmn:definitions>`;
const WAITER = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="D6" targetNamespace="t">
  <bpmn:signal id="S1" name="go" />
  <bpmn:process id="Waiter" isExecutable="true">
    <bpmn:startEvent id="Start" />
    <bpmn:intermediateCatchEvent id="OnGo"><bpmn:signalEventDefinition signalRef="S1" /></bpmn:intermediateCatchEvent>
    <bpmn:userTask id="After" name="After" />
    <bpmn:endEvent id="End" />
    ${flows(['Start', 'OnGo'], ['OnGo', 'After'], ['After', 'End'])}
  </bpmn:process></bpmn:definitions>`;

async function engineWith(models = { Sender: SENDER, Receiver: RECEIVER, Orders: ORDERS, Orderer: ORDERER, Goer: SIGNALS, Waiter: WAITER }) {
    const dir = definitionsFolder();
    for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
    const made = await makeServer({ dir, extra: { addOns: () => [] } });
    return made.server;
}
const full = async (server, id) => (await server.dataStore.findInstances({ id }, 'full'))[0];
const statusOf = (server, query = {}) => server.dataStore.db.find(DB, OUTBOX_STATUS, query);
const itemOf = (instance, elementId) => instance.items.find(i => i.elementId === elementId);

test('a message to another instance goes after the thrower\'s save: by the time the call returns, the receiver has it, once @spec:outbox-after-save @never:outbox-after-save', async () => {
    const server = await engineWith();
    const receiver = await server.engine.start('Receiver', {});
    assert.equal(itemOf(await full(server, receiver.id), 'Catch').status, 'wait');
    const sender = await server.engine.start('Sender', { days: 3 });
    const got = await full(server, receiver.id);
    assert.equal(itemOf(got, 'Catch').status, 'end', 'taken');
    assert.equal(got.data.days, 3, 'with its data');
    const sent = await full(server, sender.id);
    assert.deepEqual(sent.outbox ?? [], [], 'out of the thrower once delivered');
    const [status] = await statusOf(server);
    assert.equal(status.status, 'sent');
    assert.equal(status.kind, 'message');
    assert.ok(got.appliedMessages.includes(status.key), 'the receiver keeps its key');
    await server.shutdown();
});

test('a save that fails sends nothing: the receiver never acts on a state of the thrower that was not saved @spec:outbox-save-fails @never:outbox-save-fails', async () => {
    const server = await engineWith();
    const receiver = await server.engine.start('Receiver', {});
    // the sender's first save fails
    const insert = server.dataStore.db.insert.bind(server.dataStore.db);
    server.dataStore.db.insert = async (db, coll, docs, ...rest) => {
        if (coll === server.dataStore.dbConfiguration.Instance_collection && docs.some(d => d.name === 'Sender')) throw new Error('the disk is full');
        return insert(db, coll, docs, ...rest);
    };
    await assert.rejects(() => server.engine.start('Sender', { days: 3 }).then(r => { if (r?.error) throw r.error; return r; }));
    assert.equal(itemOf(await full(server, receiver.id), 'Catch').status, 'wait', 'nothing reached the receiver');
    assert.deepEqual(await statusOf(server), [], 'nothing was sent');
    await server.shutdown();
});

test('what a stop left in an instance (saved, not delivered) is delivered by the pass; again, it is not applied twice @spec:outbox-left-delivered @never:outbox-left-delivered', async () => {
    const server = await engineWith();
    // the message is saved with the sender, and nothing delivers it (as if the server stopped after the save)
    const handler = server.registrations.outboxHandlers.get('message');
    server.registrations.outboxHandlers.delete('message');
    const first = await server.engine.start('Orderer', {});
    assert.equal((await full(server, first.id)).outbox.length, 1, 'kept in the instance');
    assert.equal((await server.dataStore.findInstances({ name: 'Orders' })).length, 0, 'not delivered');
    assert.equal((await server.outbox.list({ status: 'pending' }))[0].status, 'waiting', 'nothing handles its kind: it waits');
    // the server again: the pass delivers it
    server.registrations.outboxHandlers.set('message', handler);
    assert.equal(await server.outbox.pass(), 1);
    assert.equal((await server.dataStore.findInstances({ name: 'Orders' })).length, 1, 'the order process started');
    // delivered again (its status lost): the instance it started has its key, so it is not started again
    const [status] = await statusOf(server);
    await server.dataStore.db.remove(DB, OUTBOX_STATUS, { key: status.key });
    const entry = { key: status.key, kind: 'message', at: new Date().toISOString(), data: { messageId: 'orderPlaced', data: {}, matchingKey: {} } };
    await server.dataStore.db.update(DB, server.dataStore.dbConfiguration.Instance_collection, { id: first.id }, { $push: { outbox: entry } });
    await server.outbox.pass();
    assert.equal((await server.dataStore.findInstances({ name: 'Orders' })).length, 1, 'once');
    await server.shutdown();
});

test('a signal: the other instances waiting for it, after the thrower\'s save; each once @spec:outbox-after-save @never:outbox-after-save', async () => {
    const server = await engineWith();
    const a = await server.engine.start('Waiter', {});
    const b = await server.engine.start('Waiter', {});
    await server.engine.start('Goer', {});
    for (const w of [a, b]) {
        const got = await full(server, w.id);
        assert.equal(itemOf(got, 'OnGo').status, 'end', 'reached');
        assert.equal(got.appliedMessages.length, 1);
    }
    await server.shutdown();
});

test('a failure is tried again later, then given up; Retry tries it again, Discard gives it up @spec:outbox-retry @never:outbox-retry', async () => {
    const before = process.env.OUTBOX_MAX_ATTEMPTS;
    process.env.OUTBOX_MAX_ATTEMPTS = '2';
    try {
        const server = await engineWith();
        let refuse = true;
        const seen = [];
        server.registrations.addOutboxHandler('call', async (entry, { attempts }) => { seen.push(attempts); if (refuse) throw new Error('the receiver is down'); });
        const { id } = await server.engine.start('Receiver', {});
        assert.ok(await server.engine.appendOutbox(id, [{ kind: 'call', data: { n: 1 } }]), 'added outside a step');
        let [status] = await statusOf(server);
        assert.equal(status.status, 'failed');
        assert.match(status.lastError, /the receiver is down/);
        assert.ok(Date.parse(status.nextAt) > Date.now(), 'later');
        await server.outbox.pass();
        assert.deepEqual(seen, [1], 'not before its time');
        await server.dataStore.db.update(DB, OUTBOX_STATUS, { key: status.key }, { $set: { nextAt: new Date(0).toISOString() } });
        await server.outbox.pass();
        [status] = await statusOf(server);
        assert.equal(status.status, 'dead', 'given up after OUTBOX_MAX_ATTEMPTS');
        assert.equal((await full(server, id)).outbox.length, 1, 'kept in the instance, for Retry');
        // Retry: tried again from the start, and it goes
        refuse = false;
        assert.ok(await server.outbox.retry(status.key));
        await server.outbox.pass();
        [status] = await statusOf(server);
        assert.equal(status.status, 'sent');
        assert.deepEqual((await full(server, id)).outbox, [], 'out of the instance');
        // Discard: one pending, given up with why
        server.registrations.addOutboxHandler('later', () => { throw new OutboxGiveUp('no route for it'); });
        await server.engine.appendOutbox(id, [{ kind: 'later', data: {} }]);
        const [dead] = await statusOf(server, { kind: 'later' });
        assert.equal(dead.status, 'dead', 'OutboxGiveUp: at once');
        assert.match(dead.lastError, /no route/);
        await server.shutdown();
    }
    finally { if (before === undefined) delete process.env.OUTBOX_MAX_ATTEMPTS; else process.env.OUTBOX_MAX_ATTEMPTS = before; }
});

test('an entry left `sending` by a server that stopped mid-way is held for its lease, then taken again @spec:outbox-lease @never:outbox-lease', async () => {
    const server = await engineWith();
    const sent = [];
    server.registrations.addOutboxHandler('call', entry => { sent.push(entry.key); });
    const { id } = await server.engine.start('Receiver', {});
    // kept in the instance, and claimed by a delivery that stopped (its lease running)
    const entry = { key: 'call:stopped', kind: 'call', at: new Date().toISOString(), data: {} };
    await server.dataStore.db.update(DB, server.dataStore.dbConfiguration.Instance_collection, { id }, { $push: { outbox: entry } });
    await server.dataStore.db.insert(DB, OUTBOX_STATUS, [{ key: entry.key, instanceId: id, kind: 'call', status: 'sending', attempts: 1, nextAt: new Date(Date.now() + 60_000).toISOString(), updatedAt: new Date().toISOString() }]);
    await server.outbox.pass();
    assert.deepEqual(sent, [], 'held while its lease runs');
    await server.dataStore.db.update(DB, OUTBOX_STATUS, { key: entry.key }, { $set: { nextAt: new Date(0).toISOString() } });
    await server.outbox.pass();
    assert.deepEqual(sent, ['call:stopped']);
    const [status] = await statusOf(server);
    assert.equal(status.attempts, 2, 'the stopped attempt counted');
    await server.shutdown();
});

test('a message no model takes goes to the application (issueMessage), after the save, with its key; a failure is tried again @spec:outbox-to-application', async () => {
    const server = await engineWith();
    const issued = [];
    let refuse = true;
    server.appDelegate.issueMessage = async (messageId, data, context) => {
        if (refuse) throw new Error('the application is down');
        issued.push({ messageId, data, context });
    };
    // nobody waits for 'leaveApproved': no Receiver started
    const sender = await server.engine.start('Sender', { days: 3 });
    let [status] = await statusOf(server);
    assert.equal(status.status, 'failed', 'the application refused it: tried again later');
    refuse = false;
    await server.dataStore.db.update(DB, OUTBOX_STATUS, { key: status.key }, { $set: { nextAt: new Date(0).toISOString() } });
    await server.outbox.pass();
    [status] = await statusOf(server);
    assert.equal(status.status, 'sent');
    assert.equal(issued.length, 1);
    assert.equal(issued[0].messageId, 'leaveApproved');
    assert.equal(issued[0].data.days, 3);
    assert.equal(issued[0].context.key, status.key, 'its key: a repeat is recognised');
    assert.equal(issued[0].context.thrower.instanceId, sender.id, 'who threw it');
    await server.shutdown();
});

test('a signal no model takes goes to the application (issueSignal), as a message @spec:outbox-to-application', async () => {
    const server = await engineWith();
    const issued = [];
    server.appDelegate.issueSignal = async (signalId, data, context) => { issued.push({ signalId, context }); };
    await server.engine.start('Goer', {});
    assert.deepEqual(issued.map(i => i.signalId), ['go']);
    assert.ok(issued[0].context.key, 'with its key');
    await server.shutdown();
});
