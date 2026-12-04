// @features: camunda-compatibility
// A model made for Camunda 8 runs as written: who works on a user task (zeebe:assignmentDefinition), when it is due
// (zeebe:taskSchedule), its priority (zeebe:priorityDefinition), and a task's inputs and outputs (zeebe:ioMapping, their
// sources FEEL), read as their Camunda 7 counterparts are (elements/camunda8.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeServer } from './helpers.mjs';

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="d" targetNamespace="urn:test">
<bpmn:process id="contract" isExecutable="true">
  <bpmn:startEvent id="start" />
  <bpmn:serviceTask id="draft" name="Draft contract">
    <bpmn:extensionElements>
      <zeebe:taskDefinition type="contract-draft" />
      <zeebe:ioMapping>
        <zeebe:input source="=value * 2" target="doubled" />
        <zeebe:output source="=documentId" target="documentId" />
        <zeebe:output source="=pages + 1" target="pagesWithCover" />
      </zeebe:ioMapping>
    </bpmn:extensionElements>
  </bpmn:serviceTask>
  <bpmn:userTask id="legal" name="Legal review">
    <bpmn:extensionElements>
      <zeebe:userTask />
      <zeebe:assignmentDefinition candidateGroups="legal" candidateUsers="ada, grace" />
      <zeebe:taskSchedule dueDate="2030-01-31T17:00:00Z" />
      <zeebe:priorityDefinition priority="80" />
    </bpmn:extensionElements>
  </bpmn:userTask>
  <bpmn:userTask id="finance" name="Finance review">
    <bpmn:extensionElements>
      <zeebe:assignmentDefinition assignee="=owner" candidateGroups="=[&quot;finance&quot;, &quot;cfo&quot;]" />
    </bpmn:extensionElements>
  </bpmn:userTask>
  <bpmn:endEvent id="end" />
  <bpmn:sequenceFlow id="f1" sourceRef="start" targetRef="draft" />
  <bpmn:sequenceFlow id="f2" sourceRef="draft" targetRef="legal" />
  <bpmn:sequenceFlow id="f3" sourceRef="legal" targetRef="finance" />
  <bpmn:sequenceFlow id="f4" sourceRef="finance" targetRef="end" />
</bpmn:process></bpmn:definitions>`;

let server, dir, seen;
test.before(async () => {
  // the job type is the service's name (Tasks.ts, jobType): it sees its inputs, and answers the job's result
  ({ server, dir } = await makeServer({ services: { 'contract-draft': async (input) => { seen = input; return { documentId: 'DOC-8', pages: 3 }; } } }));
  fs.writeFileSync(`${dir}contract-c8.bpmn`, MODEL);
  await server.definitions.rebuild();
});
test.after(async () => { await server?.shutdown?.(); });

test('zeebe:ioMapping: an input from the data (FEEL), outputs from the job\'s result by name', async () => {
  const { instance } = await server.engine.start('contract-c8', { value: 60000, owner: 'joan' });
  assert.equal(seen?.doubled, 120000, 'the input =value * 2, given to the service');
  assert.equal(instance.data.documentId, 'DOC-8', 'the output =documentId, from the service\'s answer');
  assert.equal(instance.data.pagesWithCover, 4, 'an output computed from it');
});

test('zeebe:assignmentDefinition, taskSchedule and priorityDefinition: who works on a task, when it is due, its priority', async () => {
  const { instance } = await server.engine.start('contract-c8', { value: 1, owner: 'joan' });
  const legal = instance.items.find(i => i.elementId === 'legal');
  assert.equal(legal.status, 'wait');
  assert.deepEqual([].concat(legal.candidateGroups), ['legal'], 'its candidate groups');
  assert.deepEqual([].concat(legal.candidateUsers).map(u => String(u).trim()), ['ada', 'grace'], 'its candidate users');
  assert.equal(new Date(legal.dueDate).toISOString(), '2030-01-31T17:00:00.000Z', 'its due date');
  assert.equal(Number(legal.priority), 80, 'its priority');

  // the next: FEEL values, an assignee from the data and a list of groups
  const after = await server.engine.invoke({ 'items.id': legal.id }, {});
  const finance = after.instance.items.find(i => i.elementId === 'finance');
  assert.equal(finance.assignee, 'joan', 'assignee =owner');
  assert.deepEqual([].concat(finance.candidateGroups), ['finance', 'cfo'], 'candidateGroups as a FEEL list');
});
