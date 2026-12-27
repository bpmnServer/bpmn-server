// @features: add-ons, service-task, business-rule-task
// Specs (docs/specs.yaml), verified: probing round 15, the context handed to the application's code
// (engine/Context.ts, docs/design/context-object.md), chosen by coverage (78% from the spec tests) and by round 13's
// list: its kinds and its promises ("made per call", "the live objects") that no spec named.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { currentContext } from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const proc = (name, inner) => `<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process>`;
const service = (id, name) => `<bpmn:serviceTask id="${id}" camunda:delegateExpression="${name}" />`;

async function run(name, body, services = {}, data = {}, files = {}, dir = definitionsFolder()) {
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), text);
  const made = await makeServer({ dir, services });
  const execution = await made.server.engine.start(name, data);
  return { ...made, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const pause = ms => new Promise(r => setTimeout(r, ms));

test('CT1 a context holds the live objects: what a service sets in context.data is the case\'s, saved with its step @spec:context-live-data', async () => {
  const { server, id } = await run('CT1', proc('CT1', `<bpmn:startEvent id="S" />${service('Call', 'mark')}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}`), { mark: async (input, context) => { context.data.marked = 'yes'; context.instance.data.seen = 1; } });
  const inst = await stored(server, id);
  assert.equal(inst.data.marked, 'yes', summary(inst));
  assert.equal(inst.data.seen, 1);
  await server.shutdown();
});

test('CT2 a context is made per call: two services in flight at once each keep their own item @spec:context-per-call @never:context-per-call', async () => {
  const seen = {};
  const slow = name => async (input, context) => { const before = context.item.elementId; await pause(name === 'a' ? 80 : 20); seen[name] = [before, context.item.elementId, context.source.elementId]; };
  const { server, id } = await run('CT2', proc('CT2', `<bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" />${service('A', 'a')}${service('B', 'b')}
    <bpmn:parallelGateway id="J" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'A')}${flow('f3', 'G', 'B')}${flow('f4', 'A', 'J')}${flow('f5', 'B', 'J')}${flow('f6', 'J', 'After')}`), { a: slow('a'), b: slow('b') });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  assert.deepEqual(seen.a, ['A', 'A', 'A'], 'A\'s context stayed A\'s: ' + JSON.stringify(seen));
  assert.deepEqual(seen.b, ['B', 'B', 'B'], JSON.stringify(seen));
  await server.shutdown();
});

test('CT3 outbox.add without a kind fails the step, and it sends nothing @spec:context-outbox-kind @never:context-outbox-kind', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'CT3.bpmn'), `${head}${proc('CT3', `<bpmn:startEvent id="S" />${service('Call', 'send')}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}`)}</bpmn:definitions>`);
  const { server } = await makeServer({ dir, services: { send: async (input, context) => { context.outbox.add('note', { n: 1 }); context.outbox.add(''); } } });
  await assert.rejects(() => server.engine.start('CT3', {}), /a kind is needed/, 'the step\'s failure is said to the caller');
  const [inst] = await server.dataStore.findInstances({ name: 'CT3' }, 'full');
  assert.equal(st(inst, 'Call'), 'error', summary(inst));
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  assert.deepEqual(inst.outbox ?? [], [], 'not even what it added before');
  await server.shutdown();
});

const TIER = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="D" name="D" namespace="http://camunda.org/schema/1.0/dmn">
  <decision id="Tier" name="Tier"><decisionTable id="DT">
    <input id="I1" label="score"><inputExpression id="IE1" typeRef="number"><text>score</text></inputExpression></input>
    <output id="O1" label="tier" name="tier" typeRef="string" />
    <rule id="R1"><inputEntry id="E1"><text>-</text></inputEntry><outputEntry id="OE1"><text>appServices.tierOf(score)</text></outputEntry></rule>
  </decisionTable></decision></definitions>`;

test('CT4 a service a decision calls reads the decision\'s context by currentContext() (kind dmn: the decision, its input, the item), its arguments unchanged @spec:context-dmn-kind @never:context-dmn-kind', async () => {
  let args = null;
  const { server, id } = await run('CT4', proc('CT4', `<bpmn:startEvent id="S" /><bpmn:businessRuleTask id="T" camunda:decisionRef="Tier" camunda:resultVariable="tier" camunda:mapDecisionResult="singleEntry" />
    <bpmn:userTask id="After" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`),
    { tierOf: (score, more) => {
      const context = currentContext();
      args = { score, more, kind: context?.source?.kind, decision: context?.decision, item: context?.item?.elementId, input: context?.input?.score };
      return score > 50 ? 'gold' : 'silver';
    } },
    { score: 60 }, { 'Tier.dmn': TIER });
  const inst = await stored(server, id);
  assert.equal(inst.data.tier, 'gold', 'the decision called it: ' + summary(inst));
  assert.deepEqual(args, { score: 60, more: undefined, kind: 'dmn', decision: 'Tier', item: 'T', input: 60 });
  assert.equal(currentContext(), undefined, 'none outside a decision');
  await server.shutdown();
});

test('CT5 a service an assignment policy\'s cell calls reads the policy\'s context by currentContext() (kind dmn, policy assignment, the task\'s item) @spec:context-dmn-kind', async () => {
  const policy = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="P" name="P">
  <decision id="Who" name="Who"><decisionTable hitPolicy="FIRST">
    <input id="I1" label="amount"><inputExpression typeRef="number"><text>amount</text></inputExpression></input>
    <output id="O1" name="assignee" typeRef="string" />
    <rule id="R1"><inputEntry id="E1"><text>-</text></inputEntry><outputEntry id="OE1"><text>appServices.approverOf(amount)</text></outputEntry></rule>
  </decisionTable></decision></definitions>`;
  const dir = definitionsFolder();
  fs.mkdirSync(path.join(dir, 'assignment'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assignment', 'Who.dmn.xml'), policy);
  let seen = null;
  const { server, id } = await run('CT5', proc('CT5', `<bpmn:startEvent id="S" /><bpmn:userTask id="Approve" camunda:assignmentPolicy="Who" />${flow('f1', 'S', 'Approve')}`),
    { approverOf: amount => { const c = currentContext(); seen = { kind: c?.source?.kind, policy: c?.source?.policy, item: c?.item?.elementId, instance: !!c?.instance?.id }; return amount > 100 ? 'boss' : 'lead'; } },
    { amount: 500 }, {}, dir);
  const inst = await stored(server, id);
  assert.equal(inst.items.find(i => i.elementId === 'Approve').assignee, 'boss', summary(inst));
  assert.deepEqual(seen, { kind: 'dmn', policy: 'assignment', item: 'Approve', instance: true });
  await server.shutdown();
});
