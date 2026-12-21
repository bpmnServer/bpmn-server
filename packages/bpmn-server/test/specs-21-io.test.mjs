// @features: input-output, script-task, failed-retry
// Specs (docs/specs.yaml), verified: probing round 21, a step's input and output parameters (elements/behaviours/
// IOBehaviour.ts), chosen by coverage: a camunda:script parameter, a text input with ${...} parts, and a parameter
// that fails as its step starts.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryDocumentStore, SandboxScriptHandler } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = (id, body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D_${id}" targetNamespace="t">
<bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
/** S -> T (user, the parameters given) -> N (user) -> E */
const withIO = (id, io) => model(id, `<bpmn:startEvent id="S" /><bpmn:userTask id="T"><bpmn:extensionElements><camunda:inputOutput>${io}</camunda:inputOutput></bpmn:extensionElements></bpmn:userTask>
  <bpmn:userTask id="N" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'N')}${flow('f3', 'N', 'E')}`);
const script = (kind, name, body) => `<camunda:${kind}Parameter name="${name}"><camunda:script scriptFormat="JavaScript">${body}</camunda:script></camunda:${kind}Parameter>`;
async function serverWith(models, extra = {}) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
  return (await makeServer({ dir, store: new MemoryDocumentStore(), extra })).server;
}
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const itemOf = (inst, el) => inst.items.find(i => i.elementId === el);
const said = inst => inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

// ---- a camunda:script parameter

const SCRIPTS = [
  script('input', 'one', 'data.a * 2'),
  script('input', 'statements', 'var y = data.a; y * 3'),
  script('input', 'loop', 'var n = 0;\nfor (var i = 0; i &lt; 3; i++) n += i;\nn;'),
  script('input', 'returned', 'if (data.a &gt; 1) { return "big"; }\nreturn "small";'),
  script('input', 'inner', '[1, 2].map(x =&gt; { return x * data.a; })'),
  script('output', 'total', 'var z = data.a + 100; z'),
].join('');

for (const [handler, extra] of [['the server\'s scripts', {}], ['the sandbox', { scriptHandler: () => new SandboxScriptHandler() }]])
  test(`IO6 a camunda:script parameter is its script's value: one expression, the last statement's, or what it returns (${handler}) @spec:io-script-parameter @never:io-script-parameter`, async () => {
    const server = await serverWith({ IO6: withIO('IO6', SCRIPTS) }, extra);
    const id = (await server.engine.start('IO6', { a: 5 })).id;
    assert.deepEqual(itemOf(await stored(server, id), 'T').input,
      { one: 10, statements: 15, loop: 3, returned: 'big', inner: [5, 10] });
    await server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, {});
    assert.equal((await stored(server, id)).data.total, 105, 'an output script, its last statement');
    await server.shutdown();
  });

// ---- a text input

test('IO7 a text input is its text, its ${...} parts filled in; one ${...} alone is its value, of its type @spec:io-input-text', async () => {
  const server = await serverWith({ IO7: withIO('IO7', `<camunda:inputParameter name="greet">Hello \${data.name}!</camunda:inputParameter>
    <camunda:inputParameter name="plain">just text</camunda:inputParameter><camunda:inputParameter name="next">\${data.a + 1}</camunda:inputParameter>`) });
  const id = (await server.engine.start('IO7', { a: 5, name: 'Ann' })).id;
  assert.deepEqual(itemOf(await stored(server, id), 'T').input, { greet: 'Hello Ann!', plain: 'just text', next: 6 });
  await server.shutdown();
});

// ---- a parameter that fails as its step starts

test('F1 an input parameter that fails as its step starts fails the step as its work would: the item error, saved; fixed, a retry runs it from its start @spec:step-start-failure @never:step-start-failure', async () => {
  // T -> Svc (a script: saves before its work) -> N, whose input reads what is not there
  const server = await serverWith({ F1: model('F1', `<bpmn:startEvent id="S" /><bpmn:userTask id="T" />
    <bpmn:scriptTask id="Svc" scriptFormat="JavaScript"><bpmn:script>data.svc = 1;</bpmn:script></bpmn:scriptTask>
    <bpmn:userTask id="N"><bpmn:extensionElements><camunda:inputOutput><camunda:inputParameter name="v">$(data.order.total)</camunda:inputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:userTask>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Svc')}${flow('f3', 'Svc', 'N')}${flow('f4', 'N', 'E')}`) });
  const id = (await server.engine.start('F1', {})).id;
  await assert.rejects(server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, {}), /total/);
  let inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N')?.status, 'error', said(inst));
  assert.match(itemOf(inst, 'N').statusDetails.error, /total/, 'with why');
  assert.deepEqual(inst.items.filter(i => ['enter', 'start'].includes(i.status)).map(i => i.elementId), [], 'no step left part-way: ' + said(inst));
  await server.engine.updateData({ id }, { order: { total: 7 } });
  await server.engine.retry({ id, 'items.elementId': 'N', 'items.status': 'error' });
  inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N').status, 'wait', said(inst));
  assert.deepEqual(itemOf(inst, 'N').input, { v: 7 });
  await server.shutdown();
});

const failsAt = `<bpmn:userTask id="N"><bpmn:extensionElements><camunda:inputOutput><camunda:inputParameter name="v">$(data.order.total)</camunda:inputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:userTask>`;

test('F2 a new case whose first task fails as it starts is kept, the task error; fixed, a retry goes on @spec:step-start-failure @never:step-start-failure', async () => {
  const server = await serverWith({ F2: model('F2', `<bpmn:startEvent id="S" />${failsAt}<bpmn:endEvent id="E" />${flow('f1', 'S', 'N')}${flow('f2', 'N', 'E')}`) });
  await assert.rejects(server.engine.start('F2', {}), /total/);
  const [found] = await server.dataStore.findInstances({ name: 'F2' }, 'full');
  assert.ok(found, 'the case is there');
  assert.equal(itemOf(found, 'N')?.status, 'error', said(found));
  assert.equal(itemOf(found, 'S').status, 'end', said(found));
  await server.engine.updateData({ id: found.id }, { order: { total: 3 } });
  await server.engine.retry({ id: found.id, 'items.elementId': 'N', 'items.status': 'error' });
  const inst = await stored(server, found.id);
  assert.equal(itemOf(inst, 'N').status, 'wait', said(inst));
  assert.deepEqual(itemOf(inst, 'N').input, { v: 3 });
  await server.shutdown();
});

test('F3 a step inside a sub-process that fails as it starts is the one failed, not the sub-process @spec:step-start-failure', async () => {
  const server = await serverWith({ F3: model('F3', `<bpmn:startEvent id="S" /><bpmn:userTask id="T" />
    <bpmn:subProcess id="P"><bpmn:startEvent id="PS" />${failsAt}<bpmn:endEvent id="PE" />${flow('p1', 'PS', 'N')}${flow('p2', 'N', 'PE')}</bpmn:subProcess>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'P')}${flow('f3', 'P', 'E')}`) });
  const id = (await server.engine.start('F3', {})).id;
  await assert.rejects(server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, {}), /total/);
  let inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N')?.status, 'error', said(inst));
  assert.notEqual(itemOf(inst, 'P')?.status, 'error', 'the sub-process is not the step that failed: ' + said(inst));
  await server.engine.updateData({ id }, { order: { total: 4 } });
  await server.engine.retry({ id, 'items.elementId': 'N', 'items.status': 'error' });
  inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N').status, 'wait', said(inst));
  await server.engine.invoke({ id, 'items.elementId': 'N', 'items.status': 'wait' }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', said(inst));
  await server.shutdown();
});

test('F4 a start listener that throws fails its step; a retry runs the listener again @spec:step-start-failure', async () => {
  const listener = `<camunda:executionListener event="start"><camunda:script scriptFormat="JavaScript">data.tries = (data.tries || 0) + 1; if (!data.ready) throw new Error('not ready');</camunda:script></camunda:executionListener>`;
  const server = await serverWith({ F4: model('F4', `<bpmn:startEvent id="S" /><bpmn:userTask id="T" />
    <bpmn:userTask id="N"><bpmn:extensionElements>${listener}</bpmn:extensionElements></bpmn:userTask>
    <bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'N')}${flow('f3', 'N', 'E')}`) });
  const id = (await server.engine.start('F4', {})).id;
  await assert.rejects(server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, {}), /not ready/);
  let inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N')?.status, 'error', said(inst));
  assert.equal(inst.data.tries, undefined, 'what it changed before it failed is not kept (failed-step-data)');
  await server.engine.updateData({ id }, { ready: true });
  await server.engine.retry({ id, 'items.elementId': 'N', 'items.status': 'error' });
  inst = await stored(server, id);
  assert.equal(itemOf(inst, 'N').status, 'wait', said(inst));
  assert.equal(inst.data.tries, 1, 'the listener ran again, once');
  await server.shutdown();
});
