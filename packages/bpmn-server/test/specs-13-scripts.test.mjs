// @features: script-task, errors-escalations, expressions, sandbox, multi-instance, listeners
// Specs (docs/specs.yaml), verified: probing round 13, scripts and their context (engine/ScriptHandler.ts,
// engine/SandboxScriptHandler.ts, engine/Context.ts), chosen by coverage and by round 11's list of what was not covered.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { SandboxScriptHandler } from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const proc = (name, inner) => `<bpmn:process id="${name}" isExecutable="true">${inner}</bpmn:process>`;
const script = (id, text) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${text}</bpmn:script></bpmn:scriptTask>`;

async function run(name, body, data = {}, extra = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir, extra });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

// ------------------------------------------------------------------------------------------------- a script's text
const hashes = `data.tag = '#urgent'; data.code = 'A#1#2';`;

test('SC1 a script runs as written: a # in its text is kept @spec:script-text-kept @never:script-text-kept', async () => {
  const { server, id } = await run('SC1', proc('SC1', `<bpmn:startEvent id="S" />${script('T', hashes)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`));
  const inst = await stored(server, id);
  assert.equal(inst.data.tag, '#urgent', summary(inst));
  assert.equal(inst.data.code, 'A#1#2');
  await server.shutdown();
});

test('SC1b the same in the sandbox @spec:script-text-kept', async () => {
  const { server, id } = await run('SC1b', proc('SC1b', `<bpmn:startEvent id="S" />${script('T', hashes)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`), {}, { scriptHandler: () => new SandboxScriptHandler({ timeLimit: 1000 }) });
  const inst = await stored(server, id);
  assert.equal(inst.data.tag, '#urgent', summary(inst));
  assert.equal(inst.data.code, 'A#1#2');
  await server.shutdown();
});

test('SC1c a script that starts with # (the old mark) still runs, without it @spec:script-text-kept', async () => {
  const { server, id } = await run('SC1c', proc('SC1c', `<bpmn:startEvent id="S" />${script('T', `#data.x = 1; data.tag = '#a';`)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'After')}`));
  const inst = await stored(server, id);
  assert.equal(inst.data.x, 1, summary(inst));
  assert.equal(inst.data.tag, '#a');
  await server.shutdown();
});

// --------------------------------------------------------------------------------------- a script's escalation
const escalating = (name, interrupting) => `${proc(name, `<bpmn:startEvent id="S" />
    ${script('T', `return { escalation: 'Late' };`)}
    <bpmn:boundaryEvent id="B" attachedToRef="T" cancelActivity="${interrupting}"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Normal" /><bpmn:userTask id="Handle" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Normal')}${flow('f3', 'B', 'Handle')}`)}<bpmn:escalation id="Esc" escalationCode="Late" />`;

test('SC2 a script task that answers { escalation }: a non-interrupting boundary takes it, and the task goes on its way too @spec:script-escalation @never:script-escalation', async () => {
  const { server, id } = await run('SC2', escalating('SC2', false));
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'Normal'), 'wait', 'it carries on: ' + summary(inst));
  assert.equal(st(inst, 'T'), 'end', summary(inst));
  await server.shutdown();
});

test('SC3 a script task that answers { escalation } at an interrupting boundary leaves by the boundary only @spec:script-escalation-interrupting @never:script-escalation-interrupting', async () => {
  const { server, id } = await run('SC3', escalating('SC3', true));
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'Normal'), '', 'not its normal way: ' + summary(inst));
  await server.shutdown();
});

// ------------------------------------------------------------------------------------- the scope chain (data.md)
const xsi = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
const cond = (id, s, t, body, language) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression"${language ? ` language="${language}"` : ''}>${body}</bpmn:conditionExpression></bpmn:sequenceFlow>`;
const eachRun = (name, inner, flows) => proc(name, `<bpmn:startEvent id="S" />
    <bpmn:subProcess id="Each"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.people}" camunda:elementVariable="who" />
      <bpmn:startEvent id="SS" />${inner}${flows}
    </bpmn:subProcess><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Each')}${flow('f2', 'Each', 'After')}`);
async function runX(name, body, data) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head.replace('<bpmn:definitions ', `<bpmn:definitions ${xsi} `)}${body}</bpmn:definitions>`);
  const made = await makeServer({ dir });
  const execution = await made.server.engine.start(name, data);
  return { ...made, dir, id: execution.id };
}

test('SC4 a FEEL condition in a loop\'s run reads the run\'s own names, then the process\'s @spec:scope-chain-feel @never:scope-chain-feel', async () => {
  const { server, id } = await runX('SC4', eachRun('SC4', `<bpmn:exclusiveGateway id="G" /><bpmn:userTask id="Big" /><bpmn:userTask id="Small" />`,
    `${flow('s1', 'SS', 'G')}${cond('s2', 'G', 'Big', 'who.amount &gt; limit', 'feel')}${cond('s3', 'G', 'Small', 'who.amount &lt;= limit', 'feel')}`),
    { limit: 100, people: [{ amount: 500 }, { amount: 50 }, { amount: 700 }] });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'Big').length, 2, summary(inst));
  assert.equal(items(inst, 'Small').length, 1, summary(inst));
  await server.shutdown();
});

test('SC5 a run that sets a name the process has sets its own: the process\'s stays as it was @spec:scope-chain-write @never:scope-chain-write', async () => {
  const { server, id } = await runX('SC5', eachRun('SC5', script('W', `data.count = (data.count || 0) + 1; data.list.push(data.who);`) + `<bpmn:endEvent id="SE" />`,
    `${flow('s1', 'SS', 'W')}${flow('s2', 'W', 'SE')}`), { count: 10, list: [], people: ['a', 'b'] });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  assert.equal(inst.data.count, 10, 'a name set in a run is the run\'s: ' + JSON.stringify(inst.data));
  const runs = JSON.stringify(inst.data.Each);
  assert.equal((runs.match(/"count":11/g) ?? []).length, 2, 'each run read 10 through the chain and set its own 11: ' + runs);
  // nothing is copied: an object read through the chain is the process's own, so changing it changes the process's
  assert.deepEqual([...inst.data.list].sort(), ['a', 'b'], 'the process\'s list, changed in place by each run');
  await server.shutdown();
});

// --------------------------------------------------------------------------------- a process's own scripts
test('SC6 a script on the process\'s start runs once, on the case\'s data, before the first step @spec:process-script @never:process-script', async () => {
  const { server, id } = await runX('SC6', proc('SC6', `<bpmn:extensionElements><camunda:executionListener event="start"><camunda:script scriptFormat="JavaScript">data.runs = (data.runs || 0) + 1; data.tag = '#' + instance.name;</camunda:script></camunda:executionListener></bpmn:extensionElements>
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="G" /><bpmn:userTask id="Yes" /><bpmn:userTask id="No" />
    ${flow('f1', 'S', 'G')}${cond('f2', 'G', 'Yes', '${data.runs === 1}')}${cond('f3', 'G', 'No', '${data.runs !== 1}')}`), {});
  const inst = await stored(server, id);
  assert.equal(inst.data.runs, 1, summary(inst));
  assert.equal(inst.data.tag, '#SC6');
  assert.equal(st(inst, 'Yes'), 'wait', 'the first step saw it: ' + summary(inst));
  assert.equal(st(inst, 'No'), '', summary(inst));
  await server.shutdown();
});
