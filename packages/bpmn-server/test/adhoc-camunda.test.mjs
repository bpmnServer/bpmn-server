// @features: ad-hoc-sub-process
// Camunda 8's ad hoc sub-processes: with a job of its own (an AI agent, zeebe:taskDefinition) the job runs first and
// only the elements its answer activates run, then the job again; with zeebe:adHoc activeElementsCollection, only the
// elements listed; outputCollection gathers each one's outputElement. Its boundary events end with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const model = (adHocExtensions, tools = ['toolA', 'toolB']) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"
    id="D" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Agent" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:adHocSubProcess id="Tools">
      <bpmn:extensionElements>${adHocExtensions}</bpmn:extensionElements>
      <bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing>
      ${tools.map(t => `<bpmn:serviceTask id="${t}"><bpmn:extensionElements><zeebe:taskDefinition type="${t}"/>
        <zeebe:ioMapping><zeebe:output source="=result" target="toolCallResult"/></zeebe:ioMapping></bpmn:extensionElements></bpmn:serviceTask>`).join('\n      ')}
    </bpmn:adHocSubProcess>
    <bpmn:boundaryEvent id="Failed" attachedToRef="Tools"><bpmn:outgoing>f3</bpmn:outgoing><bpmn:errorEventDefinition /></bpmn:boundaryEvent>
    <bpmn:userTask id="After"><bpmn:incoming>f2</bpmn:incoming></bpmn:userTask>
    <bpmn:endEvent id="FailedEnd"><bpmn:incoming>f3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Tools" /><bpmn:sequenceFlow id="f2" sourceRef="Tools" targetRef="After" />
    <bpmn:sequenceFlow id="f3" sourceRef="Failed" targetRef="FailedEnd" />
  </bpmn:process>
</bpmn:definitions>`;

async function run(xml, services, data = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'Agent.bpmn'), xml);
  const called = [];
  const provider = Object.fromEntries(Object.entries(services).map(([name, fn]) => [name, async (input) => { called.push(name); return fn(input); }]));
  const { server } = await makeServer({ dir, services: provider });
  const execution = await server.engine.start('Agent', data);
  const instance = execution.instance;
  await server.shutdown();
  return { instance, called, waiting: instance.items.filter(i => i.status === 'wait').map(i => i.elementId) };
}

test('a job of its own: the job first; nothing to activate, it completes and its boundary event ends with it', async () => {
  const xml = model('<zeebe:taskDefinition type="agent"/><zeebe:ioMapping><zeebe:output source="=agent" target="agent"/></zeebe:ioMapping>');
  const { instance, called, waiting } = await run(xml, { agent: () => ({ agent: { answer: 'done' } }), toolA: () => ({}), toolB: () => ({}) });
  assert.deepEqual(called, ['agent'], 'no tool ran');
  assert.deepEqual(waiting, ['After'], 'went on; the boundary event no longer waits');
  assert.deepEqual(instance.data.agent, { answer: 'done' });
});

test('the job activates a tool, then is asked again, and completes; the tool\'s output collected', async () => {
  const xml = model('<zeebe:taskDefinition type="agent"/><zeebe:adHoc outputCollection="toolCallResults" outputElement="={ name: &quot;A&quot;, content: toolCallResult }"/>');
  let round = 0;
  const { instance, called, waiting } = await run(xml, {
    agent: () => (++round === 1 ? { result: { activateElements: [{ elementId: 'toolA', variables: { query: 'q' } }] } } : { done: true }),
    toolA: () => ({ result: 'found' }), toolB: () => ({}),
  });
  assert.deepEqual(called, ['agent', 'toolA', 'agent']);
  assert.deepEqual(waiting, ['After']);
  assert.deepEqual(instance.data.toolCallResults, [{ name: 'A', content: 'found' }]);
});

test('activeElementsCollection: only the elements it lists', async () => {
  const xml = model('<zeebe:adHoc activeElementsCollection="=chosen"/>');
  const { called, waiting } = await run(xml, { toolA: () => ({}), toolB: () => ({}) }, { chosen: ['toolB'] });
  assert.deepEqual(called, ['toolB']);
  assert.deepEqual(waiting, ['After']);
});

test('without either, every activity runs, as before', async () => {
  const { called, waiting } = await run(model(''), { toolA: () => ({}), toolB: () => ({}) });
  assert.deepEqual(called.sort(), ['toolA', 'toolB']);
  assert.deepEqual(waiting, ['After']);
});
