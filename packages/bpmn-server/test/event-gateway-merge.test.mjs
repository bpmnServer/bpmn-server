// @features: event-based-gateway
// An event-based gateway with more than one flow in (a loop back into it: a reminder, a complaint) is a merge, not a
// join: each arrival waits for its events, and the one that comes first cancels the others. It was joined as a
// converging gateway: a branch's arrival went on as its parent token from the item before, and the event that came
// first no longer cancelled the others (the case stayed running, a payment's timer kept waiting; a second reminder made
// a second payment wait). Found making the catalog's invoicing and pizza examples run, 2026-12-06.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const timer = `<bpmn:timerEventDefinition><bpmn:timeDuration>P14D</bpmn:timeDuration></bpmn:timerEventDefinition>`;
// invoicing: billable (an exclusive gateway first: the gateway is reached on a branch token), then the payment or
// 14 days, which remind and wait again
const INVOICE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:process id="Invoice" isExecutable="true">
  <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Billable" default="toNone" /><bpmn:endEvent id="None" />
  <bpmn:scriptTask id="Send" scriptFormat="JavaScript"><bpmn:script>data.sent = true;</bpmn:script></bpmn:scriptTask>
  <bpmn:eventBasedGateway id="Wait" /><bpmn:receiveTask id="Paid" /><bpmn:intermediateCatchEvent id="Days">${timer}</bpmn:intermediateCatchEvent>
  <bpmn:scriptTask id="Remind" scriptFormat="JavaScript"><bpmn:script>data.reminders = (data.reminders ?? 0) + 1;</bpmn:script></bpmn:scriptTask>
  <bpmn:endEvent id="Settled" />
  ${flow('f1', 'S', 'Billable')}${flow('toSend', 'Billable', 'Send', '${data.hours > 0}')}${flow('toNone', 'Billable', 'None')}
  ${flow('f3', 'Send', 'Wait')}${flow('f4', 'Wait', 'Paid')}${flow('f5', 'Wait', 'Days')}${flow('f6', 'Days', 'Remind')}${flow('f7', 'Remind', 'Wait')}${flow('f8', 'Paid', 'Settled')}
</bpmn:process></bpmn:definitions>`;

async function invoice() {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Invoice.bpmn'), INVOICE);
  return (await makeServer({ dir })).server;
}
const read = async (server, id) => server.dataStore.findInstance({ id }, 'full');
const st = (inst, el) => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');

test('paid first: the timer cancelled, the case ends', async () => {
  const server = await invoice();
  const { id } = await server.engine.start('Invoice', { hours: 3 });
  await server.engine.invoke({ id, 'items.elementId': 'Paid', 'items.status': 'wait' }, {});
  const inst = await read(server, id);
  assert.equal(st(inst, 'Days'), 'cancelled');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});

test('14 days first, twice: reminded twice, one payment waits each time; paid, the case ends', async () => {
  const server = await invoice();
  const { id } = await server.engine.start('Invoice', { hours: 3 });
  for (let n = 1; n <= 2; n++) {
    await server.engine.invoke({ id, 'items.elementId': 'Days', 'items.status': 'wait' }, {});
    const inst = await read(server, id);
    assert.equal(inst.items.filter(i => i.elementId === 'Paid' && i.status === 'wait').length, 1, `one payment waits after reminder ${n}`);
    assert.equal(inst.items.filter(i => i.elementId === 'Days' && i.status === 'wait').length, 1, `one timer waits after reminder ${n}`);
  }
  await server.engine.invoke({ id, 'items.elementId': 'Paid', 'items.status': 'wait' }, {});
  const inst = await read(server, id);
  assert.equal(inst.data.reminders, 2);
  assert.equal(inst.items.filter(i => i.elementId === 'Days' && i.status === 'wait').length, 0, 'no timer left');
  assert.equal(inst.status, 'end');
  await server.shutdown();
});
