// @features: camunda-compatibility, gherkin-tests, boundary-events
// What converting BPMN Kit's Camunda 8 models to OWF tests found (2026-12-05): a test's @stub names a service by its
// Camunda 8 job type; a stub's answer is a plain value of the engine's (FEEL's string() took none made in the stub's own
// context: "not implemented: string(literal)"); and the flow into an error end event that cuts its sub-process short ran
// (it was recorded cancelled, so the Test tab's coverage counted it untested).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';
import { runFeature } from '../../bpmn-web/dist/index.js';

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D" targetNamespace="t">
  <bpmn:error id="Err" errorCode="NO_STOCK" />
  <bpmn:process id="KitOrder" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:serviceTask id="Lookup"><bpmn:extensionElements><zeebe:taskDefinition type="invoice-lookup" />
      <zeebe:ioMapping><zeebe:output source="=invoice" target="invoice" /><zeebe:output source="=&quot;Invoice: &quot; + string(invoice)" target="summary" /></zeebe:ioMapping></bpmn:extensionElements></bpmn:serviceTask>
    <bpmn:subProcess id="Reserve">
      <bpmn:startEvent id="RS" /><bpmn:exclusiveGateway id="InStock" default="toNoStock" />
      <bpmn:endEvent id="Reserved" /><bpmn:endEvent id="NoStock"><bpmn:errorEventDefinition errorRef="Err" /></bpmn:endEvent>
      <bpmn:sequenceFlow id="r1" sourceRef="RS" targetRef="InStock" />
      <bpmn:sequenceFlow id="toReserved" sourceRef="InStock" targetRef="Reserved"><bpmn:conditionExpression>=invoice.total &lt; 100</bpmn:conditionExpression></bpmn:sequenceFlow>
      <bpmn:sequenceFlow id="toNoStock" sourceRef="InStock" targetRef="NoStock" />
    </bpmn:subProcess>
    <bpmn:boundaryEvent id="OnNoStock" attachedToRef="Reserve"><bpmn:errorEventDefinition errorRef="Err" /></bpmn:boundaryEvent>
    <bpmn:endEvent id="Done" /><bpmn:userTask id="Backorder" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Lookup" /><bpmn:sequenceFlow id="f2" sourceRef="Lookup" targetRef="Reserve" />
    <bpmn:sequenceFlow id="f3" sourceRef="Reserve" targetRef="Done" /><bpmn:sequenceFlow id="f4" sourceRef="OnNoStock" targetRef="Backorder" />
  </bpmn:process></bpmn:definitions>`;

const feature = total => `Feature: KitOrder
  Scenario: an invoice of ${total}
    Given @stub service:invoice-lookup with
      """javascript
      return { invoice: { id: "INV-1", total: ${total} } };
      """
      And user:tester @login
    When @start process:"KitOrder" as :o
    Then @check :o data.summary is "Invoice: {id: \\"INV-1\\", total: ${total}}"
`;

async function server() {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'KitOrder.bpmn'), MODEL);
  return (await makeServer({ dir })).server;
}
const steps = report => report[0].elements[0].steps.map(s => `${s.result.status}${s.result.error_message ? ': ' + s.result.error_message : ''}`);

test("a @stub names a Camunda 8 job type; its answer is the engine's own value (FEEL's string() takes it)", async () => {
  const s = await server();
  const report = await runFeature(s, feature(49), 'KitOrder.feature');
  assert.deepEqual(steps(report), ['passed', 'passed', 'passed', 'passed'], steps(report).join('\n'));
  await s.shutdown();
});

// An AI agent (an ad hoc sub-process with a job of its own) whose tools all finish at once: it completes within its
// own start, and goes on once (it went on twice, the second time from the flow it had already taken:
// "this.currentNode.getOutbounds is not a function").
const AGENT = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D2" targetNamespace="t">
  <bpmn:process id="KitAgent" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:adHocSubProcess id="Agent"><bpmn:extensionElements><zeebe:taskDefinition type="agent-worker" />
        <zeebe:ioMapping><zeebe:output source="=agent" target="agent" /></zeebe:ioMapping>
        <zeebe:adHoc outputCollection="toolCallResults" outputElement="=toolCallResult" /></bpmn:extensionElements>
      <bpmn:serviceTask id="ToolA"><bpmn:extensionElements><zeebe:taskDefinition type="tool-a" />
        <zeebe:ioMapping><zeebe:output source="=a" target="toolCallResult" /></zeebe:ioMapping></bpmn:extensionElements></bpmn:serviceTask>
      <bpmn:serviceTask id="ToolB"><bpmn:extensionElements><zeebe:taskDefinition type="tool-b" />
        <zeebe:ioMapping><zeebe:output source="=b" target="toolCallResult" /></zeebe:ioMapping></bpmn:extensionElements></bpmn:serviceTask>
    </bpmn:adHocSubProcess>
    <bpmn:exclusiveGateway id="Resolved" default="toPerson" />
    <bpmn:endEvent id="Answered" /><bpmn:userTask id="Person" />
    <bpmn:sequenceFlow id="a1" sourceRef="S" targetRef="Agent" /><bpmn:sequenceFlow id="a2" sourceRef="Agent" targetRef="Resolved" />
    <bpmn:sequenceFlow id="toAnswered" sourceRef="Resolved" targetRef="Answered"><bpmn:conditionExpression>=agent.resolved</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="toPerson" sourceRef="Resolved" targetRef="Person" />
  </bpmn:process></bpmn:definitions>`;

test('an AI agent whose tools finish at once completes and goes on once', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'KitAgent.bpmn'), AGENT);
  const s = (await makeServer({ dir })).server;
  const report = await runFeature(s, `Feature: KitAgent
  Scenario: two tools, then an answer
    Given @stub service:agent-worker with
      """javascript
      return (data.toolCallResults || []).length ? { agent: { resolved: true } } : { agent: {}, activateElements: ['ToolA', 'ToolB'] };
      """
      And @stub service:tool-a with
      """javascript
      return { a: 'found' };
      """
      And @stub service:tool-b with
      """javascript
      return { b: 'looked up' };
      """
      And user:tester @login
    When @start process:"KitAgent" as :o
    Then @check :o passed element:ToolA
      And @check :o passed element:ToolB
      And @check :o passed element:Answered
      And @check :o passed element:Person 0 times
`, 'KitAgent.feature');
  assert.ok(steps(report).every(x => x === 'passed'), steps(report).join('\n'));
  const [id] = report[0].elements[0].instances;
  const instance = await s.dataStore.findInstance({ id }, 'full');
  assert.equal(instance.status, 'end');
  assert.deepEqual(instance.data.toolCallResults, ['found', 'looked up']);
  await s.shutdown();
});

test('the flow into an error end event that cuts its sub-process short ran: end, not cancelled', async () => {
  const s = await server();
  const report = await runFeature(s, feature(500), 'KitOrder.feature');
  assert.equal(steps(report)[2], 'passed');
  const [id] = report[0].elements[0].instances;
  const items = (await s.dataStore.findInstance({ id }, 'full')).items;
  const status = elementId => items.filter(i => i.elementId === elementId).map(i => i.status).join(',');
  assert.equal(status('toNoStock'), 'end', 'taken');
  assert.equal(status('NoStock'), 'end');
  assert.equal(status('Reserve'), 'cancelled', 'the sub-process the error cut short');
  assert.equal(status('Backorder'), 'wait');
  await s.shutdown();
});
