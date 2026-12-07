// Specs (docs/specs.yaml), verified: the engine-semantics review's round 4 probes, kept as tests. Each title names
// its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen). A spec still a decision
// for the product owner is a todo: it runs, and fails without failing the suite, until it is decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder, newStore } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const timer = (d = 'PT1H') => `<bpmn:timerEventDefinition><bpmn:timeDuration>${d}</bpmn:timeDuration></bpmn:timerEventDefinition>`;
const FORCED = { forceTimersDelay: 150, precision: 50 };
const wait = ms => new Promise(r => setTimeout(r, ms));

function folder(name, body) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  return dir;
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const read = (server, id) => server.dataStore.findInstance({ id }, 'full');

const BOUNDARY = `<bpmn:process id="B" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:boundaryEvent id="T" attachedToRef="A">${timer()}</bpmn:boundaryEvent>
  <bpmn:userTask id="Late" /><bpmn:userTask id="Next" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'Next')}${flow('f3', 'T', 'Late')}</bpmn:process>`;

test('T1 an interrupting boundary timer comes due: the task cancelled, out by the timer once @spec:timer-interrupting @never:timer-interrupting', async () => {
  const { server } = await makeServer({ dir: folder('B', BOUNDARY), cron: true, timers: FORCED });
  const { id } = await server.engine.start('B', {});
  await wait(900);
  const inst = await read(server, id);
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  assert.equal(items(inst, 'Late').length, 1, summary(inst));
  assert.equal(items(inst, 'Next').length, 0, summary(inst));
  await server.shutdown();
});

test('T2 the task done before its timer: the timer never fires @spec:timer-after-done', async () => {
  const { server } = await makeServer({ dir: folder('B', BOUNDARY), cron: true, timers: { forceTimersDelay: 600, precision: 50 } });
  const { id } = await server.engine.start('B', {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  await wait(1200);
  const inst = await read(server, id);
  assert.equal(items(inst, 'Late').length, 0, summary(inst));
  assert.equal(items(inst, 'Next').length, 1, summary(inst));
  await server.shutdown();
});

test('T3 a timer that came due while no server ran: fired once by the next server to start @spec:timer-while-down @never:timer-while-down', async () => {
  // its timer due in a second, set by a server whose scheduler is off
  const dir = folder('B', BOUNDARY.replace('PT1H', 'PT1S'));
  const store = newStore();
  const first = await makeServer({ dir, store, cron: false });
  const { id } = await first.server.engine.start('B', {});
  await first.server.shutdown();
  await wait(1500);
  const { server } = await makeServer({ dir, store, cron: true, timers: FORCED });
  await wait(1200);
  const inst = await read(server, id);
  assert.equal(items(inst, 'Late').length, 1, summary(inst));
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  await server.shutdown();
});

test('T4 two servers on one database, both scheduling: a timer fires once @spec:timer-two-servers @never:timer-two-servers', async () => {
  const dir = folder('B', BOUNDARY);
  const store = newStore();
  const one = await makeServer({ dir, store, cron: true, timers: FORCED, serverId: 'one' });
  const two = await makeServer({ dir, store, cron: true, timers: FORCED, serverId: 'two' });
  const { id } = await one.server.engine.start('B', {});
  await wait(1500);
  const inst = await read(one.server, id);
  assert.equal(items(inst, 'Late').length, 1, 'fired once: ' + summary(inst));
  await one.server.shutdown(); await two.server.shutdown();
});

test('T5 a non-interrupting repeating timer (R2): fires twice, then stops; the task waits on @spec:timer-repeating @never:timer-repeating', async () => {
  const { server } = await makeServer({ dir: folder('C', `<bpmn:process id="C" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:boundaryEvent id="T" attachedToRef="A" cancelActivity="false"><bpmn:timerEventDefinition><bpmn:timeCycle>R2/PT1H</bpmn:timeCycle></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:serviceTask id="Remind" implementation="remind" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'A')}${flow('f3', 'T', 'Remind')}${flow('f4', 'Remind', 'E')}</bpmn:process>`), cron: true, timers: FORCED,
    services: { remind: async () => ({}) } });
  const { id } = await server.engine.start('C', {});
  await wait(2000);
  const inst = await read(server, id);
  assert.equal(items(inst, 'Remind').length, 2, summary(inst));
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  await server.shutdown();
});

test('T6 an intermediate timer in sequence: due, then the next step once @spec:timer-intermediate', async () => {
  const { server } = await makeServer({ dir: folder('D1', `<bpmn:process id="D1" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="Wait">${timer()}</bpmn:intermediateCatchEvent><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'Wait')}${flow('f2', 'Wait', 'Next')}</bpmn:process>`), cron: true, timers: FORCED });
  const { id } = await server.engine.start('D1', {});
  await wait(900);
  const inst = await read(server, id);
  assert.equal(st(inst, 'Wait'), 'end', summary(inst));
  assert.equal(items(inst, 'Next').length, 1, summary(inst));
  await server.shutdown();
});

test('T7 a timer on a sub-process comes due: its waiting task cancelled, out by the timer once @spec:timer-subprocess', async () => {
  const { server } = await makeServer({ dir: folder('E', `<bpmn:process id="E" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="In" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'In')}${flow('s2', 'In', 'SE')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="T" attachedToRef="Sub">${timer()}</bpmn:boundaryEvent><bpmn:userTask id="Late" /><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'Next')}${flow('f3', 'T', 'Late')}</bpmn:process>`), cron: true, timers: FORCED });
  const { id } = await server.engine.start('E', {});
  await wait(900);
  const inst = await read(server, id);
  assert.equal(st(inst, 'In'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Sub'), 'cancelled', summary(inst));
  assert.equal(items(inst, 'Late').length, 1, summary(inst));
  assert.equal(items(inst, 'Next').length, 0, summary(inst));
  await server.shutdown();
});

test('T8 an event-based gateway, the timer first: the message wait cancelled; a later message changes nothing @spec:event-gateway-timer-first @never:event-gateway-timer-first', async () => {
  const { server } = await makeServer({ dir: folder('F', `<bpmn:message id="M" name="t8" /><bpmn:process id="F" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:eventBasedGateway id="G" />
    <bpmn:intermediateCatchEvent id="Msg"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent>
    <bpmn:intermediateCatchEvent id="Tm">${timer()}</bpmn:intermediateCatchEvent>
    <bpmn:userTask id="Answered" /><bpmn:userTask id="TimedOut" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'Msg')}${flow('f3', 'G', 'Tm')}${flow('f4', 'Msg', 'Answered')}${flow('f5', 'Tm', 'TimedOut')}</bpmn:process>`), cron: true, timers: FORCED });
  const { id } = await server.engine.start('F', {});
  await wait(900);
  await server.engine.throwMessage('t8', {}, { id }).catch(() => null);
  const inst = await read(server, id);
  assert.equal(items(inst, 'TimedOut').length, 1, summary(inst));
  assert.equal(items(inst, 'Answered').length, 0, summary(inst));
  assert.notEqual(st(inst, 'Msg'), 'wait', summary(inst));
  await server.shutdown();
});
