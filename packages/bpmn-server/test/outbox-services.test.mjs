// @features: messaging
// A service sends by the case's outbox (3.9): `context.outbox.add(kind, data, key?)` in the service's context keeps what it
// sends in the case, saved with the step's state, and delivered after the save by the host's handler for its kind, once;
// a service that fails sends nothing it added.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUTBOX_STATUS, runWithCorrelation, correlationFrom, currentCorrelation } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">
  <bpmn:process id="Ship" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:serviceTask id="Book" camunda:delegateExpression="book" />
    <bpmn:userTask id="Wait" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Book" /><bpmn:sequenceFlow id="f2" sourceRef="Book" targetRef="Wait" />
  </bpmn:process></bpmn:definitions>`;

async function setUp(book) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Ship.bpmn'), MODEL);
  const { server } = await makeServer({ dir, services: { book }, extra: { addOns: () => [] } });
  const sent = [];
  // what a host registers: who delivers this kind (a courier's API, a mail server, a queue)
  server.registrations.addOutboxHandler('courier.book', async (entry, { instanceId }) => {
    const saved = await server.dataStore.findInstance({ id: instanceId }, 'full');
    sent.push({ key: entry.key, data: entry.data, itemId: entry.itemId, savedStep: saved.items.find(i => i.elementId === 'Book')?.status });
  });
  return { server, sent };
}

test('a service sends by the outbox: delivered once, after the step is saved, with the key it gave @spec:outbox-after-save', async () => {
  const { server, sent } = await setUp(async (input, context) => {
    const entry = context.outbox.add('courier.book', { parcel: context.data.parcel }, `book:${context.instance.id}`);
    assert.equal(entry.kind, 'courier.book');
    return { booking: 'requested' };
  });
  const { id } = await server.engine.start('Ship', { parcel: 'P-1' });
  assert.equal(sent.length, 1, 'delivered once');
  assert.deepEqual(sent[0].data, { parcel: 'P-1' });
  assert.equal(sent[0].key, `book:${id}`, 'its key: what the receiver deduplicates on');
  assert.equal(sent[0].savedStep, 'end', 'after the step that sent it was saved');
  assert.ok(sent[0].itemId, 'the step that sent it');
  const instance = await server.dataStore.findInstance({ id }, 'full');
  assert.deepEqual(instance.outbox, [], 'out of the case once sent');
  const [status] = await server.dataStore.db.find('bpmn_test', OUTBOX_STATUS, { instanceId: id });
  assert.equal(status.status, 'sent');
  await server.shutdown();
});

test('a service that fails sends nothing it added: its step is `error`, the outbox empty @spec:outbox-failed-step @never:outbox-failed-step', async () => {
  const { server, sent } = await setUp(async (input, context) => {
    context.outbox.add('courier.book', { parcel: context.data.parcel });
    throw new Error('the courier refused the parcel');
  });
  await assert.rejects(server.engine.start('Ship', { parcel: 'P-2' }), /refused the parcel/);
  const [instance] = await server.dataStore.findInstances({ name: 'Ship' }, 'full');
  assert.equal(instance.items.find(i => i.elementId === 'Book').status, 'error');
  assert.deepEqual(instance.outbox ?? [], [], 'not kept');
  await server.outbox.pass();
  assert.equal(sent.length, 0, 'never sent');
  await server.shutdown();
});

test('what a service sends carries the request it was made in: delivered later by the pass, under the same trace @spec:outbox-trace', async () => {
  const { server } = await setUp(async (input, context) => { context.outbox.add('courier.notify', { parcel: context.data.parcel }); return {}; });
  let refuse = true;
  const seen = [];
  server.registrations.addOutboxHandler('courier.notify', async () => {
    seen.push(currentCorrelation()?.id ?? null);
    if (refuse) throw new Error('the courier is down');
  });
  const request = correlationFrom({ 'x-correlation-id': 'req-42' });
  const { id } = await runWithCorrelation(request, () => server.engine.start('Ship', { parcel: 'P-3' }));
  const [instance] = [await server.dataStore.findInstance({ id }, 'full')];
  assert.equal(instance.outbox[0].correlation.id, 'req-42', 'kept with the entry');
  let [status] = await server.dataStore.db.find('bpmn_test', OUTBOX_STATUS, { instanceId: id });
  assert.equal(status.status, 'failed');
  assert.equal(status.correlationId, 'req-42', 'its status names the request');
  // later, by the pass: no request of its own, the entry's
  refuse = false;
  await server.dataStore.db.update('bpmn_test', OUTBOX_STATUS, { key: status.key }, { $set: { nextAt: new Date(0).toISOString() } });
  await server.outbox.pass();
  [status] = await server.dataStore.db.find('bpmn_test', OUTBOX_STATUS, { instanceId: id });
  assert.equal(status.status, 'sent');
  assert.deepEqual(seen, ['req-42', 'req-42'], 'both attempts under the request it was made in');
  await server.shutdown();
});
