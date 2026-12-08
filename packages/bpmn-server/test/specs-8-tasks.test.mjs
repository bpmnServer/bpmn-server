// Specs (docs/specs.yaml), verified: probing round 8, the tasks and their inputs and outputs (elements/Tasks.ts,
// elements/behaviours/IOBehaviour.ts), chosen by coverage: the spec tests reached 55% of IOBehaviour and 67% of Tasks.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { NODE_ACTION } from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const io = inner => `<bpmn:extensionElements><camunda:inputOutput>${inner}</camunda:inputOutput></bpmn:extensionElements>`;
const input = (name, value) => `<camunda:inputParameter name="${name}">${value}</camunda:inputParameter>`;
const output = (name, value) => value == null ? `<camunda:outputParameter name="${name}" />` : `<camunda:outputParameter name="${name}">${value}</camunda:outputParameter>`;

async function run(name, body, data = {}, services = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir, services });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id, execution };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const proc = (name, inner) => `<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process>`;
const userIn = (id, ios) => `<bpmn:userTask id="${id}">${io(ios)}</bpmn:userTask>`;

// -------------------------------------------------------------------------------------------- inputs and outputs
test('IO1 a task\'s input parameters are its own: in its input, not in the case\'s data @spec:io-input-own @never:io-input-own', async () => {
  const { server, id } = await run('IO1', proc('IO1', `<bpmn:startEvent id="S" />${userIn('T', input('amount', '${data.x * 2}'))}<bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'E')}`), { x: 21 });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'T')[0].input?.amount, 42, 'its input: ' + JSON.stringify(items(inst, 'T')[0].input));
  assert.equal(inst.data.amount, undefined, 'not in the case\'s data');
  await server.shutdown();
});

test('IO2 a task\'s inputs are worked out when it starts: a later change to the data does not change them @spec:io-input-at-start @never:io-input-at-start', async () => {
  const { server, id } = await run('IO2', proc('IO2', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />${userIn('T', input('seen', '${data.x}'))}<bpmn:userTask id="Other" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'T')}${flow('f3', 'Split', 'Other')}`), { x: 'first' });
  await server.engine.invoke({ id, 'items.elementId': 'Other', 'items.status': 'wait' }, { x: 'later' });
  const inst = await stored(server, id);
  assert.equal(inst.data.x, 'later');
  assert.equal(items(inst, 'T')[0].input?.seen, 'first', 'worked out at its start: ' + JSON.stringify(items(inst, 'T')[0].input));
  await server.shutdown();
});

test('IO3 a list input evaluates each entry, a map input each value; both kept when the case is saved and read back @spec:io-input-list-map @never:io-input-list-map', async () => {
  const list = `<camunda:inputParameter name="names"><camunda:list><camunda:value>\${data.a}</camunda:value><camunda:value>\${data.b}</camunda:value></camunda:list></camunda:inputParameter>`;
  const map = `<camunda:inputParameter name="who"><camunda:map><camunda:entry key="first">\${data.a}</camunda:entry><camunda:entry key="second">\${data.b}</camunda:entry></camunda:map></camunda:inputParameter>`;
  const { server, id } = await run('IO3', proc('IO3', `<bpmn:startEvent id="S" />${userIn('T', list + map)}${flow('f1', 'S', 'T')}`), { a: 'Ann', b: 'Bob' });
  const inst = await stored(server, id);
  const got = items(inst, 'T')[0].input ?? {};
  assert.deepEqual(got.names, ['Ann', 'Bob'], 'the list: ' + JSON.stringify(got));
  assert.deepEqual(got.who, { first: 'Ann', second: 'Bob' }, 'the map, as read back: ' + JSON.stringify(got));
  await server.shutdown();
});

test('IO4 an output parameter sets the case\'s data from the task\'s result; with no value, the whole result @spec:io-output-to-data', async () => {
  const { server, id } = await run('IO4', proc('IO4', `<bpmn:startEvent id="S" />
    <bpmn:serviceTask id="T" camunda:delegateExpression="score">${io(output('score', '$output.value') + output('all'))}</bpmn:serviceTask><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`), {}, { score: async () => ({ value: 7, note: 'ok' }) });
  const inst = await stored(server, id);
  assert.equal(inst.data.score, 7, summary(inst));
  assert.deepEqual(inst.data.all, { value: 7, note: 'ok' }, 'the whole result');
  await server.shutdown();
});

test('IO5 an output parameter writes the data of the task\'s scope: in a sub-process run once, the case\'s (it has no scope of its own); in a multi-instance round, the round\'s own @spec:io-output-scope @never:io-output-scope', async () => {
  const { server, id } = await run('IO5', proc('IO5', `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:serviceTask id="T" camunda:delegateExpression="score">${io(output('score', '$output.value'))}</bpmn:serviceTask><bpmn:endEvent id="SE" />
      ${flow('g1', 'SS', 'T')}${flow('g2', 'T', 'SE')}</bpmn:subProcess>
    <bpmn:subProcess id="Each"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.list}" camunda:elementVariable="n" />
      <bpmn:startEvent id="ES" /><bpmn:serviceTask id="R" camunda:delegateExpression="round">${io(output('got', '$output.value'))}</bpmn:serviceTask><bpmn:userTask id="Inside" />
      ${flow('h1', 'ES', 'R')}${flow('h2', 'R', 'Inside')}</bpmn:subProcess>
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'Each')}`), { list: [1, 2] }, { score: async () => ({ value: 7 }), round: async input => ({ value: 'r' + Math.random().toString(36).slice(2, 6) }) });
  const inst = await stored(server, id);
  assert.equal(inst.data.score, 7, 'a sub-process run once: the case\'s data: ' + JSON.stringify(inst.data));
  assert.equal(inst.data.got, undefined, 'a round\'s output not the case\'s: ' + JSON.stringify(inst.data));
  const rounds = Object.values(inst.data.Each ?? {}).filter(v => v && typeof v === 'object' && 'got' in v);
  assert.equal(rounds.length, 2, 'each round its own: ' + JSON.stringify(inst.data));
  assert.notEqual(rounds[0].got, rounds[1].got, 'not one round\'s over another\'s');
  await server.shutdown();
});

// -------------------------------------------------------------------------------------------- scripts and services
test('T1 a script task that answers with a BPMN error raises it: its boundary takes it @spec:script-bpmn-error @never:script-bpmn-error', async () => {
  const { server, id } = await run('T1', `${proc('T1', `<bpmn:startEvent id="S" />
    <bpmn:scriptTask id="T" scriptFormat="JavaScript"><bpmn:script>return { bpmnError: 'NoStock' };</bpmn:script></bpmn:scriptTask>
    <bpmn:boundaryEvent id="B" attachedToRef="T"><bpmn:errorEventDefinition errorRef="Err" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Normal" /><bpmn:userTask id="Handle" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Normal')}${flow('f3', 'B', 'Handle')}`)}<bpmn:error id="Err" errorCode="NoStock" />`);
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'Normal'), '', 'not its normal way: ' + summary(inst));
  await server.shutdown();
});

test('T2 a service that answers with a BPMN error raises it: its boundary takes it, not the normal way @spec:service-bpmn-error @never:service-bpmn-error', async () => {
  const { server, id } = await run('T2', `${proc('T2', `<bpmn:startEvent id="S" />
    <bpmn:serviceTask id="T" camunda:delegateExpression="check" />
    <bpmn:boundaryEvent id="B" attachedToRef="T"><bpmn:errorEventDefinition errorRef="Err" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Normal" /><bpmn:userTask id="Handle" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Normal')}${flow('f3', 'B', 'Handle')}`)}<bpmn:error id="Err" errorCode="Bad" />`,
    {}, { check: async () => ({ bpmnError: 'Bad' }) });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'Normal'), '', summary(inst));
  await server.shutdown();
});

test('T3 a service that answers with an escalation raises it: a non-interrupting boundary takes it and the task goes on its way @spec:service-escalation', async () => {
  const { server, id } = await run('T3', `${proc('T3', `<bpmn:startEvent id="S" />
    <bpmn:serviceTask id="T" camunda:delegateExpression="check" />
    <bpmn:boundaryEvent id="B" attachedToRef="T" cancelActivity="false"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Normal" /><bpmn:userTask id="Notify" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Normal')}${flow('f3', 'B', 'Notify')}`)}<bpmn:escalation id="Esc" escalationCode="Late" />`,
    {}, { check: async () => ({ escalation: 'Late' }) });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Notify'), 'wait', summary(inst));
  assert.equal(st(inst, 'Normal'), 'wait', 'and on its way: ' + summary(inst));
  await server.shutdown();
});

test('T4 a service can make its task wait: it waits until invoked, then goes on with the data given @spec:service-wait @never:service-wait', async () => {
  const { server, id } = await run('T4', proc('T4', `<bpmn:startEvent id="S" /><bpmn:serviceTask id="T" camunda:delegateExpression="later" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`), {}, { later: async (input, context) => { context.item.context.action = NODE_ACTION.wait; return {}; } });
  let inst = await stored(server, id);
  assert.equal(st(inst, 'T'), 'wait', summary(inst));
  assert.equal(st(inst, 'After'), '', 'not yet: ' + summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, { answer: 'yes' });
  inst = await stored(server, id);
  assert.equal(st(inst, 'T'), 'end', summary(inst));
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  assert.equal(inst.data.answer, 'yes');
  await server.shutdown();
});

test('T5 a service named with dots reaches the service inside, called as its owner\'s method @spec:service-dotted-name', async () => {
  const hr = { prefix: 'HR', async record(input) { return { by: this.prefix, days: input.days }; } };
  const { server, id } = await run('T5', proc('T5', `<bpmn:startEvent id="S" />
    <bpmn:serviceTask id="T" camunda:delegateExpression="hr.record">${io(input('days', '${data.days}') + output('rec', '$output'))}</bpmn:serviceTask><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`), { days: 3 }, { hr });
  const inst = await stored(server, id);
  assert.deepEqual(inst.data.rec, { by: 'HR', days: 3 }, summary(inst));
  await server.shutdown();
});

// -------------------------------------------------------------------------------------------- business rule tasks
const dmn = (rules) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="D" name="D" namespace="http://camunda.org/schema/1.0/dmn">
  <decision id="Tier" name="Tier"><decisionTable id="DT" hitPolicy="COLLECT">
    <input id="I1" label="score"><inputExpression id="IE1" typeRef="number"><text>score</text></inputExpression></input>
    <output id="O1" label="tier" name="tier" typeRef="string" />
    ${rules.map(([when, then], k) => `<rule id="R${k}"><inputEntry id="E${k}"><text>${when}</text></inputEntry><outputEntry id="OE${k}"><text>"${then}"</text></outputEntry></rule>`).join('')}
  </decisionTable></decision></definitions>`;
async function decide(name, attrs, data, rules) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Tier.dmn'), dmn(rules));
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${proc(name, `<bpmn:startEvent id="S" /><bpmn:businessRuleTask id="T" camunda:decisionRef="Tier" ${attrs} /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`)}</bpmn:definitions>`);
  const made = await makeServer({ dir });
  let error = null, id = null;
  try { id = (await made.server.engine.start(name, data)).id; } catch (e) { error = e; }
  const inst = id ? await stored(made.server, id) : null;
  await made.server.shutdown();
  return { inst, error };
}

test('B1 a business rule task\'s result goes to its result variable, shaped as mapDecisionResult asks (singleEntry, collectEntries, resultList) @spec:decision-result-mapping', async () => {
  const one = [['> 50', 'gold']], two = [['> 50', 'gold'], ['> 10', 'silver']];
  assert.equal((await decide('B1a', 'camunda:resultVariable="tier" camunda:mapDecisionResult="singleEntry"', { score: 60 }, one)).inst.data.tier, 'gold');
  assert.deepEqual((await decide('B1b', 'camunda:resultVariable="tier" camunda:mapDecisionResult="collectEntries"', { score: 60 }, two)).inst.data.tier, ['gold', 'silver']);
  assert.deepEqual((await decide('B1c', 'camunda:resultVariable="tier" camunda:mapDecisionResult="resultList"', { score: 60 }, two)).inst.data.tier, [{ tier: 'gold' }, { tier: 'silver' }]);
});

test('B2 a single result asked for, and two rules match: the task fails, the case does not go on as if decided @spec:decision-single-result-many @never:decision-single-result-many', async () => {
  const { inst, error } = await decide('B2', 'camunda:resultVariable="tier" camunda:mapDecisionResult="singleResult"', { score: 60 }, [['> 50', 'gold'], ['> 10', 'silver']]);
  const after = inst ? st(inst, 'After') : '';
  assert.notEqual(after, 'wait', 'not on as if decided: ' + (inst ? summary(inst) : error?.message));
  assert.ok(error || ['error', 'failed'].includes(inst?.status) || st(inst, 'T').includes('error'), 'the failure said: ' + (inst ? summary(inst) : ''));
});

// -------------------------------------------------------------------------------------------- send and receive tasks
test('M1 a receive task waits for its message; the message completes it and the case goes on @spec:receive-task-message @never:receive-task-message', async () => {
  const { server, id } = await run('M1', `${proc('M1', `<bpmn:startEvent id="S" /><bpmn:receiveTask id="R" messageRef="Msg" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'R')}${flow('f2', 'R', 'After')}`)}<bpmn:message id="Msg" name="Paid" />`);
  let inst = await stored(server, id);
  assert.equal(st(inst, 'R'), 'wait', summary(inst));
  await server.engine.throwMessage('Paid', { amount: 5 }, { id });
  inst = await stored(server, id);
  assert.equal(st(inst, 'R'), 'end', summary(inst));
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});

test('M2 a send task sends its message: a case waiting for it receives it @spec:send-task-message @never:send-task-message', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'M2r.bpmn'), `${head}${proc('M2r', `<bpmn:startEvent id="S" /><bpmn:receiveTask id="R" messageRef="Msg" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'R')}${flow('f2', 'R', 'After')}`)}<bpmn:message id="Msg" name="Ping" /></bpmn:definitions>`);
  fs.writeFileSync(path.join(dir, 'M2s.bpmn'), `${head}${proc('M2s', `<bpmn:startEvent id="S" /><bpmn:sendTask id="Send" messageRef="Msg" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Send')}${flow('f2', 'Send', 'After')}`)}<bpmn:message id="Msg" name="Ping" /></bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  const waiting = await server.engine.start('M2r', {});
  await server.engine.start('M2s', {});
  const inst = await stored(server, waiting.id);
  assert.equal(st(inst, 'R'), 'end', 'received: ' + summary(inst));
  await server.shutdown();
});

// -------------------------------------------------------------------------------------------- user tasks
test('U1 a user task\'s due date and priority are worked out as it starts, from the case\'s data @spec:user-task-attributes', async () => {
  const { server, id } = await run('U1', proc('U1', `<bpmn:startEvent id="S" />
    <bpmn:userTask id="T" camunda:dueDate="\${data.due}" camunda:priority="\${data.level}" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'E')}`),
    { due: '2027-01-04T09:00:00.000Z', level: 'High' });
  const inst = await stored(server, id);
  const t = items(inst, 'T')[0];
  assert.equal(new Date(t.dueDate).toISOString(), '2027-01-04T09:00:00.000Z', JSON.stringify(t));
  assert.equal(t.priority, 'High');
  await server.shutdown();
});
