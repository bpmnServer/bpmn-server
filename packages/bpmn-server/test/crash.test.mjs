// @features: locking, messaging
// Crashes (2026-12-05): a server killed (SIGKILL: no shutdown, nothing flushed) between steps, before and after an outbox
// delivery, and in the middle of a service's work; then started again on the same store (a SQLite file). A mock external
// service (an HTTP server, the courier) receives the outbox's deliveries and applies each key once, as a receiver is
// asked to. What a case saved goes on from there; what it sent is delivered at least once, with the same key; what a
// killed step left half done is shown (status start, a hung step), its lock goes stale, and it is recovered as Administration
// does it.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { definitionsFolder } from './helpers.mjs';

const CHILD = fileURLToPath(new URL('./crash/child.mjs', import.meta.url));
// a dead server's lock goes stale after this (the child's locks.staleAfter): long enough that a restart under load is
// quicker, so the lock is still held when the test looks; the recovery then waits it out
process.env.CRASH_STALE_MS = '8000';
const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">
  <bpmn:process id="Parcel" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="Prepare" /><bpmn:serviceTask id="Book" camunda:delegateExpression="book" /><bpmn:userTask id="Confirm" /><bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Prepare" /><bpmn:sequenceFlow id="f2" sourceRef="Prepare" targetRef="Book" />
    <bpmn:sequenceFlow id="f3" sourceRef="Book" targetRef="Confirm" /><bpmn:sequenceFlow id="f4" sourceRef="Confirm" targetRef="E" />
  </bpmn:process></bpmn:definitions>`;

/** The courier: an external service that applies each delivery's key once (a second delivery of a key: answered, not applied). */
async function mockCourier() {
  const requests = [], applied = new Map();
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      const key = req.headers['x-owf-key'];
      requests.push({ key, body: JSON.parse(body || '{}') });
      if (!applied.has(key)) applied.set(key, JSON.parse(body || '{}'));
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const close = () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); });
  opened.add(close);
  return { url: `http://127.0.0.1:${server.address().port}/book`, requests, applied, close };
}

// what a test opened (servers, couriers): closed after it, also when it fails (a server left running holds the run open)
const opened = new Set();
afterEach(async () => {
  for (const close of opened) await close().catch(() => {});
  opened.clear();
});

/** A server in its own process on `db`: send(cmd, args) answers its result; it may die on the way (answers { died }). */
async function serverProcess(db, dir, courier) {
  const child = fork(CHILD, [db, dir, courier.url], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  const killNow = async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); };
  opened.add(killNow);
  let stderr = '';
  child.stderr.on('data', d => { stderr += d; });
  const waiting = new Map();
  let n = 0, exited = null;
  const gone = new Promise(resolve => child.on('exit', (code, signal) => { exited = signal ?? code; for (const [, w] of waiting) w({ died: exited }); waiting.clear(); resolve(exited); }));
  await new Promise((resolve, reject) => {
    child.on('message', m => { if (m.ready) resolve(); else if (waiting.has(m.n)) { waiting.get(m.n)(m); waiting.delete(m.n); } });
    child.on('exit', () => reject(new Error('the server did not start: ' + stderr.slice(-800))));
  });
  const send = (cmd, args) => exited !== null ? Promise.resolve({ died: exited }) : new Promise(resolve => { const k = ++n; waiting.set(k, resolve); child.send({ n: k, cmd, args }); });
  const call = async (cmd, args) => {
    const m = await send(cmd, args);
    if (m.died !== undefined) return m;
    if (!m.ok) throw new Error(`${cmd}: ${m.error}`);
    return m.result;
  };
  return { call, kill: async () => { child.kill('SIGKILL'); await gone; }, gone, stop: async () => { await call('exit'); await gone; } };
}

// the same, Book inside a sub-process (F02 of the engine-semantics review: a crash between a child's work and its parent going on)
const NESTED = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">
  <bpmn:process id="NestedParcel" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="Prepare" />
    <bpmn:subProcess id="Ship"><bpmn:startEvent id="SS" /><bpmn:serviceTask id="Book" camunda:delegateExpression="book" /><bpmn:endEvent id="SE" />
      <bpmn:sequenceFlow id="s1" sourceRef="SS" targetRef="Book" /><bpmn:sequenceFlow id="s2" sourceRef="Book" targetRef="SE" /></bpmn:subProcess>
    <bpmn:userTask id="Confirm" /><bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Prepare" /><bpmn:sequenceFlow id="f2" sourceRef="Prepare" targetRef="Ship" />
    <bpmn:sequenceFlow id="f3" sourceRef="Ship" targetRef="Confirm" /><bpmn:sequenceFlow id="f4" sourceRef="Confirm" targetRef="E" />
  </bpmn:process></bpmn:definitions>`;

/** Recovered once the dead server's lock is stale (it stops being renewed): tried until then, 30 seconds at most. */
async function recoverWhenFree(server, args) {
  const until = Date.now() + 30000;
  for (;;) {
    try { return await server.call('recover', args); }
    catch (error) { if (!/failed to lock instance/.test(error.message) || Date.now() > until) throw error; await new Promise(r => setTimeout(r, 300)); }
  }
}

async function setUp() {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Parcel.bpmn'), MODEL);
  fs.writeFileSync(path.join(dir, 'NestedParcel.bpmn'), NESTED);
  const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-crash-')), 'cases.db');
  const courier = await mockCourier();
  return { dir, db, courier, open: () => serverProcess(db, dir, courier) };
}

test('killed between steps: started again, the case goes on from what it saved; the courier gets the booking once', async () => {
  const { courier, open } = await setUp();
  let server = await open();
  const { id } = await server.call('start', { name: 'Parcel', data: { parcel: 'P-1' } });
  await server.kill();
  server = await open();
  assert.deepEqual((await server.call('get', { id })).items, ['S:end', 'Prepare:wait']);
  await server.call('invoke', { id, elementId: 'Prepare' });
  const after = await server.call('get', { id });
  assert.deepEqual(after.items, ['S:end', 'Prepare:end', 'Book:end', 'Confirm:wait']);
  assert.deepEqual(courier.requests.map(r => r.key), [`book:${id}`]);
  assert.deepEqual(after.outbox, [], 'sent, out of the case');
  await server.stop();
  await courier.close();
});

test('killed after the step was saved, before the booking was sent: the entry survives; delivered once its lease runs out', async () => {
  const { courier, open } = await setUp();
  let server = await open();
  const { id } = await server.call('start', { name: 'Parcel', data: { parcel: 'P-2' } });
  await server.call('crashAt', { point: 'before-dispatch' });
  const died = await server.call('invoke', { id, elementId: 'Prepare' });
  assert.notEqual(died.died, undefined, 'killed while delivering');
  server = await open();
  const saved = await server.call('get', { id });
  assert.deepEqual(saved.items, ['S:end', 'Prepare:end', 'Book:end', 'Confirm:wait'], 'the step and what follows it were saved');
  assert.deepEqual(saved.outbox.map(e => e.key), [`book:${id}`], 'what it sends, kept with it');
  assert.equal(courier.requests.length, 0, 'not sent');
  // held for its lease (the killed server had claimed it): not sent again before it runs out
  assert.equal((await server.call('status', { id })).rows[0].status, 'sending');
  await server.call('pass');
  assert.equal(courier.requests.length, 0, 'held while its lease runs');
  await server.call('expireLeases');
  await server.call('pass');
  assert.deepEqual(courier.requests.map(r => r.key), [`book:${id}`], 'sent once, by the pass');
  assert.equal((await server.call('status', { id })).rows[0].status, 'sent');
  assert.deepEqual((await server.call('get', { id })).outbox, []);
  await server.stop();
  await courier.close();
});

test('killed after the booking was sent, before it was marked sent: sent again with the same key; the courier applies it once', async () => {
  const { courier, open } = await setUp();
  let server = await open();
  const { id } = await server.call('start', { name: 'Parcel', data: { parcel: 'P-3' } });
  await server.call('crashAt', { point: 'after-dispatch' });
  assert.notEqual((await server.call('invoke', { id, elementId: 'Prepare' })).died, undefined, 'killed');
  assert.equal(courier.requests.length, 1, 'it went');
  server = await open();
  await server.call('expireLeases');
  await server.call('pass');
  assert.deepEqual(courier.requests.map(r => r.key), [`book:${id}`, `book:${id}`], 'at least once: again, with the same key');
  assert.equal(courier.applied.size, 1, 'applied once, by its key');
  assert.equal((await server.call('status', { id })).rows[0].status, 'sent');
  await server.stop();
  await courier.close();
});

test('killed in the middle of the service\'s work: the step is left as it was saved before the work; recovered (Administration: Invoked again), it books once and goes on', async () => {
  const { courier, open } = await setUp();
  let server = await open();
  const { id } = await server.call('start', { name: 'Parcel', data: { parcel: 'P-4' } });
  await server.call('crashAt', { point: 'in-service' });
  assert.notEqual((await server.call('invoke', { id, elementId: 'Prepare' })).died, undefined, 'killed');
  const killedAt = Date.now();
  server = await open();
  const saved = await server.call('get', { id });
  // saved before the work (Node.perform): the step started, nothing after it, nothing to send
  assert.deepEqual(saved.items, ['S:end', 'Prepare:end', 'Book:start'], JSON.stringify(saved.items));
  assert.deepEqual(saved.outbox, []);
  assert.equal(courier.requests.length, 0);
  // the killed server held the case's lock: nothing touches the case until the lock goes stale (its holder stopped
  // renewing it). Checked while it cannot be stale yet: under load the restart alone may take longer than that
  if (Date.now() - killedAt < Number(process.env.CRASH_STALE_MS) - 1000)
    await assert.rejects(server.call('recover', { id, elementId: 'Book' }), /failed to lock instance/);
  await recoverWhenFree(server, { id, elementId: 'Book' });
  const after = await server.call('get', { id });
  assert.deepEqual(after.items, ['S:end', 'Prepare:end', 'Book:end', 'Confirm:wait'], JSON.stringify(after.items));
  assert.deepEqual(courier.requests.map(r => r.key), [`book:${id}`]);
  await server.stop();
  await courier.close();
});

test('killed in the middle of a service inside a sub-process: recovered, the sub-process ends once and the case goes on once', async () => {
  const { courier, open } = await setUp();
  let server = await open();
  const { id } = await server.call('start', { name: 'NestedParcel', data: { parcel: 'P-5' } });
  await server.call('crashAt', { point: 'in-service' });
  assert.notEqual((await server.call('invoke', { id, elementId: 'Prepare' })).died, undefined, 'killed');
  server = await open();
  const saved = await server.call('get', { id });
  assert.deepEqual(saved.items, ['S:end', 'Prepare:end', 'Ship:wait', 'SS:end', 'Book:start'], JSON.stringify(saved.items));
  await recoverWhenFree(server, { id, elementId: 'Book' });      // once the dead server's lock goes stale
  const after = await server.call('get', { id });
  assert.deepEqual(after.items, ['S:end', 'Prepare:end', 'Ship:end', 'SS:end', 'Book:end', 'SE:end', 'Confirm:wait'], JSON.stringify(after.items));
  assert.deepEqual(courier.requests.map(r => r.key), [`book:${id}`]);
  await server.call('invoke', { id, elementId: 'Confirm' });
  assert.equal((await server.call('get', { id })).status, 'end');
  await server.stop();
  await courier.close();
});
