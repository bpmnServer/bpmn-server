// @features: camunda-compatibility, link-event, model-import, verify-model
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { verifyModel, BPMNAdminAPI, SecureUser } from '../dist/index.js';
import { makeServer, PROCESSES, coverage } from './helpers.mjs';

const NS = 'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
/** A model around `body`, without diagram information. */
const model = (body) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NS} id="d" targetNamespace="urn:test"><bpmn:process id="p" isExecutable="true">${body}</bpmn:process></bpmn:definitions>`;
const codes = (result, severity) => result.issues.filter(i => !severity || i.severity === severity).map(i => i.code);
const issue = (result, code) => result.issues.find(i => i.code === code);

const linear = `
  <bpmn:startEvent id="s" />
  <bpmn:task id="t" name="Work" />
  <bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t" />
  <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="e" />`;

test('the test fixtures verify without errors or warnings (they carry no diagram)', async () => {
  for (const file of fs.readdirSync(PROCESSES)) {
    const result = await verifyModel(fs.readFileSync(PROCESSES + file, 'utf8'));
    assert.equal(result.valid, true, `${file}: ${JSON.stringify(result.issues)}`);
    assert.deepEqual(codes(result, 'warning').filter(c => c !== 'no-diagram'), [], file);
  }
});

test('reports invalid XML and empty sources', async () => {
  assert.deepEqual(codes(await verifyModel('')), ['empty-model']);
  const result = await verifyModel('<bpmn:definitions');
  assert.equal(result.valid, false);
  assert.deepEqual(codes(result), ['invalid-xml']);
});

test('reports structural errors and modelling mistakes', async () => {
  const result = await verifyModel(model(`
    <bpmn:task id="orphan" name="Orphan" />
    <bpmn:task id="t" />
    <bpmn:sequenceFlow id="f1" sourceRef="t" targetRef="missing" />`));
  assert.equal(result.valid, false);
  const all = codes(result);
  for (const code of ['no-start-event', 'unresolved-reference', 'no-end-event', 'no-diagram'])
    assert.ok(all.includes(code), `${code} in ${all}`);
  assert.equal(issue(result, 'no-start-event').processId, 'p');
  assert.equal(result.issues[0].severity, 'error', 'errors are listed first');
  assert.equal(result.errors, result.issues.filter(i => i.severity === 'error').length);
});

test('link events are checked in pairs: a throw with no catch of its name in its scope, or two catches of one name, are errors; a complex gateway is no longer reported @spec:link-event-check @never:link-event-check', async () => {
  const paired = await verifyModel(model(`
  <bpmn:startEvent id="s" />
  <bpmn:complexGateway id="cx" />
  <bpmn:intermediateThrowEvent id="go"><bpmn:linkEventDefinition name="L" /></bpmn:intermediateThrowEvent>
  <bpmn:intermediateCatchEvent id="land"><bpmn:linkEventDefinition name="L" /></bpmn:intermediateCatchEvent>
  <bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="cx" />
  <bpmn:sequenceFlow id="f2" sourceRef="cx" targetRef="go" />
  <bpmn:sequenceFlow id="f3" sourceRef="land" targetRef="e" />`));
  assert.deepEqual(codes(paired).filter(c => /^link-|unsupported|unreachable|no-outgoing/.test(c)), [], 'a throw and its catch, and the complex gateway: nothing to say');
  const unmatched = await verifyModel(model(`
  <bpmn:startEvent id="s" />
  <bpmn:intermediateThrowEvent id="go"><bpmn:linkEventDefinition name="L" /></bpmn:intermediateThrowEvent>
  <bpmn:intermediateCatchEvent id="land"><bpmn:linkEventDefinition name="M" /></bpmn:intermediateCatchEvent>
  <bpmn:intermediateCatchEvent id="land2"><bpmn:linkEventDefinition name="M" /></bpmn:intermediateCatchEvent>
  <bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="go" />
  <bpmn:sequenceFlow id="f3" sourceRef="land" targetRef="e" />
  <bpmn:sequenceFlow id="f4" sourceRef="land2" targetRef="e" />`));
  assert.deepEqual(unmatched.issues.filter(i => /^link-/.test(i.code)).map(i => [i.code, i.elementId, i.severity]).sort(),
    [['link-duplicate', 'land2', 'error'], ['link-unmatched', 'go', 'error']]);
  assert.equal(unmatched.valid, false);
  const across = await verifyModel(model(`
  <bpmn:startEvent id="s" />
  <bpmn:subProcess id="sp"><bpmn:startEvent id="s2" />
    <bpmn:intermediateThrowEvent id="go"><bpmn:linkEventDefinition name="L" /></bpmn:intermediateThrowEvent>
    <bpmn:sequenceFlow id="g1" sourceRef="s2" targetRef="go" /></bpmn:subProcess>
  <bpmn:intermediateCatchEvent id="land"><bpmn:linkEventDefinition name="L" /></bpmn:intermediateCatchEvent>
  <bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="sp" />
  <bpmn:sequenceFlow id="f2" sourceRef="sp" targetRef="e" />
  <bpmn:sequenceFlow id="f3" sourceRef="land" targetRef="e" />`));
  assert.ok(across.issues.some(i => i.code === 'link-unmatched' && i.elementId === 'go'), 'a link does not cross a sub-process\'s boundary');
});

test('connections are read from the flows, not the optional incoming/outgoing lists', async () => {
  const result = await verifyModel(model(linear));
  assert.deepEqual(codes(result).filter(c => c !== 'no-diagram'), []);
});

test('flags unreachable elements and paths without an end event', async () => {
  const result = await verifyModel(model(linear + '<bpmn:task id="lost" name="Lost" />'));
  const lost = result.issues.filter(i => i.elementId === 'lost').map(i => i.code).sort();
  assert.deepEqual(lost, ['no-outgoing', 'unreachable']);
  assert.equal(issue(result, 'unreachable').elementName, 'Lost');
  assert.equal(result.valid, true, 'warnings do not make a model invalid');
});

test('checks gateways: default flow, conditions, event-based targets', async () => {
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    <bpmn:exclusiveGateway id="g" default="f9" />
    <bpmn:endEvent id="a" /><bpmn:endEvent id="b" />
    <bpmn:eventBasedGateway id="eg" /><bpmn:task id="notEvent" /><bpmn:endEvent id="c" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="g" />
    <bpmn:sequenceFlow id="f2" sourceRef="g" targetRef="a"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">data.ok</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f3" sourceRef="g" targetRef="eg" />
    <bpmn:sequenceFlow id="f4" sourceRef="eg" targetRef="notEvent" />
    <bpmn:sequenceFlow id="f9" sourceRef="notEvent" targetRef="c" />`));
  const all = codes(result);
  for (const code of ['default-flow-not-outgoing', 'flow-without-condition', 'event-gateway-target'])
    assert.ok(all.includes(code), `${code} in ${all}`);
});

test('scripts, conditions and expressions must compile as the script handler runs them', async () => {
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    <bpmn:scriptTask id="bad" name="Bad"><bpmn:script>data.x = ;</bpmn:script></bpmn:scriptTask>
    <bpmn:scriptTask id="async"><bpmn:script>await fetch('x');</bpmn:script></bpmn:scriptTask>
    <bpmn:scriptTask id="good"><bpmn:script>data.total = data.a + data.b;</bpmn:script></bpmn:scriptTask>
    <bpmn:userTask id="u" camunda:assignee="$(data.owner" />
    <bpmn:exclusiveGateway id="g" default="f6" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="bad" />
    <bpmn:sequenceFlow id="f2" sourceRef="bad" targetRef="async" />
    <bpmn:sequenceFlow id="f3" sourceRef="async" targetRef="good" />
    <bpmn:sequenceFlow id="f4" sourceRef="good" targetRef="u" />
    <bpmn:sequenceFlow id="f5" sourceRef="u" targetRef="g" />
    <bpmn:sequenceFlow id="f6" sourceRef="g" targetRef="e" />
    <bpmn:sequenceFlow id="f7" sourceRef="g" targetRef="e"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">data.a ==</bpmn:conditionExpression></bpmn:sequenceFlow>`));
  const failed = result.issues.filter(i => i.severity === 'error').map(i => `${i.code}:${i.elementId}`).sort();
  assert.deepEqual(failed, ['expression-syntax:f7', 'expression-syntax:u', 'script-syntax:async', 'script-syntax:bad']);
});

test('timers need a valid duration, cycle or date', async () => {
  const timer = (id, def) => `<bpmn:intermediateCatchEvent id="${id}"><bpmn:timerEventDefinition>${def}</bpmn:timerEventDefinition></bpmn:intermediateCatchEvent>`;
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    ${timer('ok1', '<bpmn:timeDuration>PT5M</bpmn:timeDuration>')}
    ${timer('ok2', '<bpmn:timeCycle>R3/PT10H</bpmn:timeCycle>')}
    ${timer('ok3', '<bpmn:timeCycle>*/5 * * * *</bpmn:timeCycle>')}
    ${timer('ok4', '<bpmn:timeDuration>$data.wait</bpmn:timeDuration>')}
    ${timer('badDuration', '<bpmn:timeDuration>5 minutes</bpmn:timeDuration>')}
    ${timer('badDate', '<bpmn:timeDate>next week</bpmn:timeDate>')}
    ${timer('none', '')}
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="ok1" /><bpmn:sequenceFlow id="f2" sourceRef="ok1" targetRef="ok2" />
    <bpmn:sequenceFlow id="f3" sourceRef="ok2" targetRef="ok3" /><bpmn:sequenceFlow id="f4" sourceRef="ok3" targetRef="ok4" />
    <bpmn:sequenceFlow id="f5" sourceRef="ok4" targetRef="badDuration" /><bpmn:sequenceFlow id="f6" sourceRef="badDuration" targetRef="badDate" />
    <bpmn:sequenceFlow id="f7" sourceRef="badDate" targetRef="none" /><bpmn:sequenceFlow id="f8" sourceRef="none" targetRef="e" />`));
  const failed = result.issues.filter(i => i.severity === 'error').map(i => `${i.code}:${i.elementId}`).sort();
  assert.deepEqual(failed, ['timer-invalid:badDate', 'timer-invalid:badDuration', 'timer-not-defined:none']);
});

test('a prefix used and never declared is warned about: what carries it is ignored @spec:namespace-not-declared @never:namespace-not-declared', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t"><bpmn:process id="P" isExecutable="true">
  <bpmn:startEvent id="s" /><bpmn:userTask id="u" camunda:assignee="ann" /><bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="u" /><bpmn:sequenceFlow id="f2" sourceRef="u" targetRef="e" />
</bpmn:process></bpmn:definitions>`;
  const result = await verifyModel(xml);
  const found = result.issues.filter(i => i.code === 'namespace-not-declared');
  assert.equal(found.length, 1);
  assert.match(found[0].message, /camunda: used but not declared/);
  // declared: nothing said
  const ok = await verifyModel(xml.replace('id="D"', 'xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D"'));
  assert.equal(ok.issues.filter(i => i.code === 'namespace-not-declared').length, 0);
});

test('a conditional event needs its condition; one that reads the time is warned about', async () => {
  const cond = (id, expr) => `<bpmn:intermediateCatchEvent id="${id}"><bpmn:conditionalEventDefinition>${expr === null ? '' : `<bpmn:condition xsi:type="bpmn:tFormalExpression">${expr}</bpmn:condition>`}</bpmn:conditionalEventDefinition></bpmn:intermediateCatchEvent>`;
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    ${cond('ok', '${data.stock >= data.quantity}')}${cond('none', null)}${cond('time', '${new Date() > data.deadline}')}
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="ok" /><bpmn:sequenceFlow id="f2" sourceRef="ok" targetRef="none" />
    <bpmn:sequenceFlow id="f3" sourceRef="none" targetRef="time" /><bpmn:sequenceFlow id="f4" sourceRef="time" targetRef="e" />`));
  const of = sev => result.issues.filter(i => i.severity === sev && /^condition-/.test(i.code)).map(i => `${i.code}:${i.elementId}`).sort();
  assert.deepEqual(of('error'), ['condition-not-defined:none']);
  assert.deepEqual(of('warning'), ['condition-reads-time:time']);
});

test('loop collections compile, and appServices references are checked against the application', async () => {
  // the test delegate takes the services' own properties (an application's class instance keeps its methods too)
  const { server } = await makeServer({ services: { rules: { A: [] }, async getApprovers(stage) { return []; } } });
  const loop = (id, collection) => `<bpmn:userTask id="${id}"><bpmn:multiInstanceLoopCharacteristics camunda:collection="${collection}" /></bpmn:userTask>`;
  const source = model(`
    <bpmn:startEvent id="s" />
    ${loop('okProperty', '$Object.keys(appServices.rules)')}
    ${loop('okMethod', '$appServices.getApprovers(this)')}
    ${loop('missingProperty', '$Object.keys(appServices.stages)')}
    ${loop('missingMethod', '$appServices.listApprovers(this)')}
    ${loop('badSyntax', '$data.items.filter(')}
    <bpmn:scriptTask id="script"><bpmn:script>appServices.notify(data); appServices.notify(data);</bpmn:script></bpmn:scriptTask>
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="okProperty" /><bpmn:sequenceFlow id="f2" sourceRef="okProperty" targetRef="okMethod" />
    <bpmn:sequenceFlow id="f3" sourceRef="okMethod" targetRef="missingProperty" /><bpmn:sequenceFlow id="f4" sourceRef="missingProperty" targetRef="missingMethod" />
    <bpmn:sequenceFlow id="f5" sourceRef="missingMethod" targetRef="badSyntax" /><bpmn:sequenceFlow id="f6" sourceRef="badSyntax" targetRef="script" />
    <bpmn:sequenceFlow id="f7" sourceRef="script" targetRef="e" />`);
  const result = await verifyModel(source, server, 'loops');
  const found = result.issues.filter(i => ['unknown-app-service', 'expression-syntax'].includes(i.code))
    .map(i => `${i.severity}:${i.code}:${i.elementId}`).sort();
  assert.deepEqual(found, [
    'error:expression-syntax:badSyntax',
    'error:unknown-app-service:missingMethod',
    'error:unknown-app-service:script',          // reported once, though called twice
    'warning:unknown-app-service:missingProperty'
  ]);
  assert.match(issue(result, 'unknown-app-service').message, /appServices/);
  assert.match(result.issues.find(i => i.elementId === 'missingProperty').message,
    /The collection reads appServices.stages, which the application's services do not have: it is undefined when the process runs/);

  // without an application (the verify CLI), service names are not checked
  assert.deepEqual(codes(await verifyModel(source)).filter(c => c === 'unknown-app-service'), []);
  await server.shutdown();
});

test('api.model.verifyModel checks saved models against the application', async () => {
  const { server } = await makeServer({ services: coverage(true) });
  const api = new BPMNAdminAPI(server);
  const admin = new SecureUser({ userName: 'admin', userGroups: ['ADMIN'] });

  const saved = await api.model.verifyModel('property-claim', admin);
  assert.equal(saved.valid, true, JSON.stringify(saved.issues));
  assert.deepEqual(codes(saved).filter(c => c !== 'no-diagram'), []);

  const missing = await api.model.verifyModel('no-such-model', admin);
  assert.equal(missing.valid, false);
  assert.deepEqual(codes(missing), ['model-not-found']);

  const source = model(`
    <bpmn:startEvent id="s" />
    <bpmn:serviceTask id="svc" implementation="notAService" />
    <bpmn:callActivity id="call" calledElement="no-such-model" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="svc" />
    <bpmn:sequenceFlow id="f2" sourceRef="svc" targetRef="call" />
    <bpmn:sequenceFlow id="f3" sourceRef="call" targetRef="e" />`);
  const checked = await api.model.verifyModel(source, admin);
  assert.ok(codes(checked).includes('service-not-found'));
  assert.ok(codes(checked).includes('called-model-missing'));

  await assert.rejects(() => api.model.verifyModel(source), /authenticated principal is required/);
  await server.shutdown();
});

const flowModel = (body) => model(`<bpmn:startEvent id="s" /><bpmn:endEvent id="e" />${body}`);

test('more modelling mistakes: empty conditions, flows into a start or out of an end, gateways, call activities', async () => {
  const has = async (body, code) => assert.ok(codes(await verifyModel(model(body))).includes(code), `${code} in ${codes(await verifyModel(model(body)))}`);
  await has('', 'empty-process');
  await has(`<bpmn:startEvent id="s" /><bpmn:endEvent id="e" /><bpmn:sequenceFlow id="f" sourceRef="s" targetRef="e"><bpmn:conditionExpression> </bpmn:conditionExpression></bpmn:sequenceFlow>`, 'empty-condition');
  await has(`<bpmn:startEvent id="s" /><bpmn:sequenceFlow id="f" sourceRef="s" />`, 'flow-missing-endpoint');
  await has(`<bpmn:startEvent id="s" /><bpmn:sequenceFlow id="f" targetRef="s" />`, 'flow-missing-endpoint');
  await has(`<bpmn:startEvent id="s" /><bpmn:task id="t" /><bpmn:sequenceFlow id="f" sourceRef="t" targetRef="s" />`, 'start-event-incoming');
  await has(`<bpmn:endEvent id="e" /><bpmn:task id="t" /><bpmn:sequenceFlow id="f" sourceRef="e" targetRef="t" />`, 'end-event-outgoing');
  await has(`<bpmn:startEvent id="s" /><bpmn:callActivity id="c" /><bpmn:sequenceFlow id="f" sourceRef="s" targetRef="c" />`, 'call-activity-no-target');
  await has(`<bpmn:startEvent id="s" /><bpmn:exclusiveGateway id="g" /><bpmn:sequenceFlow id="f" sourceRef="s" targetRef="g" />`, 'no-outgoing');
  await has(`<bpmn:startEvent id="s" /><bpmn:task id="t" /><bpmn:exclusiveGateway id="g" /><bpmn:endEvent id="e" /><bpmn:endEvent id="e2" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="g" /><bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="g" /><bpmn:sequenceFlow id="f3" sourceRef="g" targetRef="e" /><bpmn:sequenceFlow id="f4" sourceRef="g" targetRef="e2" />`, 'mixed-gateway');
});

test('files that are not one process: none, or the same id twice', async () => {
  const none = await verifyModel(`<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions ${NS} id="d" targetNamespace="urn:test"></bpmn:definitions>`);
  assert.ok(codes(none).includes('no-process'), codes(none).join());
  const twice = await verifyModel(flowModel(`<bpmn:task id="s" />`));
  assert.ok(codes(twice).includes('duplicate-id'), codes(twice).join());
});

test('the application\'s own checks: reported with the others; bad entries left out; one that throws is a warning', async () => {
  const delegate = { verifyModel: async () => [null, { code: 'no-message' }, { code: 'mine', message: 'Mine', severity: 'warning' }, { code: 'plain', message: 'No severity' }] };
  const checked = await verifyModel(model(linear), { appDelegate: delegate });
  assert.equal(issue(checked, 'mine').severity, 'warning');
  assert.equal(issue(checked, 'plain').severity, 'error', 'no severity: an error');
  assert.equal(issue(checked, 'no-message'), undefined);
  const failing = await verifyModel(model(linear), { appDelegate: { verifyModel: async () => { throw new Error('the check broke'); } } });
  assert.match(issue(failing, 'application-check-failed').message, /the check broke/);
  const nothing = await verifyModel(model(linear), { appDelegate: { verifyModel: async () => null } });
  assert.equal(issue(nothing, 'application-check-failed'), undefined);
});

test('what can not be asked does not stop the check: models that can not be listed, services that need a running execution', async () => {
  const server = {
    definitions: { getList: async () => { throw new Error('down'); } },
    appDelegate: { getServicesProvider: async () => { throw new Error('needs an execution'); } },
  };
  const result = await verifyModel(model(`<bpmn:startEvent id="s" /><bpmn:serviceTask id="w" implementation="x.y" /><bpmn:callActivity id="c" calledElement="other" /><bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="w" /><bpmn:sequenceFlow id="f2" sourceRef="w" targetRef="c" /><bpmn:sequenceFlow id="f3" sourceRef="c" targetRef="e" />`), server);
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test('a service named by a path is looked for along it', async () => {
  const provider = { billing: { charge() { } }, flat: 1 };
  const server = { appDelegate: { getServicesProvider: async () => provider } };
  const service = (name) => model(`<bpmn:startEvent id="s" /><bpmn:serviceTask id="w" implementation="${name}" /><bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="w" /><bpmn:sequenceFlow id="f2" sourceRef="w" targetRef="e" />`);
  const unknown = async (name) => (await verifyModel(service(name), server)).issues.filter(i => /service/.test(i.code)).map(i => i.code);
  assert.deepEqual(await unknown('billing.charge'), []);
  assert.notDeepEqual(await unknown('billing.refund'), []);
  assert.notDeepEqual(await unknown('flat.x'), []);
  assert.notDeepEqual(await unknown('billing'), [], 'an object, not a service');
});

test('a compensation association (a boundary event to its handler) is checked without the verifier failing', async () => {
  const source = model(`
    <bpmn:startEvent id="s" />
    <bpmn:serviceTask id="Book" name="Book" />
    <bpmn:boundaryEvent id="OnUndo" attachedToRef="Book"><bpmn:compensateEventDefinition /></bpmn:boundaryEvent>
    <bpmn:serviceTask id="Unbook" name="Unbook" isForCompensation="true" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="Book" />
    <bpmn:sequenceFlow id="f2" sourceRef="Book" targetRef="e" />
    <bpmn:association id="undo" associationDirection="One" sourceRef="OnUndo" targetRef="Unbook" />`);
  const result = await verifyModel(source, undefined, 'compensation');
  assert.equal(result.valid, true, JSON.stringify(result.issues ?? result.errors));
});

test('a broken condition is reported even when a reference does not resolve (the model can not be loaded)', async () => {
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    <bpmn:exclusiveGateway id="g" default="no" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="g" />
    <bpmn:sequenceFlow id="yes" sourceRef="g" targetRef="e"><bpmn:conditionExpression>data.approved ==</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="feel" sourceRef="g" targetRef="e"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="feel">amount &gt;</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="ok" sourceRef="g" targetRef="e"><bpmn:conditionExpression>data.approved == true</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="no" sourceRef="g" targetRef="Missing" />`));
  assert.ok(codes(result, 'error').includes('unresolved-reference'));
  const syntax = result.issues.filter(i => i.code === 'expression-syntax').map(i => i.elementId).sort();
  assert.deepEqual(syntax, ['feel', 'yes'], JSON.stringify(result.issues));
});

test("a service task bound to nothing: what to bind it to (Camunda's worker, this site's services, a connector) and to stub it in tests", async () => {
  const { server } = await makeServer({ services: { sendForSignature() { return {}; }, docusignSend() { return {}; } } });
  const source = model(`
    <bpmn:startEvent id="s" />
    <bpmn:serviceTask id="zeebe"><bpmn:extensionElements><zeebe:taskDefinition xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" type="docusignSend" /></bpmn:extensionElements></bpmn:serviceTask>
    <bpmn:serviceTask id="plain" />
    <bpmn:serviceTask id="named" camunda:class="x" implementation="archiveContract" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="zeebe" /><bpmn:sequenceFlow id="f2" sourceRef="zeebe" targetRef="plain" />
    <bpmn:sequenceFlow id="f3" sourceRef="plain" targetRef="named" /><bpmn:sequenceFlow id="f4" sourceRef="named" targetRef="e" />`);
  const result = await verifyModel(source, server, 'bindings');
  const of = id => result.issues.find(i => i.elementId === id && /^service-not-/.test(i.code))?.message ?? '';
  // a Camunda job type is its service's name: the site has docusignSend, so the task is bound, and nothing is said
  assert.equal(of('zeebe'), '', 'bound by its job type');
  assert.match(of('plain'), /Name one of this site's services \(implementation="<name>": sendForSignature, docusignSend\), or call a connector/);
  assert.match(of('plain'), /stub it \(@stub service:<name>\); keep the service task rather than a script/);
  assert.match(of('named'), /'archiveContract' is not provided.*@stub service:archiveContract/);
});

test("a Camunda job type is its service's name: the application's service of that name runs; one the site lacks is reported", async () => {
  const called = [];
  const { server, dir } = await makeServer({ services: { 'docusign-send'(input) { called.push(input); return { envelopeId: 'E-1' }; } } });
  const zeebe = type => `<bpmn:serviceTask id="sign"><bpmn:extensionElements><zeebe:taskDefinition xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" type="${type}" /></bpmn:extensionElements></bpmn:serviceTask>`;
  const source = type => model(`<bpmn:startEvent id="s" />${zeebe(type)}<bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="sign" /><bpmn:sequenceFlow id="f2" sourceRef="sign" targetRef="e" />`);
  fs.writeFileSync(`${dir}camunda-job.bpmn`, source('docusign-send'));
  await server.definitions.rebuild();
  const { instance } = await server.engine.start('camunda-job', { amount: 5 });
  assert.equal(instance.status, 'end');
  assert.equal(called.length, 1, 'the service named by the job type ran');
  const missing = (await verifyModel(source('erp-create-po'), server, 'missing')).issues.find(i => i.elementId === 'sign');
  assert.equal(missing?.code, 'service-not-found');
  assert.match(missing.message, /job type 'erp-create-po', which is its service's name.*@stub service:erp-create-po/);
});

test('a collapsed sub-process drawn on a diagram page of its own is drawn (#311) @spec:diagram-all-pages @never:diagram-all-pages', async () => {
  const DI = 'xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI"';
  const shape = (id) => `<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"><dc:Bounds x="0" y="0" width="36" height="36" /></bpmndi:BPMNShape>`;
  const edge = (id) => `<bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}"><di:waypoint x="0" y="0" /><di:waypoint x="10" y="0" /></bpmndi:BPMNEdge>`;
  const xml = (inner) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions ${NS} ${DI} id="d" targetNamespace="urn:test"><bpmn:process id="p" isExecutable="true">
  <bpmn:startEvent id="s" />
  <bpmn:subProcess id="sub">
    <bpmn:startEvent id="s2" /><bpmn:task id="t2" /><bpmn:endEvent id="e2" />
    <bpmn:sequenceFlow id="g1" sourceRef="s2" targetRef="t2" /><bpmn:sequenceFlow id="g2" sourceRef="t2" targetRef="e2" />
  </bpmn:subProcess>
  <bpmn:endEvent id="e" />
  <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="sub" /><bpmn:sequenceFlow id="f2" sourceRef="sub" targetRef="e" />
</bpmn:process>
<bpmndi:BPMNDiagram id="D1"><bpmndi:BPMNPlane id="P1" bpmnElement="p">${['s', 'sub', 'e'].map(shape).join('')}${['f1', 'f2'].map(edge).join('')}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
${inner}</bpmn:definitions>`;
  const page = `<bpmndi:BPMNDiagram id="D2"><bpmndi:BPMNPlane id="P2" bpmnElement="sub">${['s2', 't2', 'e2'].map(shape).join('')}${['g1', 'g2'].map(edge).join('')}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`;
  assert.deepEqual(codes(await verifyModel(xml(page))).filter(c => c === 'not-in-diagram' || c === 'no-diagram'), []);
  // without its page, the sub-process's contents are not drawn
  assert.deepEqual(codes(await verifyModel(xml(''))).filter(c => c === 'not-in-diagram').length, 5);
});

/** The fields field-not-defined reports: `<element>:<field>`. */
const undefinedFields = (result, code = 'field-not-defined') => result.issues.filter(i => i.code === code)
  .map(i => `${i.elementId}:${/reads data\.(\w+)/.exec(i.message)[1]}`).sort();
/** A start, `step`, then a gateway: to `high` when `exp` holds, else `low`. */
const reading = (exp, { start = '', step = '<bpmn:task id="step" />' } = {}) => model(`
    <bpmn:startEvent id="s">${start}</bpmn:startEvent>
    ${step}
    <bpmn:exclusiveGateway id="g" default="toLow" />
    <bpmn:task id="high" /><bpmn:task id="low" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="step" />
    <bpmn:sequenceFlow id="f1" sourceRef="step" targetRef="g" />
    <bpmn:sequenceFlow id="toHigh" sourceRef="g" targetRef="high"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${exp}</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="toLow" sourceRef="g" targetRef="low" />
    <bpmn:sequenceFlow id="f2" sourceRef="high" targetRef="e" /><bpmn:sequenceFlow id="f3" sourceRef="low" targetRef="e" />`);
const form = (...ids) => `<bpmn:extensionElements><camunda:formData>${ids.map(id => `<camunda:formField id="${id}" type="string" />`).join('')}</camunda:formData></bpmn:extensionElements>`;

test('field-not-defined: a condition reading a field nothing in the model sets is a warning; a form field or a step\'s output defines it @spec:field-defined', async () => {
  const none = await verifyModel(reading('${data.amount > 1000}'));
  assert.deepEqual(undefinedFields(none), ['toHigh:amount']);
  const warning = issue(none, 'field-not-defined');
  assert.equal(warning.severity, 'warning');
  assert.equal(none.valid, true, 'a warning: the application can give it when it starts the case');
  assert.match(warning.message, /The condition reads data\.amount, which nothing in the model sets.*form.*output parameter/);

  assert.deepEqual(undefinedFields(await verifyModel(reading('${data.amount > 1000}', { start: form('amount') }))), [], 'the start event\'s form field');
  assert.deepEqual(undefinedFields(await verifyModel(reading('$(this.data.amount > 1000)', { step: `<bpmn:userTask id="step">${form('amount')}</bpmn:userTask>` }))), [], 'a user task\'s');
  assert.deepEqual(undefinedFields(await verifyModel(reading("data['amount'] > 1000", { step: '<bpmn:scriptTask id="step"><bpmn:script>data.amount = 5000;</bpmn:script></bpmn:scriptTask>' }))), [], 'a script\'s output');
  assert.deepEqual(undefinedFields(await verifyModel(reading('data.amount > 1000', { step: `<bpmn:task id="step"><bpmn:extensionElements><camunda:inputOutput>
      <camunda:outputParameter name="amount">\${5000}</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:task>` }))), [], 'an output parameter');
  assert.deepEqual(undefinedFields(await verifyModel(reading('data.amount > data.limit', { start: form('amount') }))), ['toHigh:limit'], 'each field by itself');
  assert.deepEqual(undefinedFields(await verifyModel(reading('data.amount &gt; 1 &amp;&amp; data.amount &lt; 9'))), ['toHigh:amount'], 'once per field and element');
  assert.deepEqual(undefinedFields(await verifyModel(reading('data.amount > 1', { step: '<bpmn:scriptTask id="step"><bpmn:script>if (data.total > 0) data.ok = true;</bpmn:script></bpmn:scriptTask>' }))),
    ['step:total', 'toHigh:amount'], 'a script task reads data too');
});

test('field-not-defined: a field read after a step that brings data the model does not name (a service, a call, a message) is not reported', async () => {
  const after = async (step) => undefinedFields(await verifyModel(reading('data.amount > 1000', { step })));
  assert.deepEqual(await after('<bpmn:serviceTask id="step" camunda:delegateExpression="rates" />'), [], 'a service: it may write any field');
  assert.deepEqual(await after('<bpmn:callActivity id="step" calledElement="other" />'), [], 'a call activity without outputs: all of the called data');
  assert.deepEqual(await after('<bpmn:intermediateCatchEvent id="step"><bpmn:messageEventDefinition /></bpmn:intermediateCatchEvent>'), [], 'a message');
  assert.deepEqual(await after('<bpmn:receiveTask id="step" />'), [], 'a receive task');
  assert.deepEqual(await after('<bpmn:userTask id="step" camunda:formKey="app:review" />'), [], 'the application\'s own form');
  assert.deepEqual(await after(`<bpmn:callActivity id="step" calledElement="other"><bpmn:extensionElements><camunda:inputOutput>
      <camunda:outputParameter name="total">\${output.total}</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:callActivity>`),
    ['toHigh:amount'], 'a call activity with outputs brings those only');
  assert.deepEqual(await after('<bpmn:userTask id="step" />'), ['toHigh:amount'], 'a task with no form gives no data');
  // only what comes before counts: a service after the reader does not set what it read
  const serviceAfter = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    <bpmn:userTask id="t" camunda:assignee="\${data.owner}" />
    <bpmn:serviceTask id="svc" camunda:delegateExpression="x" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="t" /><bpmn:sequenceFlow id="f1" sourceRef="t" targetRef="svc" /><bpmn:sequenceFlow id="f2" sourceRef="svc" targetRef="e" />`));
  assert.deepEqual(undefinedFields(serviceAfter), ['t:owner']);
});

test('field-not-defined: a form field\'s showIf and a timer read fields too; a conditional event\'s condition is information', async () => {
  const showIf = (shown) => model(`
    <bpmn:startEvent id="s" />
    <bpmn:userTask id="t"><bpmn:extensionElements><camunda:formData>
      <camunda:formField id="kind" type="string" /><camunda:formField id="reason" type="string" owf:showIf="${shown}" xmlns:owf="http://omniworkflow.com/schema/owf" />
    </camunda:formData></bpmn:extensionElements></bpmn:userTask>
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="t" /><bpmn:sequenceFlow id="f1" sourceRef="t" targetRef="e" />`);
  assert.deepEqual(undefinedFields(await verifyModel(showIf("data.kind == 'sick'"))), [], 'a field of the form');
  const hidden = await verifyModel(showIf("data.knd == 'sick'"));
  assert.deepEqual(undefinedFields(hidden), ['t:knd']);
  assert.match(issue(hidden, 'field-not-defined').message, /form field 'reason' condition \(owf:showIf\) reads data\.knd/);

  const timer = (start = '') => model(`
    <bpmn:startEvent id="s">${start}</bpmn:startEvent>
    <bpmn:intermediateCatchEvent id="wait"><bpmn:timerEventDefinition><bpmn:timeDuration>PT\${data.days * 24}H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="wait" /><bpmn:sequenceFlow id="f1" sourceRef="wait" targetRef="e" />`);
  assert.deepEqual(undefinedFields(await verifyModel(timer())), ['wait:days']);
  assert.deepEqual(undefinedFields(await verifyModel(timer(form('days')))), []);

  const conditional = await verifyModel(model(`
    <bpmn:startEvent id="s" />
    <bpmn:intermediateCatchEvent id="late"><bpmn:conditionalEventDefinition><bpmn:condition xsi:type="bpmn:tFormalExpression">\${data.delayDays &gt; 3}</bpmn:condition></bpmn:conditionalEventDefinition></bpmn:intermediateCatchEvent>
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="late" /><bpmn:sequenceFlow id="f1" sourceRef="late" targetRef="e" />`));
  assert.deepEqual(undefinedFields(conditional), [], 'not a warning: it waits for the data to change');
  assert.deepEqual(undefinedFields(conditional, 'field-from-application'), ['late:delayDays']);
  assert.equal(issue(conditional, 'field-from-application').severity, 'info');
});

test('field-not-defined: the fields the engine sets (a loop\'s element variable and counter, an initiator, a result variable, a data object) are defined @never:field-defined', async () => {
  const result = await verifyModel(model(`
    <bpmn:startEvent id="s" camunda:initiator="starter">${form('lines')}</bpmn:startEvent>
    <bpmn:userTask id="t" camunda:assignee="\${data.starter}">
      <bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.lines}" camunda:elementVariable="line" />
      <bpmn:extensionElements><camunda:inputOutput><camunda:inputParameter name="n">\${data.line.n + data.loopCounter}</camunda:inputParameter></camunda:inputOutput></bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:businessRuleTask id="rule" camunda:decisionRef="d" camunda:resultVariable="verdict" />
    <bpmn:exclusiveGateway id="g" default="f3" />
    <bpmn:endEvent id="e" />
    <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="t" /><bpmn:sequenceFlow id="f1" sourceRef="t" targetRef="rule" /><bpmn:sequenceFlow id="f2" sourceRef="rule" targetRef="g" />
    <bpmn:sequenceFlow id="f3" sourceRef="g" targetRef="e" />
    <bpmn:sequenceFlow id="f4" sourceRef="g" targetRef="e"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">data.verdict == 'ok'</bpmn:conditionExpression></bpmn:sequenceFlow>`));
  assert.deepEqual(undefinedFields(result), [], JSON.stringify(result.issues));
});
