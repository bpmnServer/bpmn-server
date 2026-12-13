// @features: conditional-event
// Conditional events (docs/design/conditional-events.md): a conditional event waits until its condition becomes true,
// checked at the end of each operation that changed the case, before it is saved; nothing polls. The rules: an
// intermediate one already true passes at once, false waits and fires when an invoke makes it true; an interrupting
// boundary cancels its task; a non-interrupting one fires on each change to true, not while it stays true; an event
// sub-process starts on one; after an event-based gateway it cancels the other branches; cascades settle, a loop is
// stopped; a condition that cannot be evaluated does not fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const cond = (expr) => `<bpmn:conditionalEventDefinition><bpmn:condition xsi:type="bpmn:tFormalExpression">${expr}</bpmn:condition></bpmn:conditionalEventDefinition>`;
const model = (id, body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="D_${id}" targetNamespace="t">
<bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;

async function serverWith(models) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
  return (await makeServer({ dir })).server;
}
const read = async (server, id) => server.dataStore.findInstance({ id }, 'full');
const st = (inst, el) => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');
const waiting = (id, el) => ({ id, 'items.elementId': el, 'items.status': 'wait' });

// an order waits until its stock is there
const STOCK = model('Stock', `
  <bpmn:startEvent id="S" /><bpmn:userTask id="Count" />
  <bpmn:intermediateCatchEvent id="Available">${cond('${data.stock >= data.quantity}')}</bpmn:intermediateCatchEvent>
  <bpmn:userTask id="Ship" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Count')}${flow('f2', 'Count', 'Available')}${flow('f3', 'Available', 'Ship')}${flow('f4', 'Ship', 'E')}`);

test('an intermediate condition already true when reached passes at once @spec:conditional-intermediate', async () => {
  const server = await serverWith({ Stock: STOCK });
  const { id } = await server.engine.start('Stock', { quantity: 5 });
  await server.engine.invoke(waiting(id, 'Count'), { stock: 10 });
  const inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'end');
  assert.equal(st(inst, 'Ship'), 'wait');
  await server.shutdown();
});

test('an intermediate condition false waits; the invoke that makes it true fires it, in the same operation @spec:conditional-intermediate', async () => {
  const server = await serverWith({ Stock: STOCK });
  const { id } = await server.engine.start('Stock', { quantity: 5 });
  await server.engine.invoke(waiting(id, 'Count'), { stock: 2 });
  let inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'wait', 'not enough stock: it waits');
  assert.equal(st(inst, 'Ship'), '');
  // the data changes, no step invoked (engine.updateData)
  await server.engine.updateData({ id }, { stock: 7 });
  inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'end');
  assert.equal(st(inst, 'Ship'), 'wait');
  await server.shutdown();
});

// a task with an interrupting boundary (cancelled) and a non-interrupting one (late)
const ORDER = model('Order', `
  <bpmn:startEvent id="S" /><bpmn:userTask id="Pick" /><bpmn:endEvent id="Done" />
  <bpmn:boundaryEvent id="Cancelled" attachedToRef="Pick">${cond('${data.cancelled === true}')}</bpmn:boundaryEvent>
  <bpmn:boundaryEvent id="Late" attachedToRef="Pick" cancelActivity="false">${cond('${data.delayDays > 3}')}</bpmn:boundaryEvent>
  <bpmn:scriptTask id="Tell" scriptFormat="JavaScript"><bpmn:script>data.told = (data.told ?? 0) + 1;</bpmn:script></bpmn:scriptTask>
  <bpmn:endEvent id="Stopped" /><bpmn:endEvent id="ToldEnd" />
  ${flow('f1', 'S', 'Pick')}${flow('f2', 'Pick', 'Done')}${flow('f3', 'Cancelled', 'Stopped')}${flow('f4', 'Late', 'Tell')}${flow('f5', 'Tell', 'ToldEnd')}`);

test('an interrupting boundary: its condition true cancels the task and takes its path @spec:conditional-boundary', async () => {
  const server = await serverWith({ Order: ORDER });
  const { id } = await server.engine.start('Order', {});
  let inst = await read(server, id);
  assert.equal(st(inst, 'Cancelled'), 'wait');
  // the case's data changed while Pick waits (a data-only change: the update operation)
  await server.engine.updateData({ id }, { cancelled: true });
  inst = await read(server, id);
  assert.equal(st(inst, 'Pick'), 'cancelled');
  assert.equal(st(inst, 'Stopped'), 'end');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('a non-interrupting boundary fires on each change to true, not while it stays true @spec:conditional-boundary @never:conditional-boundary', async () => {
  const server = await serverWith({ Order: ORDER });
  const { id } = await server.engine.start('Order', {});
  // the data changes, no step invoked: delayDays rises past 3, stays, falls, rises again
  const update = async data => server.engine.updateData({ id }, data);
  await update({ delayDays: 5 });
  let inst = await read(server, id);
  assert.equal(inst.data.told, 1, 'over 3: told once');
  assert.equal(st(inst, 'Pick'), 'wait', 'the task goes on');
  assert.equal(inst.items.filter(i => i.elementId === 'Late' && i.status === 'wait').length, 1, 'it waits again');
  await update({ delayDays: 6 });
  inst = await read(server, id);
  assert.equal(inst.data.told, 1, 'still over: not told again');
  await update({ delayDays: 1 });
  await update({ delayDays: 9 });
  inst = await read(server, id);
  assert.equal(inst.data.told, 2, 'false, then true again: told again');
  // the task done, the boundaries go with it
  await server.engine.invoke(waiting(id, 'Pick'), {});
  inst = await read(server, id);
  assert.equal(inst.status, 'end');
  assert.equal(inst.items.filter(i => i.status === 'wait').length, 0);
  await server.shutdown();
});

test('an event sub-process starts on its condition, in any step of the case @spec:conditional-event-subprocess', async () => {
  const server = await serverWith({ Cancel: model('Cancel', `
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'B')}${flow('f3', 'B', 'E')}
    <bpmn:subProcess id="OnCancel" triggeredByEvent="true">
      <bpmn:startEvent id="CS">${cond('${data.cancelled === true}')}</bpmn:startEvent>
      <bpmn:scriptTask id="Undo" scriptFormat="JavaScript"><bpmn:script>data.undone = true;</bpmn:script></bpmn:scriptTask>
      <bpmn:endEvent id="CE" />${flow('c1', 'CS', 'Undo')}${flow('c2', 'Undo', 'CE')}
    </bpmn:subProcess>`) });
  const { id } = await server.engine.start('Cancel', {});
  await server.engine.invoke(waiting(id, 'A'), { cancelled: false });
  let inst = await read(server, id);
  assert.equal(st(inst, 'Undo'), '', 'not cancelled: nothing');
  assert.equal(st(inst, 'CS'), 'wait');
  await server.engine.invoke(waiting(id, 'B'), { cancelled: true });
  inst = await read(server, id);
  assert.equal(st(inst, 'CS'), 'end', 'cancelled: its start fired');
  assert.equal(st(inst, 'Undo'), 'end', 'and the event sub-process ran');
  await server.shutdown();
});

test('after an event-based gateway: the condition fires first, the timer is cancelled @spec:conditional-after-gateway @never:conditional-after-gateway', async () => {
  const server = await serverWith({ Gate: model('Gate', `
    <bpmn:startEvent id="S" /><bpmn:userTask id="Order" /><bpmn:eventBasedGateway id="G" />
    <bpmn:intermediateCatchEvent id="Ready">${cond('${data.ready === true}')}</bpmn:intermediateCatchEvent>
    <bpmn:intermediateCatchEvent id="Week"><bpmn:timerEventDefinition><bpmn:timeDuration>P7D</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="E1" /><bpmn:endEvent id="E2" />
    ${flow('f1', 'S', 'Order')}${flow('f2', 'Order', 'G')}${flow('f3', 'G', 'Ready')}${flow('f4', 'G', 'Week')}${flow('f5', 'Ready', 'E1')}${flow('f6', 'Week', 'E2')}`) });
  const { id } = await server.engine.start('Gate', {});
  await server.engine.invoke(waiting(id, 'Order'), { ready: true });
  const inst = await read(server, id);
  assert.equal(st(inst, 'Ready'), 'end');
  assert.equal(st(inst, 'Week'), 'cancelled');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('a cascade settles in one operation: what one event\'s path sets fires the next @spec:conditional-cascade', async () => {
  const server = await serverWith({ Chain: model('Chain', `
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="P" /><bpmn:userTask id="T" />
    <bpmn:intermediateCatchEvent id="A">${cond('${data.a === true}')}</bpmn:intermediateCatchEvent>
    <bpmn:scriptTask id="SetB" scriptFormat="JavaScript"><bpmn:script>data.b = true;</bpmn:script></bpmn:scriptTask>
    <bpmn:intermediateCatchEvent id="B">${cond('${data.b === true}')}</bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="E1" /><bpmn:endEvent id="E2" /><bpmn:endEvent id="E3" />
    ${flow('f1', 'S', 'P')}${flow('f2', 'P', 'T')}${flow('f3', 'P', 'A')}${flow('f4', 'P', 'B')}
    ${flow('f5', 'A', 'SetB')}${flow('f6', 'SetB', 'E1')}${flow('f7', 'B', 'E2')}${flow('f8', 'T', 'E3')}`) });
  const { id } = await server.engine.start('Chain', {});
  await server.engine.invoke(waiting(id, 'T'), { a: true });
  const inst = await read(server, id);
  assert.equal(st(inst, 'A'), 'end');
  assert.equal(st(inst, 'B'), 'end', 'B fired by what A\'s path set, in the same operation');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('a condition that cannot be evaluated does not fire, and the case goes on @spec:conditional-cannot-evaluate @never:conditional-cannot-evaluate', async () => {
  const server = await serverWith({ Bad: model('Bad', `
    <bpmn:startEvent id="S" /><bpmn:userTask id="T" />
    <bpmn:boundaryEvent id="Broken" attachedToRef="T" cancelActivity="false">${cond('${data.x.y.z > 1}')}</bpmn:boundaryEvent>
    <bpmn:endEvent id="E" /><bpmn:endEvent id="E2" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'E')}${flow('f3', 'Broken', 'E2')}`) });
  const { id } = await server.engine.start('Bad', {});
  await server.engine.invoke(waiting(id, 'T'), {});
  const inst = await read(server, id);
  assert.equal(st(inst, 'T'), 'end');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('a conditional event is described by its condition', async () => {
  const server = await serverWith({ Stock: STOCK });
  const def = await server.definitions.load('Stock');
  const node = def.getNodeById('Available');
  const said = JSON.stringify(node.behaviours ? [...node.behaviours.values()].map(b => b.describe()) : []);
  assert.match(said, /data\.stock >= data\.quantity/);
  await server.shutdown();
});

test('updateData: a data-only change, no step invoked; refused on a case that has ended @spec:update-data @never:update-data', async () => {
  const server = await serverWith({ Stock: STOCK });
  const { id } = await server.engine.start('Stock', { quantity: 5 });
  await server.engine.updateData({ id }, { note: 'checked' });
  let inst = await read(server, id);
  assert.equal(inst.data.note, 'checked');
  assert.equal(st(inst, 'Count'), 'wait', 'no step was invoked');
  await server.engine.cancel({ id });
  await assert.rejects(() => server.engine.updateData({ id }, { note: 'late' }), /has ended/);
  await server.shutdown();
});

test('camunda:variableName: the condition is checked again only when that field changed @spec:conditional-variable-name', async () => {
  // the condition reads two fields; it watches one (stock): a change to quantity alone does not check it again
  const watched = model('Watched', `
  <bpmn:startEvent id="S" />
  <bpmn:intermediateCatchEvent id="Available"><bpmn:conditionalEventDefinition camunda:variableName="stock" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"><bpmn:condition xsi:type="bpmn:tFormalExpression">\${data.stock >= data.quantity}</bpmn:condition></bpmn:conditionalEventDefinition></bpmn:intermediateCatchEvent>
  <bpmn:userTask id="Ship" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Available')}${flow('f2', 'Available', 'Ship')}${flow('f3', 'Ship', 'E')}`);
  const server = await serverWith({ Watched: watched });
  const { id } = await server.engine.start('Watched', { quantity: 5, stock: 2 });
  let inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'wait', 'checked when reached: not enough');
  await server.engine.updateData({ id }, { quantity: 1 });
  inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'wait', 'quantity changed, stock did not: not checked');
  await server.engine.updateData({ id }, { stock: 3 });
  inst = await read(server, id);
  assert.equal(st(inst, 'Available'), 'end', 'stock changed: checked, and it holds');
  assert.equal(st(inst, 'Ship'), 'wait');
  await server.shutdown();
});

test('evaluateConditions starts each model whose own conditional start holds for the data, once; an event sub-process start is not one @spec:conditional-process-start @never:conditional-process-start', async () => {
  const startsOn = (id, expr) => model(id, `
  <bpmn:startEvent id="S">${cond(expr)}</bpmn:startEvent><bpmn:userTask id="Handle" /><bpmn:endEvent id="E" />
  ${flow('f1', 'S', 'Handle')}${flow('f2', 'Handle', 'E')}`);
  const server = await serverWith({
    Hot: startsOn('Hot', '${data.temperature > 30}'),
    Cold: startsOn('Cold', '${data.temperature &lt; 0}'),
    Broken: startsOn('Broken', '${data.no.such.field > 1}'),
    // a case's own event sub-process starts on its condition inside a case, never from evaluateConditions
    Inner: model('Inner', `<bpmn:startEvent id="S" /><bpmn:userTask id="T" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'E')}
      <bpmn:subProcess id="Sub" triggeredByEvent="true"><bpmn:startEvent id="SS">${cond('${data.temperature > 30}')}</bpmn:startEvent><bpmn:endEvent id="SE" />${flow('f3', 'SS', 'SE')}</bpmn:subProcess>`),
  });
  const started = await server.engine.evaluateConditions({ temperature: 35 });
  assert.deepEqual(started.map(e => e.instance.name), ['Hot'], 'only Hot holds; Broken cannot be evaluated; Inner is not started');
  const inst = await read(server, started[0].instance.id);
  assert.equal(inst.data.temperature, 35);
  assert.equal(st(inst, 'Handle'), 'wait');
  assert.deepEqual(await server.engine.evaluateConditions({ temperature: 10 }), [], 'none holds: nothing starts');
  assert.deepEqual((await server.engine.evaluateConditions({ temperature: -5 }, { models: ['Hot'] })), [], 'models narrows: Cold is not asked');
  assert.deepEqual((await server.engine.evaluateConditions({ temperature: -5 })).map(e => e.instance.name), ['Cold']);
  await server.shutdown();
});

test('a non-interrupting boundary whose path waits (a user task): it waits again under its task, and goes when the task ends @spec:conditional-boundary @spec:boundary-rearm-under-task', async () => {
  const server = await serverWith({ Waits: model('Waits', `
  <bpmn:startEvent id="S" /><bpmn:userTask id="Pick" /><bpmn:userTask id="Ship" /><bpmn:endEvent id="Done" />
  <bpmn:boundaryEvent id="Late" attachedToRef="Pick" cancelActivity="false">${cond('${data.delayDays > 3}')}</bpmn:boundaryEvent>
  <bpmn:userTask id="Tell" /><bpmn:endEvent id="Told" />
  ${flow('f1', 'S', 'Pick')}${flow('f2', 'Pick', 'Ship')}${flow('f3', 'Ship', 'Done')}${flow('f4', 'Late', 'Tell')}${flow('f5', 'Tell', 'Told')}`) });
  const { id } = await server.engine.start('Waits', {});
  await server.engine.updateData({ id }, { delayDays: 5 });
  await server.engine.invoke(waiting(id, 'Tell'), {});
  await server.engine.invoke(waiting(id, 'Pick'), {});
  let inst = await read(server, id);
  assert.equal(inst.items.filter(i => i.elementId === 'Late' && i.status === 'wait').length, 0, 'Pick ended: the boundary waiting again went with it');
  await server.engine.invoke(waiting(id, 'Ship'), {});
  inst = await read(server, id);
  assert.equal(inst.status, 'end');
  await server.shutdown();
});
