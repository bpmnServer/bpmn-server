// @features: add-ons, service-task
// Specs (docs/specs.yaml), verified: probing round 16, the context's deprecated forwarding to the execution
// (engine/Context.ts makeContext; docs/design/context-object.md "What an install sees"): a 3.6 service used its context
// as the execution (`context.tokens`, `context.save()`); 3.7.5 keeps that working until 4.0, and logs it once.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { makeContext } from '../dist/index.js';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="t">`;
const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = name => `${head}<bpmn:process id="${name}" isExecutable="true"><bpmn:startEvent id="S" />
  <bpmn:serviceTask id="Call" camunda:delegateExpression="legacy" /><bpmn:userTask id="After" />
  ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}</bpmn:process></bpmn:definitions>`;

async function run(name, legacy, data = {}, user) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), model(name));
  const made = await makeServer({ dir, services: { legacy } });
  const execution = await made.server.engine.start(name, data, null, user);
  return { ...made, id: execution.id };
}
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');

/** A stand-in execution: what the forwarding reads, writes and calls. */
function fakeExecution() {
  const logged = [];
  return {
    logged,
    execution: {
      tokens: new Map([[0, 't0']]), item: { elementId: 'Now' }, userName: 'ann', worker: null,
      logger: { log: m => logged.push(m) },
      save() { return this; },
      get id() { return 'exec-1'; },
    },
  };
}

test('F1 a name the context has not is read from the execution, its methods bound to it @spec:context-execution-forwarded @never:context-execution-forwarded', () => {
  const { execution } = fakeExecution();
  const context = makeContext({ source: { kind: 'item' }, item: { elementId: 'Mine' } }, execution);
  assert.equal(context.tokens, execution.tokens);
  assert.equal(context.id, 'exec-1', 'a getter too');
  const { save } = context;
  assert.equal(save(), execution, 'a method taken off the context still acts on the execution');
  assert.equal(context.item.elementId, 'Mine', 'its own fields first');
  assert.equal(context.missing, undefined, 'neither has it');
  assert.ok('tokens' in context && 'item' in context && !('missing' in context));
  assert.ok(!Object.keys(context).includes('tokens'), 'what is forwarded is not the context\'s own');
});

test('F2 a write of a name only the execution has goes to the execution; any other write stays the context\'s @spec:context-forward-write @never:context-forward-write', () => {
  const { execution } = fakeExecution();
  const context = makeContext({ source: { kind: 'item' }, item: { elementId: 'Mine' } }, execution);
  context.userName = 'bob';
  assert.equal(execution.userName, 'bob', 'the execution\'s field');
  assert.ok(!Object.keys(context).includes('userName'));
  context.item = { elementId: 'Other' };
  assert.equal(execution.item.elementId, 'Now', 'the context\'s own item: the execution\'s is not moved');
  context.note = 1;
  assert.equal(execution.note, undefined, 'a new name is the context\'s');
  assert.equal(context.note, 1);
});

test('F3 each forwarded name is logged once in the server\'s process, as deprecated, naming what to use instead @spec:context-forward-logged @never:context-forward-logged', () => {
  const { execution, logged } = fakeExecution();
  const a = makeContext({ source: { kind: 'item' }, item: { elementId: 'Mine' } }, execution);
  void a.worker; void a.worker;
  const b = makeContext({ source: { kind: 'item' } }, execution);
  void b.worker;
  const said = logged.filter(m => /context\.worker/.test(m));
  assert.equal(said.length, 1, 'once: ' + JSON.stringify(logged));
  assert.match(said[0], /deprecated: .*context\.instance, context\.item/);
  void a.item;
  assert.ok(!logged.some(m => /^deprecated: context\.item /.test(m)), 'its own fields are not');
});

test('F4 a context with no execution forwards nothing @spec:context-execution-forwarded', () => {
  const context = makeContext({ source: { kind: 'query' }, user: { userName: 'ann' } });
  assert.equal(context.tokens, undefined);
  assert.equal(context.execution, undefined);
  context.tokens = 1;
  assert.equal(context.tokens, 1, 'a plain object');
});

test('F5 a 3.6 service that acts on the case through its context (appendData, userName): what it does is the case\'s @spec:context-forward-write', async () => {
  let seen;
  const { server, id } = await run('F5', async (input, context) => {
    seen = { user: context.userName, tokens: context.tokens instanceof Map };
    context.appendData({ legacy: 'yes' }, context.item);
    return {};
  }, { n: 1 }, 'ann');
  const inst = await stored(server, id);
  assert.deepEqual(seen, { user: 'ann', tokens: true });
  assert.equal(inst.data.legacy, 'yes', 'saved with the step');
  assert.ok(inst.items.some(i => i.elementId === 'After' && i.status === 'wait'));
  await server.shutdown();
});
