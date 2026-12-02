// @features: integration-page
// The integration as steps (routes/integrationSteps.ts), on the contract card: each step has a test and keeps its evidence.
// The application here is a fake one that behaves as the HR application does (an open document, a key on its operations).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';
import { contractCard, stepsOf, testCase, testWhere, testDocument, testKeyOut, receivedFromApp, handoffOpened, forgetEvidence } from 'bpmn-web';

const KEY = 'right-key';
const DOC = { openapi: '3.0.1', info: { title: 'HR', version: '1' },
  components: { securitySchemes: { hrKey: { type: 'apiKey', in: 'header', name: 'x-hr-key' } } },
  paths: { '/api/owf/employees': { get: { operationId: 'listEmployees', responses: { 200: { description: 'OK' } } } }, '/api/health': { get: { responses: { 200: { description: 'OK' } } } } } };
let hr, hrAt, mode = 'keyed';
test.before(async () => {
  hr = http.createServer((req, res) => {
    const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.url === '/hr/api/openapi.json') { res.writeHead(302, { Location: '/swagger/v1/swagger.json' }); return res.end(); }
    if (req.url === '/swagger/v1/swagger.json') return mode === 'doc-needs-key' ? send(401, {}) : send(200, DOC);
    if (req.url === '/api/owf/employees') {
      if (mode === 'open') return send(200, []);
      if (mode === 'no-key-set') return send(503, {});
      return req.headers['x-hr-key'] === KEY ? send(200, []) : send(401, {});
    }
    send(404, {});
  });
  await new Promise(r => hr.listen(0, '127.0.0.1', r));
  hrAt = `http://127.0.0.1:${hr.address().port}`;
});
let web, admin;
test.after(async () => { hr.close(); await web?.stop(); exitIfAlone(); });
test.beforeEach(() => forgetEvidence());

test('step 1: the application answers at its address, or the evidence says it does not', async () => {
  const up = await testWhere('hr', hrAt + '/hr/api/openapi.json');
  assert.equal(up.ok, true);
  assert.match(up.lines[0], /answered \d+/);
  const down = await testWhere('hr', 'http://127.0.0.1:1/x');
  assert.equal(down.ok, false);
  assert.match(down.lines.join(' '), /no answer/);
  assert.equal((await testWhere('hr', 'nonsense')).ok, false);
});

test('step 2: its document is read (through the redirect): operations, how it is secured, a health address; a key needed, or not a document, is said', async () => {
  const ok = await testDocument('hr', hrAt + '/hr/api/openapi.json');
  assert.equal(ok.ok, true, ok.lines.join('\n'));
  assert.match(ok.lines.join('\n'), /redirected to \/swagger\/v1\/swagger\.json/);
  assert.match(ok.lines.join('\n'), /2 operations in 2 paths/);
  assert.match(ok.lines.join('\n'), /hrKey: apiKey in header x-hr-key/);
  assert.match(ok.lines.join('\n'), /A health address: \/api\/health/);
  mode = 'doc-needs-key';
  const keyed = await testDocument('hr', hrAt + '/hr/api/openapi.json');
  assert.equal(keyed.ok, false);
  assert.match(keyed.lines.join(' '), /needs a key/);
  mode = 'keyed';
  const notDoc = await testDocument('hr', hrAt + '/nothing');
  assert.equal(notDoc.ok, false);
  assert.match(notDoc.lines.join(' '), /not its OpenAPI document/);
});

// a fake server: a connector at the application, its one operation, a test that sends the key (or not)
const fakeServer = (sends) => ({
  connectors: {
    get: async () => ({ id: 'hr', baseUrl: hrAt }),
    operations: async () => [{ operationId: 'listEmployees', method: 'GET', path: '/api/owf/employees', parameters: [] }],
  },
  engine: { testConnector: async () => {
    const r = await fetch(hrAt + '/api/owf/employees', { headers: sends ? { 'x-hr-key': sends } : {} });
    return { ok: r.ok, message: `HTTP ${r.status}` };
  } },
});
test('step 3: a call without the key is refused and one with it accepted; an open application, a wrong key and an unset key are each said', async () => {
  const good = await testKeyOut('hr', fakeServer(KEY));
  assert.equal(good.ok, true, good.lines.join('\n'));
  assert.match(good.lines.join('\n'), /no key: 401 \(refused: right\)/);
  assert.match(good.lines.join('\n'), /with the key: accepted/);
  const wrong = await testKeyOut('hr', fakeServer('wrong'));
  assert.equal(wrong.ok, false);
  assert.match(wrong.lines.join('\n'), /with the key: refused \(HTTP 401\)/);
  mode = 'open';
  const open = await testKeyOut('hr', fakeServer(KEY));
  assert.equal(open.ok, false);
  assert.match(open.lines.join('\n'), /anyone can call it/);
  mode = 'no-key-set';
  const unset = await testKeyOut('hr', fakeServer(KEY));
  assert.equal(unset.ok, false);
  assert.match(unset.lines.join('\n'), /no key of its own set yet/);
  mode = 'keyed';
  const none = await testKeyOut('hr', { connectors: { get: async () => undefined } });
  assert.match(none.lines[0], /No connector 'hr' yet/);
});

test('the steps: to do, then proved or failed by the evidence; the application calling OWF is waited for, then shown, then its page opened', () => {
  const contract = { name: 'hr', apis: [{ id: 'hr', openapi: '/hr/api/openapi.json' }] };
  const card = (env = { HR_URL: hrAt, API_KEY: 'k' }, connectors = []) => contractCard(contract, [], connectors, { env });
  const status = (c, id) => c.steps.find(s => s.id === id).status;
  let c = card({});
  assert.deepEqual(c.steps.map(s => s.id), ['where', 'api', 'key-out', 'key-in', 'screens', 'services', 'case']);
  assert.equal(status(c, 'where'), 'todo');
  assert.match(c.steps[0].next, /Set HR_URL/);
  assert.equal(status(card(), 'key-in'), 'waiting', 'the key is set: waiting for the application');
  assert.equal(status(card({ HR_URL: hrAt }), 'key-in'), 'todo', 'no key of OWF itself');
  assert.equal(status(card(undefined, [{ id: 'hr', enabled: true }]), 'key-out'), 'todo');
  assert.equal(status(card(), 'services'), 'later', 'no models chosen: later');

  receivedFromApp('handoff', { userName: 'hr@example.test', groups: ['HR Administrator'], page: { type: 'task', id: 't1' }, issuedBy: 'hr-service' });
  c = card();
  assert.equal(status(c, 'key-in'), 'done');
  assert.match(c.steps.find(s => s.id === 'key-in').facts.join(' '), /handoff for hr@example\.test as HR Administrator, page task t1/);
  assert.equal(status(c, 'screens'), 'waiting');
  handoffOpened('hr@example.test');
  assert.equal(status(card(), 'screens'), 'done');
  assert.equal(stepsOf(contractCard(null, [], [], { env: {} })).length, 7, 'without a contract too');
});

// ---- on the card: the Test button runs the step and the card shows its evidence
test('the card lists the steps; Test on a step runs it and the card keeps its evidence', async () => {
  web ??= await startWebApp({ isolated: true });
  admin ??= await web.login('admin');
  try {
    process.env.HR_URL = hrAt;
    fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'hr', apis: [{ id: 'hr', openapi: '/hr/api/openapi.json' }] }));
    const first = (await admin.get('/dashboard/settings/contract')).text;
    for (const t of ['The integration, step by step', 'Where the application is', 'Its API', 'The key, OWF to the application', 'The key, the application to OWF', 'Its screens, in the application', 'The services the models need'])
      assert.ok(first.includes(t), t);
    assert.match(first, /name="step" value="where"/);
    const ran = await admin.post('/dashboard/settings/contract/step', { api: 'hr', step: 'api' });
    assert.equal(ran.status, 302, why(ran));
    assert.match(decodeURIComponent(ran.location), /api: proved/);
    const after = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(after, /2 operations in 2 paths/);
    assert.match(after, /data-step="api" data-status="done"/);
    assert.match(decodeURIComponent((await admin.post('/dashboard/settings/contract/step', { api: 'nope', step: 'api' })).location), /not in the contract/);
    assert.match(decodeURIComponent((await admin.post('/dashboard/settings/contract/step', { api: 'hr', step: 'zzz' })).location), /no test to run/);
  } finally { delete process.env.HR_URL; }
});

test('step 4: the application calling OWF (a handoff, with the service key) is shown on the card with what it named', async () => {
  web ??= await startWebApp({ isolated: true });
  admin ??= await web.login('admin');
  try {
    fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'hr', apis: [{ id: 'hr', openapi: '/hr/api/openapi.json' }] }));
    assert.match((await admin.get('/dashboard/settings/contract')).text, /data-step="key-in" data-status="waiting"/, 'waiting for the application');
    const asked = await new WebClient(web.base).request('POST', '/api/v3/handoffs', { json: { userName: 'hr@example.test', groups: ['HR Administrator'], page: { type: 'start', process: 'Leave' } }, headers: { 'x-api-key': API_KEY } });
    assert.equal(asked.status, 201, why(asked));
    const card = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(card, /data-step="key-in" data-status="done"/);
    assert.match(card, /handoff for hr@example\.test as HR Administrator, page start Leave/);
    assert.match(card, /data-step="screens" data-status="waiting"/, 'received, not yet opened');
  } finally { /* the web app is stopped after all */ }
});

const LEAVE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="d" targetNamespace="urn:test">
  <bpmn:process id="StepsLeave" isExecutable="true">
    <bpmn:startEvent id="Begin"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Request" name="Ask for leave" camunda:assignee="\${data.requester}"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="Done"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Begin" targetRef="Request" /><bpmn:sequenceFlow id="f2" sourceRef="Request" targetRef="Done" />
  </bpmn:process>
</bpmn:definitions>`;
test('step 7: a person starts a model, reads its status and finds it in their cases, a stranger is tried; what is wrong is said', async () => {
  web ??= await startWebApp({ isolated: true });
  await web.bpmnServer.models.save('steps-leave', LEAVE);
  const run = (extra = {}) => testCase('case', { origin: web.base, key: API_KEY, model: 'steps-leave', userName: 'ann', groups: ['staff'], data: { requester: 'ann' }, ...extra });
  const ok = await run();
  const text = ok.lines.join(' | ');
  assert.equal(ok.ok, true, text);
  assert.match(text, /token for ann as staff: issued/);
  assert.match(text, /ann may start steps-leave/);
  assert.match(text, /started: case /);
  assert.match(text, /ann reads it: 200, status /);
  assert.match(text, /in ann's cases: yes/);
  assert.match(text, /1 waiting task for ann/);
  assert.match(text, /a stranger \(nobody-[a-z0-9]+, no groups\): reads it 200, SEES it/);
  assert.match(text, /Note: a person with no groups reads the case/, 'open to read by default: said, not failed');
  assert.match(text, /the test case [0-9a-f-]+ was left \(only an administrator deletes a case\)/);
  const missing = await run({ model: 'no-such-model' });
  assert.equal(missing.ok, false);
  assert.match(missing.lines.join(' '), /is not offered no-such-model/);
  assert.match((await run({ key: '' })).lines.join(' '), /no service key/);
  assert.match((await run({ userName: ' ' })).lines.join(' '), /Name the person/);
  assert.match((await run({ key: 'wrong' })).lines.join(' '), /A token for ann: 401/);
  // from the card
  fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'hr', apis: [{ id: 'hr', openapi: '/hr/api/openapi.json' }] }));
  const card = (await admin.get('/dashboard/settings/contract')).text;
  assert.match(card, /A case, end to end/);
  assert.match(card, /<option value="steps-leave">steps-leave<\/option>/, 'a model to choose');
  const ran = await admin.post('/dashboard/settings/contract/step', { step: 'case', model: 'steps-leave', userName: 'ann', groups: 'staff', data: '{"requester":"ann"}' });
  assert.equal(ran.status, 302, why(ran));
  assert.match(decodeURIComponent(ran.location), /case: proved/);
  assert.match((await admin.get('/dashboard/settings/contract')).text, /in ann&#39;s cases: yes|in ann's cases: yes/);
});
