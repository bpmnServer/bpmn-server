// @features: model-mocks
// Mocks (docs/design/model-mocks.md): a service answered by JavaScript beside the model, `<model>.mocks.js`, and
// `common.mocks.js` for every model of the folder. A call is answered by the first of: the scenario's @stub, the model's
// mock, the host's service, the common mock. A mock gets copies of the input and the case's data, keeps what it needs
// between calls in its own data file (mock-data/<model>.json, mock-data/common.json), runs in the sandbox, and answers
// outside production only (APP_ENV development or test).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, quiet } from './helpers.mjs';

const MODEL = 'Leave';
const out = (name, expression = '${output}') => `<camunda:outputParameter name="${name}">${expression}</camunda:outputParameter>`;
const service = (id, implementation, outputs, next) => `
    <bpmn:serviceTask id="${id}" implementation="${implementation}">
      <bpmn:extensionElements><camunda:inputOutput>${outputs}</camunda:inputOutput></bpmn:extensionElements>
      <bpmn:incoming>to${id}</bpmn:incoming><bpmn:outgoing>to${next}</bpmn:outgoing></bpmn:serviceTask>
    <bpmn:sequenceFlow id="to${next}" sourceRef="${id}" targetRef="${next}" />`;
const SOURCE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D_Leave" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Leave" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>toWait</bpmn:outgoing></bpmn:startEvent>
    <bpmn:sequenceFlow id="toWait" sourceRef="Start" targetRef="Wait" />
    <bpmn:userTask id="Wait"><bpmn:incoming>toWait</bpmn:incoming><bpmn:outgoing>toBalance</bpmn:outgoing></bpmn:userTask>
    <bpmn:sequenceFlow id="toBalance" sourceRef="Wait" targetRef="Balance" />
    ${service('Balance', 'lookupBalance', out('days', '${output.days}'), 'Book')}
    ${service('Book', 'bookLeave', out('booking'), 'Who')}
    ${service('Who', 'hr.lookupEmployee', out('employee'), 'Mail')}
    ${service('Mail', 'sendMail', out('mail'), 'Audit')}
    ${service('Audit', 'audit', out('audit'), 'Find')}
    <bpmn:serviceTask id="Find">
      <bpmn:extensionElements><camunda:connector><camunda:connectorId>crm/findCustomer</camunda:connectorId>
        <camunda:inputOutput><camunda:inputParameter name="id">\${data.employeeId}</camunda:inputParameter>${out('customer')}</camunda:inputOutput>
      </camunda:connector></bpmn:extensionElements>
      <bpmn:incoming>toFind</bpmn:incoming><bpmn:outgoing>toEnd</bpmn:outgoing></bpmn:serviceTask>
    <bpmn:sequenceFlow id="toEnd" sourceRef="Find" targetRef="End" />
    <bpmn:endEvent id="End"><bpmn:incoming>toEnd</bpmn:incoming></bpmn:endEvent>
  </bpmn:process>
</bpmn:definitions>`;

const MODEL_MOCKS = `
function lookupBalance(input, data) {
  return { days: data.employeeId === 'E-100' ? 3 : 20 };
}
function bookLeave(input, data) {
  data.days = -1;                       // a copy: the case's data is not changed by it
  return 'BK-' + data.employeeId + '-' + data.days;
}
const hr = { lookupEmployee(input, data) { return { id: data.employeeId, name: 'Ann' }; } };
function sendMail() { return 'mocked mail'; }
const mocks = { 'crm/findCustomer': (input) => ({ customer: input.id, tier: 'gold' }) };
`;
const COMMON_MOCKS = `
function sendMail() { return 'common mail'; }
function audit(input, data) { return { audited: data.employeeId }; }
`;

const setEnv = value => value === undefined ? delete process.env.APP_ENV : process.env.APP_ENV = value;
const before = process.env.APP_ENV;
test.after(() => setEnv(before));

/** A server whose models folder has the model and the mock files asked; `services` are the host's. */
async function serverWith({ model = MODEL_MOCKS, common = COMMON_MOCKS, services = {}, extra = {} } = {}) {
    const warnings = [];
    const logger = quiet();
    logger.warn = (...m) => warnings.push(m.join(' '));
    const { server, dir } = await makeServer({ services, extra, logger });
    fs.writeFileSync(path.join(dir, `${MODEL}.bpmn`), SOURCE);
    if (model !== null) fs.writeFileSync(path.join(dir, `${MODEL}.mocks.js`), model);
    if (common !== null) fs.writeFileSync(path.join(dir, 'common.mocks.js'), common);
    await server.definitions.rebuild();
    return { server, warnings, dir };
}

/** Starts the model, stubs what is asked (as a running scenario does), completes Wait: the case's data. */
async function run(server, stubs) {
    const started = await server.engine.start(MODEL, { employeeId: 'E-100' });
    if (stubs) server.testStubs.add(started.id, { services: stubs, timers: {} });
    const done = await server.engine.invoke({ id: started.id, 'items.elementId': 'Wait' }, {});
    return done.instance;
}

test('@spec:mocks-answer the model\'s mocks answer its services outside production: by name, by a dotted path, by the mocks object', async () => {
    setEnv('test');
    const { server } = await serverWith();
    const instance = await run(server);
    assert.equal(instance.status, 'end');
    assert.equal(instance.data.days, 3, 'lookupBalance, from the case\'s data');
    assert.deepEqual(instance.data.employee, { id: 'E-100', name: 'Ann' }, 'hr.lookupEmployee');
    assert.deepEqual(instance.data.customer, { customer: 'E-100', tier: 'gold' }, 'a connector, by its id in mocks');
    // the run's decisions say which mock answered
    assert.match(JSON.stringify(instance), /answered by a mock: Leave\.mocks\.js/);
    assert.match(JSON.stringify(instance), /answered by a mock: common\.mocks\.js/, 'audit: no host service, the common mock');
});

test('@spec:mocks-order a call is answered by the scenario\'s stub, then the model\'s mock, then the host\'s service, then the common mock', async () => {
    setEnv('test');
    const { server } = await serverWith({ services: { async sendMail() { return 'host mail'; }, async audit() { return 'host audit'; } } });
    // the model's mock before the host's service; the host's service before the common mock
    let instance = await run(server);
    assert.equal(instance.data.mail, 'mocked mail', 'the model\'s mock, not the host\'s service');
    assert.equal(instance.data.audit, 'host audit', 'the host\'s service, not the common mock');
    // the scenario's stub before the model's mock
    instance = await run(server, { lookupBalance: async () => ({ days: 42 }) });
    assert.equal(instance.data.days, 42);
    // no host service of the name: the common mock
    const { server: bare } = await serverWith();
    instance = await run(bare);
    assert.deepEqual(instance.data.audit, { audited: 'E-100' });
    // no model mock of the name: the host's service, else the common one
    const { server: noModel } = await serverWith({ model: null, common: COMMON_MOCKS + `\nfunction lookupBalance() { return { days: 1 }; }\nconst hr = { lookupEmployee() { return {}; } };\nfunction bookLeave() { return ''; }\nconst mocks = { 'crm/findCustomer': () => ({}) };` });
    instance = await run(noModel);
    assert.equal(instance.data.mail, 'common mail');
});

test('@spec:mocks-copies a mock gets copies of the input and the case\'s data: what it changes there is not the case\'s', async () => {
    setEnv('development');
    const { server, dir } = await serverWith();
    const instance = await run(server);
    assert.equal(instance.data.booking, 'BK-E-100--1', 'its own copy changed');
    assert.equal(instance.data.days, 3, 'the case\'s data not changed by the mock');
    assert.equal(fs.existsSync(path.join(dir, 'mock-data')), false, 'no mock changed its data: no data file written');
});

const STORE_MOCKS = MODEL_MOCKS + `
function bookLeave(input, data, store) {
  store.bookings = store.bookings || [];
  store.bookings.push(data.employeeId);
  return 'BK-' + store.bookings.length;
}`;
const STORE_COMMON = COMMON_MOCKS + `
function audit(input, data, store) { store.audits = (store.audits || 0) + 1; return store.audits; }`;

test('@spec:mocks-data-file a mock keeps its data in its own JSON file in mock-data/: read at each call, written back when changed', async () => {
    setEnv('test');
    const { server, dir } = await serverWith({ model: STORE_MOCKS, common: STORE_COMMON });
    // a file there already is read
    fs.mkdirSync(path.join(dir, 'mock-data'));
    fs.writeFileSync(path.join(dir, 'mock-data', `${MODEL}.json`), JSON.stringify({ bookings: ['E-1'] }));
    let instance = await run(server);
    assert.equal(instance.data.booking, 'BK-2');
    instance = await run(server);
    assert.equal(instance.data.booking, 'BK-3', 'the second case sees what the first one\'s call wrote');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'mock-data', `${MODEL}.json`), 'utf8')), { bookings: ['E-1', 'E-100', 'E-100'] });
    // the common mocks have their own file
    assert.equal(instance.data.audit, 2);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'mock-data', 'common.json'), 'utf8')), { audits: 2 });
    // a file changed by hand is read again
    fs.writeFileSync(path.join(dir, 'mock-data', `${MODEL}.json`), JSON.stringify({ bookings: [] }));
    instance = await run(server);
    assert.equal(instance.data.booking, 'BK-1');
});

test('@never:mocks-data-file calls to one data file at the same time do not lose each other\'s change', async () => {
    setEnv('test');
    const { server, dir } = await serverWith({ model: STORE_MOCKS, common: STORE_COMMON });
    // the mocks called directly, all at once: cases rarely reach a mock at the same moment
    const answers = await Promise.all(Array.from({ length: 6 }, () => server.mocks.answer(`${MODEL}.mocks.js`, 'bookLeave', {}, { employeeId: 'E-100' })));
    assert.deepEqual(answers.map(a => a.output).sort(), ['BK-1', 'BK-2', 'BK-3', 'BK-4', 'BK-5', 'BK-6']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'mock-data', `${MODEL}.json`), 'utf8')).bookings.length, 6);
    // and through cases running at the same time
    const instances = await Promise.all(Array.from({ length: 4 }, () => run(server)));
    assert.deepEqual(instances.map(i => i.data.booking).sort(), ['BK-10', 'BK-7', 'BK-8', 'BK-9']);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'mock-data')).sort(), ['Leave.json', 'common.json'], 'no file left over from writing');
});

test('@spec:mocks-data-file a data file that is not a JSON object stops the call, and is not overwritten', async () => {
    setEnv('test');
    const { server, dir } = await serverWith({ model: STORE_MOCKS, common: STORE_COMMON });
    fs.mkdirSync(path.join(dir, 'mock-data'));
    const file = path.join(dir, 'mock-data', `${MODEL}.json`);
    fs.writeFileSync(file, '{ not json');
    await assert.rejects(run(server), /Mock data mock-data\/Leave\.json is not JSON/);
    assert.equal(fs.readFileSync(file, 'utf8'), '{ not json');
    fs.writeFileSync(file, '[1, 2]');
    await assert.rejects(run(server), /must hold a JSON object/);
});

test('@spec:mocks-sandboxed a mock runs in the sandbox: no Node.js, no files, no network', async () => {
    setEnv('test');
    // a later declaration wins: the model's other mocks stay, this one is replaced
    const { server } = await serverWith({ model: MODEL_MOCKS + `\nfunction lookupBalance() { return { days: [typeof process, typeof require, typeof fetch].join() }; }` });
    const instance = await run(server);
    assert.equal(instance.data.days, 'undefined,undefined,undefined');
});

test('@never:mocks-in-production production, or a server that does not say, ignores the mock files, and says so once', async () => {
    for (const env of ['production', undefined]) {
        setEnv(env);
        const { server, warnings } = await serverWith({ services: { async lookupBalance() { return { days: 7 }; } } });
        const instance = await run(server, undefined).catch(error => ({ error }));
        // the host's service answers; no mock does (the connector has no server here: the run stops there)
        const data = instance.data ?? (await server.dataStore.findInstances({ name: MODEL }, 'full'))[0].data;
        assert.equal(data.days, 7, `APP_ENV ${env ?? 'not set'}: the host's service`);
        assert.equal(data.mail, undefined, 'no mock answered sendMail');
        assert.equal(warnings.filter(w => /Mocks ignored/.test(w)).length, 1, 'said once');
    }
});

test('@spec:mocks-in-production mocks answer in development and test; mocks: false turns them off there too', async () => {
    setEnv('test');
    const { server, warnings } = await serverWith({ extra: { mocks: false }, services: { async lookupBalance() { return { days: 5 }; } } });
    await run(server).catch(() => { });
    const [instance] = await server.dataStore.findInstances({ name: MODEL }, 'full');
    assert.equal(instance.data.days, 5);
    assert.match(warnings.join('\n'), /mocks are turned off/);
});
