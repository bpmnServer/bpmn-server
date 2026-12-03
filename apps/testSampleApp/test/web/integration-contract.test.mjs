// @features: integration-page
// The application's contract as a card of the Settings page (routes/integration.ts: contractCard): who the application is,
// each API it declares with the connector made from it and how that stands, its pages, roles and functions, what is wrong
// with the file, and how it and this server reach each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';
import { contractCard } from 'bpmn-web';

const CONTRACT = {
  name: 'hr', description: 'The HR application, beside this server',
  apis: [{ id: 'hr', openapi: 'http://hr.example/api/hr/openapi.json' }, { id: 'payroll', openapi: 'http://hr.example/api/payroll/openapi.json' }],
  pages: [{ id: 'assignment', url: 'http://hr.example/forms/assignment', title: 'Assignment' }],
  roles: [{ name: 'Employee' }, { name: 'Manager' }],
  expressions: [{ kind: 'function', name: 'managerOf' }, { kind: 'function', name: 'recordLeave' }],
};
const connector = extra => ({ id: 'hr', enabled: true, auth: { type: 'apiKey', last4: 'cret' }, ...extra });
const ENV = { API_KEY: 'k', SITE_URL: 'https://owf.example.com' };

test('what the card says of each API: no connector, no key, not tested, connected, failed, off', () => {
  const state = c => contractCard(CONTRACT, [], c ? [c] : [], { env: ENV }).apis[0].state;
  assert.equal(state(null), 'no connector made');
  assert.equal(state(connector({ auth: { type: 'apiKey' } })), 'no key');
  assert.equal(state(connector()), 'not tested');
  assert.equal(state(connector({ test: { ok: true, at: 'now', operation: 'listEmployees' } })), 'connected');
  assert.equal(state(connector({ test: { ok: false, at: 'now', operation: 'listEmployees', message: 'HTTP 401' } })), 'last test failed');
  assert.equal(state(connector({ enabled: false })), 'off');
  assert.equal(contractCard(CONTRACT, [], [], { env: ENV }).apis[1].state, 'no connector made', 'each API is its own');
});

test('the rest of the card: pages, roles, functions, the problems of the file, and how it connects', () => {
  const card = contractCard(CONTRACT, ['expressions[0]: kind is function'], [], { hostUsers: true, origin: 'http://owf', env: ENV });
  assert.equal(card.found, true);
  assert.equal(card.name, 'hr');
  assert.deepEqual(card.pages, [{ id: 'assignment', url: 'http://hr.example/forms/assignment', title: 'Assignment' }]);
  assert.deepEqual(card.roles, ['Employee', 'Manager']);
  assert.equal(card.functions, 2);
  assert.deepEqual(card.problems, ['expressions[0]: kind is function']);
  assert.deepEqual(card.connection, { api: 'http://owf/api/v3', serviceKey: true, siteAddress: 'https://owf.example.com', signIn: 'the application signs its people in (its user manager)' });
  const bare = contractCard(CONTRACT, [], [], { env: {} });
  assert.equal(bare.connection.serviceKey, false);
  assert.match(bare.connection.siteAddress, /not set/);
  assert.match(bare.connection.signIn, /own users/);
  assert.deepEqual(contractCard(null, [], [], { env: ENV }).apis, [], 'no contract: nothing declared');
  assert.equal(contractCard(null, [], [], { env: ENV }).found, false);
});

let web, admin, designer, staff;
test.before(async () => {
  web = await startWebApp({ isolated: true });
  [admin, designer, staff] = await Promise.all([web.login('admin'), web.login('designer'), web.login('staff')]);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the Settings page has the card, first; its area shows the contract: APIs, pages, roles; an end user does not open it', async () => {
  fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify(CONTRACT));
  const overview = await admin.get('/dashboard/settings');
  assert.equal(overview.status, 200, why(overview));
  assert.ok(overview.text.includes('<a class="integration-card" href="/dashboard/settings/contract" id="contract">'), 'its card');
  assert.ok(overview.text.indexOf('id="contract"') < overview.text.indexOf('id="roles"'), 'before the other areas');
  assert.match(overview.text, /hr · 2 APIs \(0 connected\) · 1 page · 2 roles/);
  assert.match(overview.text, /An API in the contract has no connector yet/);
  const area = await admin.get('/dashboard/settings/contract');
  assert.equal(area.status, 200, why(area));
  for (const text of ['The HR application, beside this server', 'http://hr.example/api/hr/openapi.json', 'payroll', 'no connector made', 'Assignment', 'http://hr.example/forms/assignment', 'Employee', 'Manager', '/api/v3'])
    assert.ok(area.text.includes(text), text);
  assert.equal((await designer.get('/dashboard/settings/contract')).status, 200, 'a designer too');
  assert.equal((await staff.get('/dashboard/settings/contract')).status, 403);
});

test('a file with problems is said so, and so is no contract', async () => {
  fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'bad', expressions: [{ kind: 'thing', name: 'x' }] }));
  assert.match((await admin.get('/dashboard/settings')).text, /1 problem in app-contract\.json/);
  assert.match((await admin.get('/dashboard/settings/contract')).text, /kind is function/);
  fs.rmSync(path.join(web.definitionsPath, 'app-contract.json'));
  assert.match((await admin.get('/dashboard/settings')).text, /No contract yet/);
  assert.match((await admin.get('/dashboard/settings/contract')).text, /The application publishes no contract/);
});

// ---- the Test button: the connector's test, from the card, and back to it

const HR_DOC = JSON.stringify({ openapi: '3.0.3', info: { title: 'HR', version: '1' }, paths: { '/ping': { get: { operationId: 'ping', summary: 'Is it up', responses: { 200: { description: 'OK' } } } } } });
test("Test on the card: the connector's test is run, and the card says connected, or that the last test failed", async () => {
  process.env.SECRETS_KEY ??= 'a test encryption key';
  let up = true;
  const api = http.createServer((req, res) => { res.writeHead(up ? 200 : 503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: up })); });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  try {
    fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'hr', apis: [{ id: 'hr', openapi: 'http://hr.example/openapi.json' }] }));
    await web.bpmnServer.connectors.add({ id: 'hr', document: HR_DOC, baseUrl: `http://127.0.0.1:${api.address().port}` });
    const before = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(before, /not tested/);
    assert.match(before, /action="\/dashboard\/admin\/connectors\/hr\/test"/, 'a Test button, for an administrator');
    assert.match(before, /name="returnTo" value="\/dashboard\/settings\/contract"/);

    const ran = await admin.post('/dashboard/admin/connectors/hr/test', { returnTo: '/dashboard/settings/contract' });
    assert.equal(ran.status, 302, why(ran));
    assert.match(ran.location, /^\/dashboard\/settings\/contract\?message=/, 'back to the card');
    assert.match(decodeURIComponent(ran.location), /Test of hr\/ping: OK/);
    assert.match((await admin.get('/dashboard/settings/contract')).text, /connected/);
    assert.match((await admin.get('/dashboard/settings')).text, /1 API \(1 connected\)/, 'the overview counts it');

    up = false;
    const failed = await admin.post('/dashboard/admin/connectors/hr/test', { returnTo: '/dashboard/settings/contract' });
    assert.match(decodeURIComponent(failed.location), /Test of hr\/ping: failed/);
    const card = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(card, /last test failed/);
    assert.match((await admin.get('/dashboard/settings')).text, /needs its key or fails its test/);

    // the return address is a page of the Settings, nothing else; the connector page is where it goes otherwise
    for (const returnTo of ['http://evil.example/', '//evil.example/x', '/dashboard/admin', '/dashboard/settings/../admin'])
      assert.match((await admin.post('/dashboard/admin/connectors/hr/test', { returnTo })).location, /^\/dashboard\/admin\/connectors\/hr\?message=/, returnTo);
    assert.match((await admin.post('/dashboard/admin/connectors/hr/test', {})).location, /^\/dashboard\/admin\/connectors\/hr\?message=/, 'no returnTo: as before');
    // the button is the administrator's, as the connector pages are
    assert.doesNotMatch((await designer.get('/dashboard/settings/contract')).text, /connectors\/hr\/test/);
    assert.equal((await designer.post('/dashboard/admin/connectors/hr/test', { returnTo: '/dashboard/settings/contract' })).status, 403);
  }
  finally {
    api.close();
    fs.rmSync(path.join(web.definitionsPath, 'app-contract.json'), { force: true });
  }
});

// ---- Make connector: an API the contract declares, made a connector from its document, from the card

test("Make connector on the card: the contract's API is read from its address and made a connector, then it is tested", async () => {
  process.env.SECRETS_KEY ??= 'a test encryption key';
  const doc = { openapi: '3.0.3', info: { title: 'Payroll', version: '1' }, paths: { '/ping': { get: { operationId: 'ping', responses: { 200: { description: 'OK' } } } } } };
  const api = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/api/payroll/openapi.json' ? doc : { ok: true }));
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const root = `http://127.0.0.1:${api.address().port}/api/payroll`;
  try {
    fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'pay', apis: [{ id: 'payroll', openapi: `${root}/openapi.json` }, { id: 'elsewhere', openapi: 'https://nowhere.invalid/spec.yaml' }] }));
    const before = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(before, /no connector made/);
    assert.match(before, /name="source" value="http:\/\/127\.0\.0\.1:\d+\/api\/payroll\/openapi\.json"/, 'its document');
    assert.match(before, new RegExp(`name="baseUrl" value="${root.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')}"`), 'its address, from where the document is');
    assert.equal((await designer.get('/dashboard/settings/contract')).text.includes('Make connector'), false, 'an administrator\'s button');

    const made = await admin.post('/dashboard/admin/connectors', { id: 'payroll', source: `${root}/openapi.json`, baseUrl: root, returnTo: '/dashboard/settings/contract' });
    assert.equal(made.status, 302, why(made));
    assert.match(made.location, /^\/dashboard\/settings\/contract\?message=/, 'back to the card');
    assert.match(decodeURIComponent(made.location), /Connector 'payroll' added: 1 operations/);
    const connector = await web.bpmnServer.connectors.get('payroll');
    assert.equal(connector.baseUrl, root);
    assert.match((await admin.get('/dashboard/settings/contract')).text, /not tested/);

    const ran = await admin.post('/dashboard/admin/connectors/payroll/test', { returnTo: '/dashboard/settings/contract' });
    assert.match(decodeURIComponent(ran.location), /Test of payroll\/ping: OK/);
    assert.match((await admin.get('/dashboard/settings/contract')).text, /connected/);

    // the card deletes it too, and comes back to the card
    assert.match((await admin.get('/dashboard/settings/contract')).text, /connectors\/payroll\/delete/, 'a Delete button on the row');
    const gone = await admin.post('/dashboard/admin/connectors/payroll/delete', { returnTo: '/dashboard/settings/contract' });
    assert.match(decodeURIComponent(gone.location), /^\/dashboard\/settings\/contract\?message=Connector 'payroll' deleted/);
    assert.equal(await web.bpmnServer.connectors.get('payroll'), undefined);
    await admin.post('/dashboard/admin/connectors', { id: 'payroll', source: `${root}/openapi.json`, baseUrl: root, returnTo: '/dashboard/settings/contract' });

    // a failure comes back to the card too, with what went wrong; a return address that is not the Settings goes to the connector pages
    const failed = await admin.post('/dashboard/admin/connectors', { id: 'elsewhere', source: 'https://nowhere.invalid/spec.yaml', returnTo: '/dashboard/settings/contract' });
    assert.match(failed.location, /^\/dashboard\/settings\/contract\?message=/);
    const stray = await admin.post('/dashboard/admin/connectors', { id: 'payroll', source: `${root}/openapi.json`, returnTo: 'http://evil.example/' });
    assert.match(stray.location, /^\/dashboard\/admin\/connectors/, 'not sent anywhere else');
    assert.equal((await designer.post('/dashboard/admin/connectors', { id: 'x', source: `${root}/openapi.json`, returnTo: '/dashboard/settings/contract' })).status, 403);
  }
  finally {
    api.close();
    fs.rmSync(path.join(web.definitionsPath, 'app-contract.json'), { force: true });
  }
});

test('Make connector with a key: the document that needs one is read with it, and the key is then the connector key', async () => {
  process.env.SECRETS_KEY ??= 'a test encryption key';
  const doc = { openapi: '3.0.3', info: { title: 'Closed' }, paths: { '/api/ping': { get: { operationId: 'ping', responses: { 200: { description: 'OK' } } } } } };
  const api = http.createServer((req, res) => {
    if (req.headers['x-hr-key'] !== 'secret-1234') { res.writeHead(401); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/hr/api/openapi.json' ? doc : { ok: true }));
  });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const root = `http://127.0.0.1:${api.address().port}/hr`;
  try {
    fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'x', apis: [{ id: 'closed', openapi: `${root}/api/openapi.json` }] }));
    const card = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(card.includes('Its document needs a key') && card.includes('name="keyHeader"') && card.includes('type="password"'), 'the card offers it');

    const refused = await admin.post('/dashboard/admin/connectors', { id: 'closed', source: `${root}/api/openapi.json`, baseUrl: `${root}/api`, returnTo: '/dashboard/settings/contract' });
    assert.match(decodeURIComponent(refused.location), /HTTP 401: it needs a key/);
    const made = await admin.post('/dashboard/admin/connectors', { id: 'closed', source: `${root}/api/openapi.json`, baseUrl: `${root}/api`, key: 'secret-1234', keyHeader: 'x-hr-key', returnTo: '/dashboard/settings/contract' });
    assert.equal(made.status, 302, why(made));
    assert.match(decodeURIComponent(made.location), /Connector 'closed' added: 1 operations\. Its key is set \(header x-hr-key, ending 1234\)/);
    const connector = await web.bpmnServer.connectors.get('closed');
    assert.equal(connector.baseUrl, root, 'the paths begin with /api: the address is not doubled');
    assert.deepEqual({ type: connector.auth.type, in: connector.auth.in, name: connector.auth.name, last4: connector.auth.last4 }, { type: 'apiKey', in: 'header', name: 'x-hr-key', last4: '1234' });
    assert.ok(!JSON.stringify((await admin.get('/dashboard/settings/contract')).text).includes('secret-1234'), 'the key is on no page');
    const bad = await admin.post('/dashboard/admin/connectors', { id: 'other', source: `${root}/api/openapi.json`, key: 'k', keyHeader: 'bad header!', returnTo: '/dashboard/settings/contract' });
    assert.match(decodeURIComponent(bad.location), /header of the key is a name/);
  }
  finally {
    api.close();
    web.bpmnServer.connectors.removeFile('closed'); await web.bpmnServer.engine.connectorRemoved('closed').catch(() => { });
    fs.rmSync(path.join(web.definitionsPath, 'app-contract.json'), { force: true });
  }
});

test('the card lists the models, says which the application implements and who draws their forms, and writes the prompt for an AI agent', () => {
  const contract = { ...CONTRACT, models: [{ name: 'Leave Application' }, { name: 'Assign Employee', forms: 'owf' }, { name: 'Gone' }] };
  const card = contractCard(contract, [], [], { env: ENV, origin: 'http://owf', folder: 'C:/work/host', modelNames: ['Assign Employee', 'Hello', 'Leave Application'] });
  assert.deepEqual(card.models.map(({ name, selected, forms }) => ({ name, selected, forms })), [
    { name: 'Assign Employee', selected: true, forms: 'owf' },
    { name: 'Gone', selected: true, forms: 'application' },
    { name: 'Hello', selected: false, forms: 'application' },
    { name: 'Leave Application', selected: true, forms: 'application' },
  ], 'every model of the server, and one the contract names that the server lacks');
  assert.equal(card.prompt.split('\n').length, 3, 'three lines: the guide, the contract, the folders');
  for (const text of ['Read host/node_modules/bpmn-web/ai/integrating-an-application.md and follow Part 1 (the services).', 'The decisions are in host/app-contract.json.', 'The folders: host'])
    assert.ok(card.prompt.includes(text), text);
  for (const repeated of ['Employee, Manager', 'hr (http://hr.example', 'Models to implement', 'http://owf'])
    assert.equal(card.prompt.includes(repeated), false, `the contract has it, the prompt does not repeat it: ${repeated}`);
    assert.equal(card.prompt.includes('Hello'), false, 'a model not chosen is not in it');
  assert.match(card.prompt, /follow Part 1 [(]the services[)]/);
  assert.match(card.screensPrompt, /follow Part 2 [(]the screens[)]/);
  assert.equal(card.screensPrompt.split('\n').length, 3, 'three lines for the screens too');
  assert.equal(card.startFolder, 'C:/work', 'the agent is started in the folder that holds the OWF host and the application');
  assert.match(contractCard(CONTRACT, [], [], { env: ENV, origin: 'http://owf' }).prompt, /no models are chosen/);
});

test('ticking models on the card writes them to the contract with who draws their forms; the card then shows them and the prompt', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.writeFileSync(file, JSON.stringify(CONTRACT));
  try {
    const names = (await web.bpmnServer.definitions.getList({})).map(m => m.name);
    assert.ok(names.length >= 2, 'the test server has models');
    const [first, second] = names;
    const page = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(page.includes('<summary>Models</summary>'));
    // the AI agent's prompt is on the AI Agent page (Integrate), linked from the top of the card
    assert.ok(page.includes('href="/ai/key?for=integrate"'), 'the link to build it with an AI agent');
    assert.ok(!page.includes('<summary>AI agent prompt</summary>'), 'no prompt of its own any more');
    const ai = (await admin.get('/ai/key?for=integrate')).text;
    assert.ok(ai.includes('Start your AI agent there'), 'how to start the agent, and where');
    assert.ok(ai.includes('id="want-services"') && ai.includes('id="want-screens"'), 'tick what to generate: the app services, the UI pages');
    assert.ok(ai.includes('Part 1 (the services), then Part 2 (the screens)'), 'the prompt for both is there for the ticks to pick');
    assert.ok(page.includes(`name="model:${first}"`), 'a tick box for each model');

    const saved = await admin.post('/dashboard/settings/contract/models', { [`model:${first}`]: '1', [`forms:${first}`]: 'application', [`model:${second}`]: '1', [`forms:${second}`]: 'owf' });
    assert.equal(saved.status, 302, why(saved));
    assert.match(decodeURIComponent(saved.location), /^\/dashboard\/settings\/contract\?message=Saved to app-contract\.json/);
    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(written.models, [{ name: first, forms: 'application' }, { name: second, forms: 'owf' }]);
    assert.deepEqual(written.roles, CONTRACT.roles, 'the rest of the contract is kept');

    const after = (await admin.get('/dashboard/settings/contract')).text;
    assert.match((await admin.get('/ai/key?for=integrate')).text, /The decisions are in[^\n]*app-contract\.json/, 'the prompt points to the contract, which now has them');
    assert.ok(after.includes(`name="model:${first}" value="1" checked`), 'the card shows the model ticked');
    assert.equal((await designer.post('/dashboard/settings/contract/models', { [`model:${first}`]: '1' })).status, 403, 'an administrator\'s change');

    fs.writeFileSync(file, JSON.stringify({ ...CONTRACT, models: [{ name: 'A', forms: 'both' }, {}] }));
    const problems = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(problems, /models\[0\]: forms is application or owf/);
    assert.match(problems, /models\[1\]: name is required/);
  }
  finally { fs.rmSync(file, { force: true }); }
});

test('the application to integrate is asked on the card: its name and its document address make the contract API and the .env address, and the card then says what is next', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.writeFileSync(file, JSON.stringify({ name: 'x', roles: [{ name: 'Employee' }] }));
  const admin = await web.login('admin');
  const before = process.env.HRX_URL;
  try {
    const page = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(page.includes('Application to integrate') && page.includes('name="document"'), 'the card asks for it');
    assert.ok(page.includes('no application is connected yet'));

    const bad = await admin.post('/dashboard/settings/contract/application', { name: 'hrx', document: 'http://localhost:5000/' });
    assert.match(decodeURIComponent(bad.location), /Nothing saved\. Give the address of its OpenAPI document/);
    const badName = await admin.post('/dashboard/settings/contract/application', { name: '1 x', document: 'http://localhost:5000/api/openapi.json' });
    assert.match(decodeURIComponent(badName.location), /Nothing saved\. The name of the application/);

    const saved = await admin.post('/dashboard/settings/contract/application', { name: 'hrx', document: 'http://localhost:5000/api/openapi.json' });
    assert.equal(saved.status, 302, why(saved));
    assert.match(decodeURIComponent(saved.location), /Saved: the application hrx is at http:\/\/localhost:5000 \(HRX_URL in \.env\)/);
    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(written.apis, [{ id: 'hrx', openapi: '/api/openapi.json' }], 'a path, never the address');
    assert.deepEqual(written.roles, [{ name: 'Employee' }], 'the rest of the contract is kept');
    assert.equal(process.env.HRX_URL, 'http://localhost:5000', 'applies now');

    const after = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(after.includes('no connector made'), 'the card says what is next');
    assert.ok(after.includes('name="name" value="hrx"') && after.includes('name="document" value="http://localhost:5000/api/openapi.json"'), 'the form shows what is saved, not a placeholder that looks like a value');
    assert.ok(!after.includes('placeholder="http://'), 'no example address that can be mistaken for the saved one');
    assert.ok(after.includes('value="http://localhost:5000/api/openapi.json"'), 'Make connector reads that document');

    // an address typed without its scheme is http
    await admin.post('/dashboard/settings/contract/application', { name: 'hrx', document: 'localhost:3005/hr/api/openapi.json' });
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).apis, [{ id: 'hrx', openapi: '/hr/api/openapi.json' }]);
    assert.equal(process.env.HRX_URL, 'http://localhost:3005');
    // the same name again replaces its entry; another name is another API
    await admin.post('/dashboard/settings/contract/application', { name: 'hrx', document: 'http://localhost:5001/swagger/v1/swagger.json' });
    await admin.post('/dashboard/settings/contract/application', { name: 'pay', document: 'http://localhost:6000/openapi.json' });
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).apis, [
      { id: 'hrx', openapi: '/swagger/v1/swagger.json' }, { id: 'pay', openapi: '/openapi.json' }]);
    const designer = await web.login('designer');
    assert.equal((await designer.post('/dashboard/settings/contract/application', { name: 'a', document: 'http://x.example/openapi.json' })).status, 403, 'an administrator change');
  }
  finally {
    fs.rmSync(file, { force: true });
    if (before === undefined) { delete process.env.HRX_URL; delete process.env.PAY_URL; } else process.env.HRX_URL = before;
  }
});

const BPMN = `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"><bpmn:process id="p">
  <bpmn:laneSet><bpmn:lane id="l1" name="Employee"/><bpmn:lane id="l2" name="HR Clerk"/></bpmn:laneSet>
  <bpmn:userTask id="a" camunda:candidateGroups="Manager, \${boss}" camunda:formKey="app:assignment"/>
  <bpmn:userTask id="b" camunda:formKey="app:missing"/>
  <bpmn:serviceTask id="c"><bpmn:extensionElements><camunda:connector><camunda:connectorId>hr/getEmployee</camunda:connectorId></camunda:connector></bpmn:extensionElements></bpmn:serviceTask>
  <bpmn:serviceTask id="d"><bpmn:extensionElements><camunda:connector><camunda:connectorId>erp/post</camunda:connectorId></camunda:connector></bpmn:extensionElements></bpmn:serviceTask>
  <bpmn:serviceTask id="e" camunda:delegateExpression="\${greet}"/>
  <bpmn:scriptTask id="f"><bpmn:script>data.x = appServices.add(1, 2)</bpmn:script></bpmn:scriptTask>
</bpmn:process></bpmn:definitions>`;

test('what a model needs is read from its source, and the card says what the contract lacks for a model chosen', async () => {
  const { modelNeeds } = await import('bpmn-server');
  const needs = modelNeeds(BPMN);
  assert.deepEqual(needs.connectors, [{ id: 'erp', operations: ['erp/post'] }, { id: 'hr', operations: ['hr/getEmployee'] }]);
  assert.deepEqual(needs.groups, ['Employee', 'HR Clerk', 'Manager'], 'lanes and candidate groups; an expression is not a group');
  assert.deepEqual(needs.formKeys, ['app:assignment', 'app:missing']);
  assert.deepEqual(needs.services, ['add', 'greet']);

  const contract = { ...CONTRACT, models: [{ name: 'Leave' }] };
  const card = contractCard(contract, [], [], { env: ENV, origin: 'http://owf', modelNames: ['Leave', 'Other'], needs: { Leave: needs, Other: needs } });
  const leave = card.models.find(m => m.name === 'Leave'), other = card.models.find(m => m.name === 'Other');
  assert.deepEqual(leave.gaps, [
    "calls erp/post: the contract declares no API 'erp'",
    "gives work to 'HR Clerk', which is not an integrated role: tick it under Roles, or its people work in OWF's own pages",
    "names the form 'app:missing': the contract declares no page 'missing'",
  ], 'hr is declared, Employee and Manager are roles, assignment is a page');
  assert.deepEqual(other.gaps, [], 'a model not chosen is not checked');
  assert.deepEqual(card.roleChoices, [
    { name: 'Employee', integrated: true, usedBy: ['Leave'] },
    { name: 'HR Clerk', integrated: false, usedBy: ['Leave'] },
    { name: 'Manager', integrated: true, usedBy: ['Leave'] },
  ], 'the contract roles and the groups of the models chosen, ticked when they are roles');
});

test('the roles card only adds: the application roles stay, the rest of the contract is kept', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.writeFileSync(file, JSON.stringify({ ...CONTRACT, roles: [{ name: 'Employee' }, { name: 'Boss', permissions: ['administrator'] }, { name: 'Old' }] }));
  try {
    const page = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(page.includes('<summary>Roles</summary>') && !page.includes('name="role:Employee"'));
    const saved = await admin.post('/dashboard/settings/contract/roles', { 'role:Employee': '1', 'role:HR Clerk': '1' });
    assert.equal(saved.status, 302, why(saved));
    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(written.roles, [{ name: 'Employee' }, { name: 'Boss', permissions: ['administrator'] }, { name: 'Old' }, { name: 'HR Clerk' }], 'the application roles all stay; HR Clerk is added');
    assert.deepEqual(written.apis, CONTRACT.apis, 'the rest is kept');
    assert.equal((await designer.post('/dashboard/settings/contract/roles', { 'role:X': '1' })).status, 403);
  }
  finally { fs.rmSync(file, { force: true }); }
});

const FEATURE = `Feature: Leave
  Scenario: An approved request is recorded
    When user:user1 @login with role of "Employee"
  Scenario Outline: A long leave goes to HR
    When x
`;

test('the scenarios of a .feature file are read, and the card shows which the contract says to replay', async () => {
  const { featureScenarios } = await import('bpmn-server');
  assert.deepEqual(featureScenarios(FEATURE), ['An approved request is recorded', 'A long leave goes to HR']);
  assert.deepEqual(featureScenarios(''), []);
  const contract = { ...CONTRACT, models: [{ name: 'Leave' }], tests: [{ model: 'Leave', scenario: 'A long leave goes to HR' }, { model: 'Leave' }] };
  const card = contractCard(contract, [], [], { env: ENV, modelNames: ['Leave'], scenarios: { Leave: featureScenarios(FEATURE) } });
  assert.deepEqual(card.models[0].scenarios, [{ name: 'An approved request is recorded', selected: false }, { name: 'A long leave goes to HR', selected: true }]);
  assert.match(contractCard({ ...contract, tests: [{ model: 'x' }] }, ['tests[0]: model and scenario are required'], [], { env: ENV }).problems[0], /tests/);
});

test('ticking flows on the card writes them to the contract as tests; the rest of the contract is kept', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  const names = (await web.bpmnServer.definitions.getList({})).map(m => m.name);
  const model = names[0];
  const feature = path.join(web.definitionsPath, model + '.feature');
  const had = fs.existsSync(feature) ? fs.readFileSync(feature) : null;
  fs.writeFileSync(file, JSON.stringify({ ...CONTRACT, models: [{ name: model }] }));
  fs.writeFileSync(feature, FEATURE);
  try {
    const page = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(page.includes('<summary>Browser tests</summary>') && page.includes('An approved request is recorded') && page.includes('A long leave goes to HR'), 'the scenarios, listed');
    const one = JSON.stringify({ model, scenario: 'A long leave goes to HR' });
    const saved = await admin.request('POST', '/dashboard/settings/contract/tests', { json: { test: [one, one] } });
    assert.equal(saved.status, 302, why(saved));
    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(written.tests, [{ model, scenario: 'A long leave goes to HR' }], 'a pair twice is kept once');
    assert.deepEqual(written.models, [{ name: model }], 'the rest is kept');
    assert.match((await admin.get('/dashboard/settings/contract')).text.replace(/&quot;/g, '"'), new RegExp(JSON.stringify({ model, scenario: 'A long leave goes to HR' }).replace(/[.*+?^${}()|[" + b + "]" + b + b + "]/g, '" + b + b + "$&') + '[^>]*checked'), 'shown ticked');
    assert.equal((await designer.request('POST', '/dashboard/settings/contract/tests', { json: { test: [one] } })).status, 403);
  }
  finally {
    fs.rmSync(file, { force: true });
    if (had) fs.writeFileSync(feature, had); else fs.rmSync(feature, { force: true });
  }
});

test('an address is environment: a path in the contract is joined to the host .env gives (<ID>_URL)', () => {
  const contract = { apis: [{ id: 'hr', openapi: '/api/hr/openapi.json' }, { id: 'pay-roll', openapi: 'http://pay.example/api/openapi.json' }] };
  const set = contractCard(contract, [], [], { env: { HR_URL: 'http://localhost:3300/' } });
  assert.equal(set.apis[0].resolved, 'http://localhost:3300/api/hr/openapi.json', 'joined; the trailing slash does not double');
  assert.equal(set.apis[0].baseUrl, 'http://localhost:3300/api/hr');
  assert.equal(set.apis[0].envName, 'HR_URL');
  assert.equal(set.apis[0].state, 'no connector made');
  assert.equal(set.apis[1].resolved, 'http://pay.example/api/openapi.json', 'a full address is used as it is');
  assert.equal(set.apis[1].envName, undefined);
  const unset = contractCard(contract, [], [], { env: {} });
  assert.equal(unset.apis[0].resolved, '');
  assert.equal(unset.apis[0].state, 'set HR_URL in .env', 'it says what to set');
  assert.equal(contractCard({ apis: [{ id: 'pay-roll', openapi: '/x' }] }, [], [], { env: {} }).apis[0].state, 'set PAY_ROLL_URL in .env');
});

test('the Roles card of an integrated application (its contract declares an API) is App roles: no Remove, and a removal is refused', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.writeFileSync(file, JSON.stringify({ ...CONTRACT, roles: [{ name: 'Employee' }, { name: 'Boss' }] }));
  try {
    const page = (await admin.get('/dashboard/admin')).text;
    assert.ok(page.includes('App roles'), 'titled for the application');
    assert.ok(!page.includes('/dashboard/admin/roles/delete'), 'no Remove button');
    const refused = await admin.post('/dashboard/admin/roles/delete', { name: 'Boss' });
    assert.match(decodeURIComponent(refused.location), /stays: the roles of an integrated application/);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).roles.map(r => r.name), ['Employee', 'Boss'], 'nothing removed');
    assert.equal((await admin.post('/dashboard/admin/roles', { name: 'Clerk' })).status, 302);
    assert.ok(JSON.parse(fs.readFileSync(file, 'utf8')).roles.some(r => r.name === 'Clerk'), 'adding still works');
  }
  finally { fs.rmSync(file, { force: true }); }
});

test('a group the models use is renamed to the application\'s role (HR to HR Administrator): its lanes and candidate groups follow', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  const model = path.join(web.definitionsPath, 'RenameRole.bpmn');
  fs.writeFileSync(file, JSON.stringify({ ...CONTRACT, roles: [{ name: 'Employee' }, { name: 'HR Administrator' }] }));
  fs.writeFileSync(model, '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="d"><bpmn:process id="R" isExecutable="true"><bpmn:laneSet id="ls"><bpmn:lane id="l1" name="HR"/></bpmn:laneSet><bpmn:userTask id="t" camunda:candidateGroups="Employee, HR"/></bpmn:process></bpmn:definitions>');
  try {
    const page = (await admin.get('/dashboard/admin')).text;
    assert.ok(page.includes('/dashboard/admin/roles/rename'), 'a rename on the group used and not listed');
    const refused = await admin.post('/dashboard/admin/roles/rename', { name: 'HR', to: 'Nobody' });
    assert.match(decodeURIComponent(refused.location), /'Nobody' is not a role/);
    const done = await admin.post('/dashboard/admin/roles/rename', { name: 'HR', to: 'HR Administrator' });
    assert.match(decodeURIComponent(done.location), /'HR' is now 'HR Administrator' in RenameRole/);
    const text = fs.readFileSync(model, 'utf8');
    assert.match(text, /lane id="l1" name="HR Administrator"/);
    assert.match(text, /candidateGroups="Employee,HR Administrator"/);
    const own = await admin.post('/dashboard/admin/roles/rename', { name: 'Employee', to: 'HR Administrator' });
    assert.match(decodeURIComponent(own.location), /is a role of/);
  }
  finally { fs.rmSync(file, { force: true }); fs.rmSync(model, { force: true }); }
});

test('an application with no contract file still asks for the application to integrate, and saving makes the file', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.rmSync(file, { force: true });
  const admin = await web.login('admin');
  const before = process.env.NEWAPP_URL;
  try {
    const page = (await admin.get('/dashboard/settings/contract')).text;
    assert.ok(page.includes('publishes no contract'), 'it says there is none');
    assert.ok(page.includes('Application to integrate') && page.includes('name="document"'), 'and asks for the application');
    const saved = await admin.post('/dashboard/settings/contract/application', { name: 'newapp', document: 'http://localhost:3005/hr/api/openapi.json' });
    assert.equal(saved.status, 302, why(saved));
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).apis, [{ id: 'newapp', openapi: '/hr/api/openapi.json' }], 'the contract file is made');
  }
  finally {
    fs.rmSync(file, { force: true });
    if (before === undefined) delete process.env.NEWAPP_URL; else process.env.NEWAPP_URL = before;
  }
});

// Item sync: where it sends (itemSync.to in the contract), set by an administrator on its page
test('item sync: an administrator sets where it sends; checked, saved to the contract, emptied to send nothing', async () => {
  const file = path.join(web.definitionsPath, 'app-contract.json');
  fs.writeFileSync(file, JSON.stringify(CONTRACT));
  const message = res => decodeURIComponent(new URL(res.location, web.base).searchParams.get('message') ?? '');
  try {
    await admin.get('/dashboard/settings/itemsync');
    let res = await admin.post('/dashboard/settings/itemsync/destination', { kind: 'webhook', target: 'https://app.example/items' });
    assert.equal(res.status, 302, why(res));
    assert.match(message(res), /items go to the webhook https:\/\/app\.example\/items/);
    let written = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(written.itemSync.to, { webhook: 'https://app.example/items' });
    assert.deepEqual(written.roles, CONTRACT.roles, 'the rest of the contract is kept');
    assert.ok((await admin.get('/dashboard/settings/itemsync')).text.includes('https://app.example/items'), 'its page shows it');

    res = await admin.post('/dashboard/settings/itemsync/destination', { kind: 'connector', target: 'hr/saveTask' });
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).itemSync.to, { connector: 'hr/saveTask' });
    // what is not one is refused, and nothing changes
    for (const [kind, target, why] of [['webhook', 'not an address', /A webhook is an address/], ['connector', 'hr', /<connector>\/<operation>/], ['ftp', 'x', /a webhook, a connector or a queue/]]) {
      res = await admin.post('/dashboard/settings/itemsync/destination', { kind, target });
      assert.match(message(res), why, kind);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).itemSync.to, { connector: 'hr/saveTask' });
    // emptied: no destination, nothing is sent
    res = await admin.post('/dashboard/settings/itemsync/destination', { kind: 'webhook', target: '' });
    assert.match(message(res), /no destination\. Nothing is sent/);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).itemSync.to, undefined);
    // an administrator's
    await designer.get('/dashboard/settings/itemsync');
    res = await designer.post('/dashboard/settings/itemsync/destination', { kind: 'queue', target: 'items' });
    assert.ok(res.status === 403 || res.status === 302, why(res));
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).itemSync.to, undefined, 'a designer changes nothing');
  }
  finally { fs.rmSync(file, { force: true }); }
});

// Email: the test button sends one email to the administrator, or says why it can not
test('email: the test email says where it would go, and why it was not sent when mail is not set up', async () => {
  const saved = { ADMIN_EMAIL: process.env.ADMIN_EMAIL, SMTP_HOST: process.env.SMTP_HOST, SMTP_USER: process.env.SMTP_USER, SMTP_PASSWORD: process.env.SMTP_PASSWORD };
  try {
    delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD;
    process.env.ADMIN_EMAIL = 'admin@example.test';
    await admin.get('/dashboard/settings/email');
    const res = await admin.post('/dashboard/settings/email/test', {});
    assert.equal(res.status, 302, why(res));
    assert.match(decodeURIComponent(new URL(res.location, web.base).searchParams.get('message') ?? ''), /not sent: Mail is not set up: SMTP_USER, SMTP_PASSWORD/);
    assert.ok((await admin.get('/dashboard/settings/email')).text.includes('action="/dashboard/settings/email/test"'), 'the button is on the Email page');
  }
  finally { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});
