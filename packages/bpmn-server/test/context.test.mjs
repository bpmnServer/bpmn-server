// @features: add-ons
// The context (docs/design/context-object.md): one object made for each call, its `source` saying where. A service
// and a listener are handed it, its item fixed for the call; what it doesn't have it reads from the execution, as
// code was handed the execution before (deprecated). The API's events: `pre-query` narrows a read with its
// listeners' conditions, `pre-action` may refuse an action. The case's actors are kept on it (instance.actors).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { BPMNAPI, SecureUser, narrowed, itemContext, formProblems } from '../dist/index.js';

const model = (id, body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:owf="http://omniworkflow.com/schema/owf" id="D_${id}" targetNamespace="x">
  <bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process>
</bpmn:definitions>`;
const SERVICE = model('Svc', `
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:serviceTask id="Call" camunda:delegateExpression="look"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:serviceTask>
    <bpmn:userTask id="Review" owf:actor="reviewer"><bpmn:incoming>f2</bpmn:incoming><bpmn:outgoing>f3</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="E"><bpmn:incoming>f3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Call" />
    <bpmn:sequenceFlow id="f2" sourceRef="Call" targetRef="Review" />
    <bpmn:sequenceFlow id="f3" sourceRef="Review" targetRef="E" />`);

async function serverWith(t, services = {}, extra = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Svc.bpmn'), SERVICE);
  const { server } = await makeServer({ dir, services, extra });
  t.after(() => server.shutdown());
  return server;
}

test('a service is handed the context of its call: its item, the case, where it was made; the rest is the execution\'s @spec:context-item-kind @spec:context-execution-forwarded', async (t) => {
  let seen;
  const server = await serverWith(t, { look: async (input, context) => { seen = { context, kind: context.source.kind, what: context.source.what, item: context.item, instance: context.instance, tokens: context.tokens, id: context.id }; return { ok: 1 }; } });
  const started = await server.engine.start('Svc', { n: 1 });
  assert.equal(seen.kind, 'item');
  assert.equal(seen.what, 'look');
  assert.equal(seen.item.elementId, 'Call', 'its item, fixed for the call');
  assert.equal(seen.instance.id, started.instance.id);
  assert.ok(seen.tokens, 'what it has not, the execution\'s (deprecated)');
  assert.equal(seen.id, started.instance.id, 'the execution\'s id, through it');
  assert.equal(seen.context.execution.id, started.instance.id, 'the execution itself, not enumerable');
  assert.ok(!Object.keys(seen.context).includes('execution'));
});

test('a listener is handed the event\'s context: its item stays the event\'s @spec:context-item-kind @never:context-item-kind', async (t) => {
  const server = await serverWith(t, { look: async () => ({}) });
  const kept = [];
  server.listener.on('end', ({ context }) => kept.push(context));
  await server.engine.start('Svc', {});
  const call = kept.find(c => c.item?.elementId === 'Call');
  assert.ok(call, 'the service task\'s end');
  assert.equal(call.source.kind, 'item');
  assert.equal(call.event, 'end');
  // later events set the execution's item; the context kept stays its own
  assert.equal(call.item.elementId, 'Call');
});

test('executionStarted and the services provider are handed the context too, after the execution @spec:context-element-kind', async (t) => {
  const calls = [];
  class Delegate extends (await import('./helpers.mjs')).TestDelegate {
    executionStarted(execution, context) { calls.push(['started', !!execution?.instance, context?.source?.kind]); }
    async getServicesProvider(execution, context) { calls.push(['provider', context?.source?.kind]); return this; }
  }
  const server = await serverWith(t, {}, { appDelegate: (s) => new Delegate(s, { look: async () => ({}) }) });
  await server.engine.start('Svc', {});
  assert.deepEqual(calls.find(c => c[0] === 'started'), ['started', true, 'element']);
  assert.deepEqual(calls.find(c => c[0] === 'provider' && c[1]), ['provider', 'item']);
});

test('the Policies add-on keeps the case\'s actors on it, saved with it @spec:context-actors-kept', async (t) => {
  const server = await serverWith(t, { look: async () => ({}) });
  const started = await server.engine.start('Svc', {}, null, 'ann');
  const review = started.instance.items.find(i => i.elementId === 'Review');
  await server.engine.invoke({ id: started.instance.id, 'items.id': review.id }, {}, 'bob');
  const [saved] = await server.dataStore.findInstances({ id: started.instance.id }, 'full');
  assert.equal(saved.actors?.initiator, 'ann');
  assert.equal(saved.actors?.reviewer, 'bob', 'the actor of the task bob completed');
});

test('pre-query: a listener\'s conditions narrow the API\'s reads; pre-action: a listener refuses @spec:context-query-narrows @spec:context-pre-action', async (t) => {
  const server = await serverWith(t, { look: async () => ({}) });
  const api = new BPMNAPI(server);
  const ann = new SecureUser({ userName: 'ann', userGroups: ['staff'] }, { enforceSecurity: true });
  const a = await server.engine.start('Svc', { region: 'east' });
  await server.engine.start('Svc', { region: 'west' });
  const asked = [];
  server.listener.on('pre-query', (context) => { asked.push(context.source); context.conditions.push({ 'data.region': 'east' }); });
  const found = await api.data.findInstances({ name: 'Svc' }, ann);
  assert.deepEqual(found.map(i => i.data.region), ['east'], 'only what the listener allows');
  assert.equal(asked[0].kind, 'query');
  assert.equal(asked[0].query, 'instances');

  server.listener.on('pre-action', (context) => { if (context.action === 'complete' && context.user.userName === 'ann') throw Object.assign(new Error('not ann'), { code: 'REFUSED' }); });
  const review = a.instance.items.find(i => i.elementId === 'Review');
  await assert.rejects(() => api.engine.invoke({ id: a.instance.id, 'items.id': review.id }, {}, ann), /not ann/);
});

test('pre-query: a listener that only watches never widens a read; one that replaces the built-in narrowing says so @spec:context-query-narrows @never:context-query-narrows', async (t) => {
  // the engine alone: only this test's listeners
  const server = await serverWith(t, { look: async () => ({}) }, { addOns: () => [] });
  const api = new BPMNAPI(server);
  const ann = new SecureUser({ userName: 'ann', userGroups: ['staff'] }, { enforceSecurity: true });
  await server.engine.start('Svc', { region: 'east' });
  // the query the store is asked: the built-in narrowing is the user's $or (the tasks offered to them)
  const asked = [];
  const find = server.dataStore.findInstances.bind(server.dataStore);
  server.dataStore.findInstances = (query, ...rest) => { asked.push(JSON.stringify(query)); return find(query, ...rest); };
  const lastQuery = async () => { await api.data.findInstances({ name: 'Svc' }, ann); return asked.at(-1); };
  const builtIn = await lastQuery();
  assert.match(builtIn, /items\.candidateGroups/, 'no listener: the built-in narrowing');
  // a listener that watches (a monitor) adds nothing: the built-in narrowing still holds
  server.listener.on('pre-query', () => { });
  assert.match(await lastQuery(), /items\.candidateGroups/, 'not widened by a listener that only watches');
  // a condition added: the built-in narrowing and the condition, both
  server.listener.on('pre-query', (context) => { context.conditions.push({ 'data.region': 'east' }); });
  const both = await lastQuery();
  assert.match(both, /items\.candidateGroups/);
  assert.match(both, /data\.region/);
  // one that says who sees what in place of it (the Policies' assignment): its own narrowing, not the built-in one
  server.listener.on('pre-query', (context) => { context.replacesNarrowing = true; });
  const replaced = await lastQuery();
  assert.doesNotMatch(replaced, /items\.candidateGroups/);
  assert.match(replaced, /data\.region/);
});

test('narrowed: conditions all hold, a key said twice kept both ways', () => {
  assert.deepEqual(narrowed({ name: 'A' }, [{ status: 'wait' }]), { name: 'A', status: 'wait' });
  assert.deepEqual(narrowed({ $or: [{ a: 1 }] }, [{ $or: [{ b: 2 }] }]), { $and: [{ $or: [{ a: 1 }] }, { $or: [{ b: 2 }] }] });
  assert.equal(typeof itemContext, 'function');
});

test("a form's rules are handed the field's context, kind form, what they were handed before kept @spec:context-form-kind", async (t) => {
  const server = await serverWith(t);
  let seen;
  server.registrations.addFieldRule({ name: 'seen', check(_s, _f, _v, _at, context) { seen = context; return null; } });
  await formProblems(server, [{ id: 'amount', type: 'long' }], { amount: 5 }, {}, { processName: 'Svc', taskId: 't1', user: { userName: 'ann' } });
  assert.equal(seen.source.kind, 'form');
  assert.equal(seen.field, 'amount');
  assert.deepEqual(seen.input, { amount: 5 }, "the form's values");
  assert.equal(seen.user.userName, 'ann');
  assert.equal(seen.processName, 'Svc', 'as before');
  assert.equal(seen.taskId, 't1');
});

test('a case saved without actors (before 3.7.5) has them as it is read @spec:context-actors-kept', async (t) => {
  const server = await serverWith(t, { look: async () => ({}) });
  const started = await server.engine.start('Svc', {}, null, 'ann');
  const store = server.dataStore;
  await store.db.update(store.dbConfiguration.db, store.dbConfiguration.Instance_collection, { id: started.instance.id }, { $set: { actors: null } });
  const [read] = await store.findInstances({ id: started.instance.id }, 'full');
  assert.equal(read.actors?.initiator, 'ann');
});
