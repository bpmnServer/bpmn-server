// Specs (docs/specs.yaml), verified: the engine-semantics review's round 2 probes, kept as tests. Each title names
// its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen). A spec still a decision
// for the product owner is a todo: it runs, and fails without failing the suite, until it is decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const head = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">`;
const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const script = (id, code) => `<bpmn:scriptTask id="${id}" scriptFormat="JavaScript"><bpmn:script>${code}</bpmn:script></bpmn:scriptTask>`;

function folder(models) {
  const dir = definitionsFolder();
  for (const [name, body] of Object.entries(models)) fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  return dir;
}
async function run(name, body, data = {}, services = {}, more = {}) {
  const dir = folder({ [name]: body, ...more });
  const { server, store } = await makeServer({ dir, services });
  const execution = await server.engine.start(name, data);
  return { server, store, dir, execution, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => `${inst.status}: ` + inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
const waiting = (inst, id) => items(inst, id).filter(i => i.status === 'wait');

// =============================================================================================== 1: moving on twice
const child = (name, body) => `<bpmn:process id="${name}" isExecutable="true"><bpmn:startEvent id="CS" />${body}<bpmn:endEvent id="CE" /></bpmn:process>`;

test('Q1 a call activity whose called case ends at once (scripts only): the call ends once, After once @spec:call-ends-at-once @never:call-ends-at-once', async () => {
  const { server, id } = await run('Q1', `<bpmn:process id="Q1" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="Q1child" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}</bpmn:process>`, {}, {},
    { Q1child: child('Q1child', `${script('W', 'data.worked = (data.worked||0) + 1;')}${flow('c1', 'CS', 'W')}${flow('c2', 'W', 'CE')}`) });
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Call'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  const children = await server.dataStore.findInstances({ parentItemId: items(inst, 'Call')[0].id }, 'full');
  assert.equal(children.length, 1, 'one called case');
  assert.equal(children[0].status, 'end');
  await server.shutdown();
});

test('Q2 a call activity whose called case is one service task: After once, the service called once @spec:call-ends-at-once @never:call-ends-at-once', async () => {
  let calls = 0;
  const { server, id } = await run('Q2', `<bpmn:process id="Q2" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="Q2child" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}</bpmn:process>`, {}, { work: async () => { calls++; return { done: true }; } },
    { Q2child: child('Q2child', `<bpmn:serviceTask id="W" implementation="work" />${flow('c1', 'CS', 'W')}${flow('c2', 'W', 'CE')}`) });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(calls, 1);
  await server.shutdown();
});

const miSub = (seq, body) => `<bpmn:subProcess id="Sub"><bpmn:multiInstanceLoopCharacteristics ${seq ? 'isSequential="true" ' : ''}camunda:collection="\${data.list}" camunda:elementVariable="x" />
      <bpmn:startEvent id="SS" />${body}<bpmn:endEvent id="SE" /></bpmn:subProcess>`;

test('Q3 a sequential multi-instance sub-process of scripts only: three rounds, After once @spec:mi-sequential-subprocess @never:mi-sequential-subprocess', async () => {
  const { server, id } = await run('Q3', `<bpmn:process id="Q3" isExecutable="true">
    <bpmn:startEvent id="S" />${miSub(true, `${script('W', 'data.n = (data.n||0) + 1;')}${flow('s1', 'SS', 'W')}${flow('s2', 'W', 'SE')}`)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}</bpmn:process>`, { list: [1, 2, 3] });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'W').length, 3, summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q4 a parallel multi-instance sub-process of scripts only: three rounds, After once @spec:mi-parallel-subprocess @never:mi-parallel-subprocess', async () => {
  const { server, id } = await run('Q4', `<bpmn:process id="Q4" isExecutable="true">
    <bpmn:startEvent id="S" />${miSub(false, `${script('W', 'data.n = 1;')}${flow('s1', 'SS', 'W')}${flow('s2', 'W', 'SE')}`)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}</bpmn:process>`, { list: [1, 2, 3] });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'W').length, 3, summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q5 a parallel multi-instance service task: called once a round, After once @spec:mi-parallel-service @never:mi-parallel-service', async () => {
  const seen = [];
  const { server, id } = await run('Q5', `<bpmn:process id="Q5" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:serviceTask id="W" implementation="work"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.list}" camunda:elementVariable="x" /></bpmn:serviceTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}</bpmn:process>`, { list: ['a', 'b', 'c'] },
    { work: async (input, context) => { seen.push(context.item?.data?.x ?? context.item?.vars?.x ?? '?'); return {}; } });
  const inst = await stored(server, id);
  assert.equal(seen.length, 3, `calls: ${seen.join(',')}`);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q6 a standard loop on a script, ended by its condition: three rounds, After once @spec:loop-condition @never:loop-condition', async () => {
  const { server, id } = await run('Q6', `<bpmn:process id="Q6" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:scriptTask id="W" scriptFormat="JavaScript"><bpmn:standardLoopCharacteristics><bpmn:loopCondition>\${data.n &lt; 3}</bpmn:loopCondition></bpmn:standardLoopCharacteristics><bpmn:script>data.n = (data.n||0) + 1;</bpmn:script></bpmn:scriptTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'W')}${flow('f2', 'W', 'After')}</bpmn:process>`, {});
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(inst.data.n, 3, summary(inst));
  await server.shutdown();
});

test('Q7 a non-interrupting message event sub-process of scripts only: it runs once, the main flow waits on @spec:event-subprocess-noninterrupting-automatic @never:event-subprocess-noninterrupting-automatic', async () => {
  const { server, id } = await run('Q7', `<bpmn:message id="M" name="q7" />
  <bpmn:process id="Q7" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="After" />
    <bpmn:subProcess id="Ev" triggeredByEvent="true">
      <bpmn:startEvent id="ES" isInterrupting="false"><bpmn:messageEventDefinition messageRef="M" /></bpmn:startEvent>
      ${script('EW', 'data.handled = (data.handled||0) + 1;')}<bpmn:endEvent id="EE" />${flow('e1', 'ES', 'EW')}${flow('e2', 'EW', 'EE')}
    </bpmn:subProcess>
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`);
  await server.engine.throwMessage('q7', {}, { id });
  let inst = await stored(server, id);
  assert.equal(inst.data.handled, 1, summary(inst));
  assert.equal(waiting(inst, 'A').length, 1, summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q8 a sub-process whose two parallel branches are scripts to a join: After once @spec:sub-join-automatic @never:sub-join-automatic', async () => {
  const { server, id } = await run('Q8', `<bpmn:process id="Q8" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:parallelGateway id="G" />${script('A', 'data.a = 1;')}${script('B', 'data.b = 1;')}<bpmn:parallelGateway id="J" /><bpmn:endEvent id="SE" />
      ${flow('s1', 'SS', 'G')}${flow('s2', 'G', 'A')}${flow('s3', 'G', 'B')}${flow('s4', 'A', 'J')}${flow('s5', 'B', 'J')}${flow('s6', 'J', 'SE')}</bpmn:subProcess>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}</bpmn:process>`);
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Sub'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(items(inst, 'SE').length, 1, summary(inst));
  await server.shutdown();
});

test('Q9 a sub-process in a sub-process, scripts only: After once @spec:sub-nested-automatic @never:sub-nested-automatic', async () => {
  const { server, id } = await run('Q9', `<bpmn:process id="Q9" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Outer"><bpmn:startEvent id="OS" />
      <bpmn:subProcess id="Inner"><bpmn:startEvent id="IS" />${script('W', 'data.w = 1;')}<bpmn:endEvent id="IE" />${flow('i1', 'IS', 'W')}${flow('i2', 'W', 'IE')}</bpmn:subProcess>
      <bpmn:endEvent id="OE" />${flow('o1', 'OS', 'Inner')}${flow('o2', 'Inner', 'OE')}</bpmn:subProcess>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'Outer')}${flow('f2', 'Outer', 'After')}</bpmn:process>`);
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Outer'), 'end', summary(inst));
  assert.equal(st(inst, 'Inner'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q10 an ad hoc sub-process (no job) whose activities are services: each once, After once @spec:adhoc-services-once @never:adhoc-services-once', async () => {
  let calls = 0;
  const { server, id } = await run('Q10', `<bpmn:process id="Q10" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:adHocSubProcess id="Ad"><bpmn:serviceTask id="T1" implementation="work" /><bpmn:serviceTask id="T2" implementation="work" /></bpmn:adHocSubProcess>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'Ad')}${flow('f2', 'Ad', 'After')}</bpmn:process>`, {}, { work: async () => { calls++; return {}; } });
  const inst = await stored(server, id);
  assert.equal(calls, 2);
  assert.equal(st(inst, 'Ad'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// =============================================================================================== 2: two at once
test('Q11 the same task completed twice at once: one completes it, Next once @spec:complete-twice-at-once @never:complete-twice-at-once', async () => {
  const { server, id } = await run('Q11', `<bpmn:process id="Q11" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:userTask id="Next" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'Next')}</bpmn:process>`);
  const results = await Promise.allSettled([
    server.engine.invoke({ id, 'items.elementId': 'A' }, { by: 'one' }),
    server.engine.invoke({ id, 'items.elementId': 'A' }, { by: 'two' }),
  ]);
  const inst = await stored(server, id);
  assert.equal(items(inst, 'Next').length, 1, `${summary(inst)} | ${results.map(r => r.status + (r.reason ? ': ' + r.reason.message : '')).join(' ; ')}`);
  assert.equal(st(inst, 'A'), 'end', summary(inst));
  await server.shutdown();
});

test('Q12 two parallel tasks completed at once: the join fires once, both values kept @spec:parallel-complete-at-once @never:parallel-complete-at-once', async () => {
  const { server, id } = await run('Q12', `<bpmn:process id="Q12" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:parallelGateway id="J" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'A')}${flow('f3', 'G', 'B')}${flow('f4', 'A', 'J')}${flow('f5', 'B', 'J')}${flow('f6', 'J', 'After')}</bpmn:process>`);
  const results = await Promise.allSettled([
    server.engine.invoke({ id, 'items.elementId': 'A' }, { a: 1 }),
    server.engine.invoke({ id, 'items.elementId': 'B' }, { b: 2 }),
  ]);
  const inst = await stored(server, id);
  const why = `${summary(inst)} | ${results.map(r => r.status + (r.reason ? ': ' + r.reason.message : '')).join(' ; ')}`;
  assert.equal(st(inst, 'A'), 'end', why);
  assert.equal(st(inst, 'B'), 'end', why);
  assert.equal(items(inst, 'After').length, 1, why);
  assert.deepEqual([inst.data.a, inst.data.b], [1, 2], why);
  await server.shutdown();
});

test('Q13 a message thrown twice at once to one waiting catch: caught once, Next once @spec:message-twice-at-once @never:message-twice-at-once', async () => {
  const { server, id } = await run('Q13', `<bpmn:message id="M" name="q13" />
  <bpmn:process id="Q13" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="C"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'C')}${flow('f2', 'C', 'Next')}</bpmn:process>`);
  await Promise.allSettled([server.engine.throwMessage('q13', { n: 1 }, { id }), server.engine.throwMessage('q13', { n: 2 }, { id })]);
  const inst = await stored(server, id);
  assert.equal(items(inst, 'C').length, 1, summary(inst));
  assert.equal(items(inst, 'Next').length, 1, summary(inst));
  await server.shutdown();
});

// =============================================================================================== 3: read back
async function restarted(name, body, data, before) {
  const dir = folder({ [name]: body });
  const first = await makeServer({ dir });
  const { id } = await first.server.engine.start(name, data);
  await before?.(first.server, id);
  await first.server.shutdown();
  const { server } = await makeServer({ dir, store: first.store });
  return { server, id };
}

test('Q14 a sequential multi-instance task, one round done, read back: the other two, then After once @spec:readback-mi', async () => {
  const { server, id } = await restarted('Q14', `<bpmn:process id="Q14" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A"><bpmn:multiInstanceLoopCharacteristics isSequential="true" camunda:collection="\${data.list}" camunda:elementVariable="x" /></bpmn:userTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`, { list: [1, 2, 3] },
    (s, id) => s.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, {}));
  for (let i = 0; i < 2; i++) await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, {});
  const inst = await stored(server, id);
  assert.equal(items(inst, 'A').filter(i => i.status === 'end').length, 3, summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q15 a parallel multi-instance task, one round done, read back: After once, after the last @spec:readback-mi', async () => {
  const { server, id } = await restarted('Q15', `<bpmn:process id="Q15" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.list}" camunda:elementVariable="x" /></bpmn:userTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`, { list: [1, 2, 3] },
    async (s, id) => s.engine.invoke({ id, 'items.id': waiting(await stored(s, id), 'A')[0].id }, {}));
  await server.engine.invoke({ id, 'items.id': waiting(await stored(server, id), 'A')[0].id }, {});
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'not before the last: ' + summary(inst));
  await server.engine.invoke({ id, 'items.id': waiting(await stored(server, id), 'A')[0].id }, {});
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q16 a standard loop on a user task, mid-loop, read back: ends by its condition, After once @spec:readback-loop', async () => {
  const { server, id } = await restarted('Q16', `<bpmn:process id="Q16" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A"><bpmn:standardLoopCharacteristics><bpmn:loopCondition>\${data.again == true}</bpmn:loopCondition></bpmn:standardLoopCharacteristics></bpmn:userTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`, { again: true },
    (s, id) => s.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { again: true }));
  await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { again: false });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(waiting(inst, 'A').length, 0, summary(inst));
  await server.shutdown();
});

test('Q17 two levels of sub-process, read back with the inner task waiting: After once @spec:readback-inside-subprocess', async () => {
  const { server, id } = await restarted('Q17', `<bpmn:process id="Q17" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Outer"><bpmn:startEvent id="OS" />
      <bpmn:subProcess id="Inner"><bpmn:startEvent id="IS" /><bpmn:userTask id="W" /><bpmn:endEvent id="IE" />${flow('i1', 'IS', 'W')}${flow('i2', 'W', 'IE')}</bpmn:subProcess>
      <bpmn:userTask id="OW" /><bpmn:endEvent id="OE" />${flow('o1', 'OS', 'Inner')}${flow('o2', 'Inner', 'OW')}${flow('o3', 'OW', 'OE')}</bpmn:subProcess>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'Outer')}${flow('f2', 'Outer', 'After')}</bpmn:process>`, {});
  await server.engine.invoke({ id, 'items.elementId': 'W' }, {});
  await server.engine.invoke({ id, 'items.elementId': 'OW' }, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Inner'), 'end', summary(inst));
  assert.equal(st(inst, 'Outer'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q18 a boundary timer fired after the case was read back: the task cancelled, out once @spec:readback-boundary-timer', async () => {
  const { server, id } = await restarted('Q18', `<bpmn:process id="Q18" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:boundaryEvent id="T" attachedToRef="A"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="Late" /><bpmn:userTask id="Next" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'Next')}${flow('f3', 'T', 'Late')}</bpmn:process>`, {});
  await server.engine.invoke({ id, 'items.elementId': 'T' }, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  assert.equal(items(inst, 'Late').length, 1, summary(inst));
  assert.equal(items(inst, 'Next').length, 0, summary(inst));
  await server.shutdown();
});

test('Q19 data set inside a sub-process survives a read back; After sees it @spec:subprocess-data-readback', async () => {
  const { server, id } = await restarted('Q19', `<bpmn:process id="Q19" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'B')}${flow('s3', 'B', 'SE')}</bpmn:subProcess>
    <bpmn:exclusiveGateway id="G" default="no" /><bpmn:userTask id="Yes" /><bpmn:userTask id="No" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'G')}${flow('yes', 'G', 'Yes', '${data.fromA == 7}')}${flow('no', 'G', 'No')}</bpmn:process>`, {},
    (s, id) => s.engine.invoke({ id, 'items.elementId': 'A' }, { fromA: 7 }));
  await server.engine.invoke({ id, 'items.elementId': 'B' }, {});
  const inst = await stored(server, id);
  assert.equal(items(inst, 'Yes').length, 1, summary(inst) + ' data ' + JSON.stringify(inst.data));
  await server.shutdown();
});

// =============================================================================================== 4: messages, signals
const waitsFor = (name, msg) => `<bpmn:message id="M" name="${msg}" />
  <bpmn:process id="${name}" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="C"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'C')}${flow('f2', 'C', 'Next')}</bpmn:process>`;

test('Q20 two cases wait for one message; thrown to one (its id): only that one moves @spec:message-by-id @never:message-by-id', async () => {
  const dir = folder({ Q20: waitsFor('Q20', 'q20') });
  const { server } = await makeServer({ dir });
  const one = (await server.engine.start('Q20', {})).id, two = (await server.engine.start('Q20', {})).id;
  await server.engine.throwMessage('q20', {}, { id: two });
  assert.equal(items(await stored(server, one), 'Next').length, 0, 'the other case waits on');
  assert.equal(items(await stored(server, two), 'Next').length, 1);
  await server.shutdown();
});

test('Q20b two cases wait for one message; thrown with no correlation: one case moves, not both @spec:message-uncorrelated-one @never:message-uncorrelated-one', async () => {
  const dir = folder({ Q20b: waitsFor('Q20b', 'q20b') });
  const { server } = await makeServer({ dir });
  const ids = [(await server.engine.start('Q20b', {})).id, (await server.engine.start('Q20b', {})).id];
  await server.engine.throwMessage('q20b', {}, {});
  const moved = [];
  for (const id of ids) moved.push(items(await stored(server, id), 'Next').length);
  assert.equal(moved.reduce((a, b) => a + b, 0), 1, `moved: ${moved.join(',')} (a message is for one receiver; a signal for all)`);
  await server.shutdown();
});

test('Q21 a message start event: the message starts a case, with its data @spec:message-start', async () => {
  const dir = folder({ Q21: `<bpmn:message id="M" name="q21" /><bpmn:process id="Q21" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:messageEventDefinition messageRef="M" /></bpmn:startEvent><bpmn:userTask id="A" />${flow('f1', 'S', 'A')}</bpmn:process>` });
  const { server } = await makeServer({ dir });
  const ex = await server.engine.throwMessage('q21', { order: 'O-1' }, {});
  assert.ok(ex?.id, 'a case started');
  const inst = await stored(server, ex.id);
  assert.equal(inst.data.order, 'O-1');
  assert.equal(waiting(inst, 'A').length, 1, summary(inst));
  await server.shutdown();
});

test('Q22 a message for a case not yet waiting for it: nothing changes in the case (no catch is started early) @spec:message-not-buffered @never:message-not-buffered', async () => {
  const { server, id } = await run('Q22', `<bpmn:message id="M" name="q22" />
  <bpmn:process id="Q22" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="First" /><bpmn:intermediateCatchEvent id="C"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'First')}${flow('f2', 'First', 'C')}${flow('f3', 'C', 'Next')}</bpmn:process>`);
  await server.engine.throwMessage('q22', { early: true }, { id }).catch(() => null);
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'First').length, 1, summary(inst));
  assert.equal(items(inst, 'C').length, 0, summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'First' }, {});
  inst = await stored(server, id);
  assert.equal(waiting(inst, 'C').length, 1, 'it waits for the message now: ' + summary(inst));
  await server.shutdown();
});

test('Q23 a signal received by every case waiting for it @spec:signal-all', async () => {
  const dir = folder({ Q23: `<bpmn:signal id="Sg" name="q23" /><bpmn:process id="Q23" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:intermediateCatchEvent id="C"><bpmn:signalEventDefinition signalRef="Sg" /></bpmn:intermediateCatchEvent><bpmn:userTask id="Next" />
    ${flow('f1', 'S', 'C')}${flow('f2', 'C', 'Next')}</bpmn:process>` });
  const { server } = await makeServer({ dir });
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await server.engine.start('Q23', {})).id);
  await server.engine.throwSignal('q23', {}, {});
  for (const id of ids) assert.equal(items(await stored(server, id), 'Next').length, 1, id);
  await server.shutdown();
});

test('Q24 a message caught beside a waiting task, thrown twice: caught once @spec:message-twice-at-once @never:message-twice-at-once', async () => {
  const { server, id } = await run('Q24', `<bpmn:message id="M" name="q24" />
  <bpmn:process id="Q24" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="G" /><bpmn:userTask id="A" /><bpmn:intermediateCatchEvent id="C"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent><bpmn:userTask id="Got" />
    ${flow('f1', 'S', 'G')}${flow('f2', 'G', 'A')}${flow('f3', 'G', 'C')}${flow('f4', 'C', 'Got')}</bpmn:process>`);
  await server.engine.throwMessage('q24', {}, { id });
  await server.engine.throwMessage('q24', {}, { id }).catch(() => null);
  const inst = await stored(server, id);
  assert.equal(items(inst, 'Got').length, 1, summary(inst));
  assert.equal(waiting(inst, 'A').length, 1, summary(inst));
  await server.shutdown();
});

// =============================================================================================== 5: data scope
test('Q25 a parallel multi-instance task: each round has its own element, the case\'s data not overwritten by it @spec:mi-element-own @never:mi-element-own', async () => {
  const { server, id } = await run('Q25', `<bpmn:process id="Q25" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.list}" camunda:elementVariable="who" /></bpmn:userTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`, { list: ['ann', 'bob'], who: 'case' });
  const inst = await stored(server, id);
  const rounds = waiting(inst, 'A');
  assert.equal(rounds.length, 2, summary(inst));
  const whos = rounds.map(r => inst.data.A?.[r.itemKey]?.who ?? null);
  assert.deepEqual([...whos].sort(), ['ann', 'bob'], `rounds' data: ${JSON.stringify(inst.data)}`);
  assert.equal(inst.data.who, 'case', 'the case\'s own value: ' + JSON.stringify(inst.data));
  await server.shutdown();
});

test('Q26 a call activity: its input parameter reaches the called case; its output parameter comes back @spec:call-io', async () => {
  const { server, id } = await run('Q26', `<bpmn:process id="Q26" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:callActivity id="Call" calledElement="Q26child"><bpmn:extensionElements><camunda:inputOutput>
        <camunda:inputParameter name="subject">\$data.amount</camunda:inputParameter>
        <camunda:outputParameter name="answer">\$output.doubled</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:callActivity>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}</bpmn:process>`, { amount: 21 }, {},
    { Q26child: child('Q26child', `${script('W', 'data.doubled = data.subject * 2;')}${flow('c1', 'CS', 'W')}${flow('c2', 'W', 'CE')}`) });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(inst.data.answer, 42, JSON.stringify(inst.data));
  assert.equal(inst.data.doubled, undefined, 'only what the output parameters say comes back');
  await server.shutdown();
});

test('Q27 a parallel multi-instance sub-process: each round\'s data its own, after a read back @spec:mi-element-own @never:mi-element-own', async () => {
  const { server, id } = await restarted('Q27', `<bpmn:process id="Q27" isExecutable="true">
    <bpmn:startEvent id="S" />${miSub(false, `<bpmn:userTask id="W" />${flow('s1', 'SS', 'W')}${flow('s2', 'W', 'SE')}`)}<bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}</bpmn:process>`, { list: ['p', 'q'] });
  let inst = await stored(server, id);
  const rounds = waiting(inst, 'W');
  assert.equal(rounds.length, 2, summary(inst));
  for (const r of rounds) await server.engine.invoke({ id, 'items.id': r.id }, {});
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q28 a sequential multi-instance task: the element of the round being worked is that round\'s @spec:mi-element-own @never:mi-element-own', async () => {
  const { server, id } = await run('Q28', `<bpmn:process id="Q28" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A"><bpmn:multiInstanceLoopCharacteristics isSequential="true" camunda:collection="\${data.list}" camunda:elementVariable="who" /></bpmn:userTask>
    <bpmn:userTask id="After" />${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}</bpmn:process>`, { list: ['ann', 'bob'] });
  const seen = [];
  for (let i = 0; i < 2; i++) {
    const inst = await stored(server, id);
    const r = waiting(inst, 'A')[0];
    seen.push(inst.data.A?.[r.itemKey]?.who ?? null);
    await server.engine.invoke({ id, 'items.id': r.id }, {});
  }
  assert.deepEqual(seen, ['ann', 'bob']);
  await server.shutdown();
});

// =============================================================================================== 6: joins around loops
// (a rework loop back before a parallel split goes through an exclusive merge: a parallel gateway waits for a token on
// every flow in, spec parallel-join-every-flow, so one that a loop also enters would wait for it on the first pass)
test('Q29 an exclusive merge in one parallel branch that a loop also reaches: the other branch\'s task is not cancelled @spec:exclusive-merge-pass-through @never:exclusive-merge-pass-through', async () => {
  const { server, id } = await run('Q29', `<bpmn:process id="Q29" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Again" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Call" />
    <bpmn:exclusiveGateway id="Kind" default="toAuto" />${script('Auto', 'data.ok = true;')}<bpmn:userTask id="Review" /><bpmn:exclusiveGateway id="Merge" />
    <bpmn:parallelGateway id="Join" /><bpmn:exclusiveGateway id="Good" default="toFix" /><bpmn:userTask id="Fix" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Again')}${flow('f0', 'Again', 'Split')}${flow('f2', 'Split', 'Call')}${flow('f3', 'Split', 'Kind')}
    ${flow('toReview', 'Kind', 'Review', '${data.critical == true}')}${flow('toAuto', 'Kind', 'Auto')}${flow('f6', 'Auto', 'Merge')}${flow('f7', 'Review', 'Merge')}
    ${flow('f8', 'Merge', 'Join')}${flow('f9', 'Call', 'Join')}${flow('f10', 'Join', 'Good')}${flow('toEnd', 'Good', 'E', '${data.bankOk == true}')}${flow('toFix', 'Good', 'Fix')}${flow('f13', 'Fix', 'Again')}
  </bpmn:process>`, { critical: false });
  const inst = await stored(server, id);
  assert.equal(waiting(inst, 'Call').length, 1, summary(inst));
  await server.shutdown();
});

test('Q30 a parallel split and join inside a rework loop: each pass joins once, After once @spec:parallel-in-loop @never:parallel-in-loop', async () => {
  const { server, id } = await run('Q30', `<bpmn:process id="Q30" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="M" /><bpmn:parallelGateway id="G" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:parallelGateway id="J" />
    <bpmn:exclusiveGateway id="Ok" default="again" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'M')}${flow('f0', 'M', 'G')}${flow('f2', 'G', 'A')}${flow('f3', 'G', 'B')}${flow('f4', 'A', 'J')}${flow('f5', 'B', 'J')}${flow('f6', 'J', 'Ok')}
    ${flow('done', 'Ok', 'After', '${data.ok == true}')}${flow('again', 'Ok', 'M')}</bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { ok: false });
  await server.engine.invoke({ id, 'items.elementId': 'B', 'items.status': 'wait' }, { ok: false });
  let inst = await stored(server, id);
  assert.equal(waiting(inst, 'A').length + waiting(inst, 'B').length, 2, 'the second pass: ' + summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, { ok: true });
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, 'not before B: ' + summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'B', 'items.status': 'wait' }, { ok: true });
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

test('Q31 an exclusive merge of two exclusive branches, then a loop back before the split: each pass once @spec:exclusive-merge-loop @never:exclusive-merge-loop', async () => {
  const { server, id } = await run('Q31', `<bpmn:process id="Q31" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Pick" default="toB" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:exclusiveGateway id="M" />
    <bpmn:userTask id="Check" /><bpmn:exclusiveGateway id="Ok" default="again" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Pick')}${flow('toA', 'Pick', 'A', '${data.pick == "a"}')}${flow('toB', 'Pick', 'B')}${flow('f4', 'A', 'M')}${flow('f5', 'B', 'M')}${flow('f6', 'M', 'Check')}
    ${flow('f7', 'Check', 'Ok')}${flow('done', 'Ok', 'After', '${data.ok == true}')}${flow('again', 'Ok', 'Pick')}</bpmn:process>`, { pick: 'a' });
  await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, {});
  await server.engine.invoke({ id, 'items.elementId': 'Check', 'items.status': 'wait' }, { ok: false, pick: 'b' });
  await server.engine.invoke({ id, 'items.elementId': 'B', 'items.status': 'wait' }, {});
  await server.engine.invoke({ id, 'items.elementId': 'Check', 'items.status': 'wait' }, { ok: true });
  const inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(items(inst, 'Check').length, 2, summary(inst));
  await server.shutdown();
});
