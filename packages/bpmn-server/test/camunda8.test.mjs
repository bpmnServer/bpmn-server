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

test('zeebe:ioMapping: an input from the data (FEEL), outputs from the job\'s result by name @spec:zeebe-io-mapping', async () => {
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

// Camunda 8's script task: a FEEL expression, its result in a variable (zeebe:script). BPMN Kit's Expense Report Approval
// totals its lines so, and its Four-Eyes Change Review counts the revisions; both went the wrong way before.
const SCRIPT = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="d2" targetNamespace="urn:test">
<bpmn:process id="expenses" isExecutable="true">
  <bpmn:startEvent id="start" />
  <bpmn:scriptTask id="total" name="Total the report">
    <bpmn:extensionElements><zeebe:script expression="=sum(for line in expenses return line.amount)" resultVariable="total" /></bpmn:extensionElements>
  </bpmn:scriptTask>
  <bpmn:scriptTask id="count" name="Count a revision">
    <bpmn:extensionElements><zeebe:script expression="=if revisions = null then 1 else revisions + 1" resultVariable="revisions" /></bpmn:extensionElements>
  </bpmn:scriptTask>
  <bpmn:exclusiveGateway id="small" default="toReview" />
  <bpmn:userTask id="review" name="Review" />
  <bpmn:endEvent id="paid" />
  <bpmn:endEvent id="reviewed" />
  <bpmn:sequenceFlow id="f1" sourceRef="start" targetRef="total" />
  <bpmn:sequenceFlow id="f2" sourceRef="total" targetRef="count" />
  <bpmn:sequenceFlow id="f3" sourceRef="count" targetRef="small" />
  <bpmn:sequenceFlow id="toPay" sourceRef="small" targetRef="paid"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">=total &lt;= 100</bpmn:conditionExpression></bpmn:sequenceFlow>
  <bpmn:sequenceFlow id="toReview" sourceRef="small" targetRef="review" />
  <bpmn:sequenceFlow id="f4" sourceRef="review" targetRef="reviewed" />
</bpmn:process></bpmn:definitions>`;

test('zeebe:script: a script task\'s FEEL expression, its result in resultVariable, which the next condition reads', async () => {
  fs.writeFileSync(`${dir}expenses-c8.bpmn`, SCRIPT);
  await server.definitions.rebuild();
  const small = (await server.engine.start('expenses-c8', { expenses: [{ amount: 30 }, { amount: 15.5 }] })).instance;
  assert.equal(small.data.total, 45.5, 'the lines totalled');
  assert.equal(small.data.revisions, 1, 'a variable not set yet: null in FEEL');
  assert.equal(small.status, 'end', 'under 100: paid, with no review');
  assert.ok(small.items.some(i => i.elementId === 'paid'));
  const large = (await server.engine.start('expenses-c8', { expenses: [{ amount: 600 }, { amount: 40 }], revisions: 2 })).instance;
  assert.equal(large.data.total, 640);
  assert.equal(large.data.revisions, 3, 'one more');
  assert.ok(large.items.some(i => i.elementId === 'review' && i.status === 'wait'), 'over 100: reviewed');
});

// Camunda 8's business rule task (zeebe:calledDecision): the decision by its id, its result as Camunda 8 shapes it (one
// output, its value; several, an object), and a job type with dots (io.camunda.agenticai:aiagent:1) as one service's name.
// BPMN Kit's Customer KYC Onboarding routes on riskTier so, and its AI templates name the agent's job so.
const DMN = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="tiers" name="Tiers" namespace="urn:test">
  <decision id="risk-tier" name="Risk tier">
    <decisionTable id="t1" hitPolicy="FIRST">
      <input id="i1" label="Hits"><inputExpression id="e1" typeRef="number"><text>hits</text></inputExpression></input>
      <output id="o1" label="Tier" name="tier" typeRef="string"/>
      <rule id="r1"><inputEntry id="u1"><text>&gt; 0</text></inputEntry><outputEntry id="v1"><text>"high"</text></outputEntry></rule>
      <rule id="r2"><inputEntry id="u2"><text>-</text></inputEntry><outputEntry id="v2"><text>"low"</text></outputEntry></rule>
    </decisionTable>
  </decision>
  <decision id="terms" name="Terms">
    <decisionTable id="t2" hitPolicy="FIRST">
      <input id="i2" label="Rating"><inputExpression id="e2" typeRef="string"><text>rating</text></inputExpression></input>
      <output id="o2" name="decision" typeRef="string"/><output id="o3" name="termsDays" typeRef="number"/>
      <rule id="r3"><inputEntry id="u3"><text>-</text></inputEntry><outputEntry id="v3"><text>"approve"</text></outputEntry><outputEntry id="v4"><text>30</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
const DECIDE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="d3" targetNamespace="urn:test">
<bpmn:process id="kyc" isExecutable="true">
  <bpmn:startEvent id="start" />
  <bpmn:businessRuleTask id="tier"><bpmn:extensionElements><zeebe:calledDecision decisionId="risk-tier" resultVariable="riskTier" /></bpmn:extensionElements></bpmn:businessRuleTask>
  <bpmn:businessRuleTask id="terms"><bpmn:extensionElements><zeebe:calledDecision decisionId="terms" resultVariable="credit" /></bpmn:extensionElements></bpmn:businessRuleTask>
  <bpmn:serviceTask id="agent"><bpmn:extensionElements><zeebe:taskDefinition type="io.camunda.agenticai:aiagent:1" /><zeebe:ioMapping><zeebe:output source="=agentSaid" target="agentSaid" /></zeebe:ioMapping></bpmn:extensionElements></bpmn:serviceTask>
  <bpmn:endEvent id="end" />
  <bpmn:sequenceFlow id="f1" sourceRef="start" targetRef="tier" />
  <bpmn:sequenceFlow id="f2" sourceRef="tier" targetRef="terms" />
  <bpmn:sequenceFlow id="f3" sourceRef="terms" targetRef="agent" />
  <bpmn:sequenceFlow id="f4" sourceRef="agent" targetRef="end" />
</bpmn:process></bpmn:definitions>`;

test('zeebe:calledDecision: the decision by its id, its result as Camunda 8 shapes it; a job type with dots, one service', async () => {
  const { server: s2, dir: d2 } = await makeServer({ services: { 'io.camunda.agenticai:aiagent:1': async () => ({ agentSaid: 'done' }) } });
  try {
    fs.writeFileSync(`${d2}tiers.dmn.xml`, DMN);
    fs.writeFileSync(`${d2}kyc-c8.bpmn`, DECIDE);
    await s2.definitions.rebuild();
    const low = (await s2.engine.start('kyc-c8', { hits: 0, rating: 'B' })).instance;
    assert.equal(low.data.riskTier, 'low', 'one output: its value');
    assert.deepEqual(low.data.credit, { decision: 'approve', termsDays: 30 }, 'several outputs: an object');
    assert.equal(low.data.agentSaid, 'done', 'the service named io.camunda.agenticai:aiagent:1 answered');
    assert.equal((await s2.engine.start('kyc-c8', { hits: 2, rating: 'B' })).instance.data.riskTier, 'high');
  } finally { await s2?.shutdown?.(); }
});
