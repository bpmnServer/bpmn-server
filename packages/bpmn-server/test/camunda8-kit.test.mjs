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
  assert.deepEqual(steps(report), ['passed', 'passed', 'passed'], steps(report).join('\n'));
  await s.shutdown();
});

test('the flow into an error end event that cuts its sub-process short ran: end, not cancelled', async () => {
  const s = await server();
  const report = await runFeature(s, feature(500), 'KitOrder.feature');
  assert.equal(steps(report)[1], 'passed');
  const [id] = report[0].elements[0].instances;
  const items = (await s.dataStore.findInstance({ id }, 'full')).items;
  const status = elementId => items.filter(i => i.elementId === elementId).map(i => i.status).join(',');
  assert.equal(status('toNoStock'), 'end', 'taken');
  assert.equal(status('NoStock'), 'end');
  assert.equal(status('Reserve'), 'cancelled', 'the sub-process the error cut short');
  assert.equal(status('Backorder'), 'wait');
  await s.shutdown();
});
