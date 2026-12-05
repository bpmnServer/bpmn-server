// @features: messaging
// A service sends by the case's outbox (3.9): `context.outbox.add(kind, data, key?)` in the service's context keeps what it
// sends in the case, saved with the step's state, and delivered after the save by the host's handler for its kind, once;
// a service that fails sends nothing it added.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUTBOX_STATUS } from '../dist/index.js';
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

test('a service sends by the outbox: delivered once, after the step is saved, with the key it gave', async () => {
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

test('a service that fails sends nothing it added: its step is `error`, the outbox empty', async () => {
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
