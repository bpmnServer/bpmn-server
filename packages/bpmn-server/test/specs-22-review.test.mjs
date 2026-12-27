// @features: engine-api, timers
// Specs (docs/specs.yaml), the product owner's decisions after the documentation review of 2026-12-21: who completes
// a task given to someone (BPMNAPI.invoke, SecureUser.canInvoke), and timers sped up only when asked.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryDocumentStore, BPMNAPI, SecureUser, Configuration } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;
const model = (id, body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D_${id}" targetNamespace="t">
<bpmn:process id="${id}" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
async function serverWith(models, extra = {}) {
  const dir = definitionsFolder();
  for (const [name, xml] of Object.entries(models)) fs.writeFileSync(path.join(dir, `${name}.bpmn`), xml);
  return (await makeServer({ dir, store: new MemoryDocumentStore(), extra })).server;
}
const person = (userName, ...userGroups) => new SecureUser({ userName, userGroups }, { enforceSecurity: true });
const TASK = model('T1', `<bpmn:startEvent id="S" /><bpmn:userTask id="T" /><bpmn:endEvent id="E" />${flow('f1', 'S', 'T')}${flow('f2', 'T', 'E')}`);
const statusOf = async (server, id) => (await server.dataStore.findInstance({ id }, 'full')).items.find(i => i.elementId === 'T').status;

test('C1 a task given to someone is completed by them or an administrator; a candidate who sees it is refused (NOT_ASSIGNEE) @spec:task-complete-assignee @never:task-complete-assignee', async () => {
  const server = await serverWith({ T1: TASK });
  const api = new BPMNAPI(server);
  const begin = async () => {
    const id = (await server.engine.start('T1', {})).id;
    // given to lee, offered to staff: sam sees it (a candidate), and it is not his
    await server.engine.assign({ id, 'items.elementId': 'T' }, {}, { assignee: 'lee', candidateGroups: ['staff'] });
    return id;
  };
  let id = await begin();
  await assert.rejects(api.engine.invoke({ id, 'items.elementId': 'T' }, {}, person('sam', 'staff')), err => err.code === 'NOT_ASSIGNEE' && /lee/.test(err.message));
  assert.equal(await statusOf(server, id), 'wait', 'refused: nothing changed');
  await api.engine.invoke({ id, 'items.elementId': 'T' }, {}, person('lee', 'staff'));
  assert.equal(await statusOf(server, id), 'end', 'its assignee completes it');
  id = await begin();
  await api.engine.invoke({ id, 'items.elementId': 'T' }, {}, person('ada', 'ADMIN'));
  assert.equal(await statusOf(server, id), 'end', 'an administrator completes it');
  await server.shutdown();
});

test('C2 a task given to no one is completed by anyone who sees it @spec:task-complete-assignee', async () => {
  const server = await serverWith({ T1: TASK });
  const api = new BPMNAPI(server);
  const id = (await server.engine.start('T1', {})).id;
  await server.engine.assign({ id, 'items.elementId': 'T' }, {}, { candidateGroups: ['staff'] });
  await api.engine.invoke({ id, 'items.elementId': 'T' }, {}, person('sam', 'staff'));
  assert.equal(await statusOf(server, id), 'end');
  await server.shutdown();
});

test('T1 a configuration that does not ask for it runs timers as the model says: none is sped up @spec:timers-explicit @never:timers-explicit', () => {
  assert.equal(new Configuration({}).timers.forceTimersDelay, undefined, 'no timers given');
  assert.equal(new Configuration({ timers: { precision: 500 } }).timers.forceTimersDelay, undefined, 'timers given, no forceTimersDelay');
  assert.equal(new Configuration({ timers: { forceTimersDelay: 200, precision: 50 } }).timers.forceTimersDelay, 200, 'asked for: sped up');
});
