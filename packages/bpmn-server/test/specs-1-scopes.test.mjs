// Specs (docs/specs.yaml), verified: the engine-semantics review's round 1 probes, kept as tests. Each title names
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

async function run(name, body, data = {}, services = {}) {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, name + '.bpmn'), `${head}${body}</bpmn:definitions>`);
  const { server } = await makeServer({ dir, services });
  const execution = await server.engine.start(name, data);
  return { server, execution, id: execution.id };
}
const items = (inst, id) => inst.items.filter(i => i.elementId === id);
const st = (inst, id) => items(inst, id).map(i => i.status).join(',');
const stored = (server, id) => server.dataStore.findInstance({ id }, 'full');
const summary = inst => inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');

// ---- P1 (F04): an interrupting boundary message on a sub-process with two branches waiting
test('P1 interrupting message on a sub-process: both inner branches cancelled, sub cancelled, out once @spec:sub-interrupt-message @never:sub-interrupt-message', async () => {
  const { server, id } = await run('P1', `<bpmn:message id="M" name="stop" />
  <bpmn:process id="P1" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub">
      <bpmn:startEvent id="SS" /><bpmn:parallelGateway id="Split" />
      <bpmn:userTask id="A" /><bpmn:userTask id="B" />
      <bpmn:parallelGateway id="Join" /><bpmn:endEvent id="SE" />
      ${flow('s1', 'SS', 'Split')}${flow('s2', 'Split', 'A')}${flow('s3', 'Split', 'B')}${flow('s4', 'A', 'Join')}${flow('s5', 'B', 'Join')}${flow('s6', 'Join', 'SE')}
    </bpmn:subProcess>
    <bpmn:boundaryEvent id="Stop" attachedToRef="Sub"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Stopped" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}${flow('f3', 'Stop', 'Stopped')}${flow('f4', 'After', 'E')}
  </bpmn:process>`);
  await server.engine.throwMessage('stop', {}, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'A'), 'cancelled', s);
  assert.equal(st(inst, 'B'), 'cancelled', s);
  assert.equal(st(inst, 'Sub'), 'cancelled', s);
  assert.equal(items(inst, 'After').length, 0, s);
  assert.equal(st(inst, 'Stopped'), 'wait', s);
  await server.shutdown();
});

// ---- P2: error end in a synchronous sub-process caught on the boundary (the known gap)
test('P2 error end in a sub-process with no waiting step: the sub-process cancelled @spec:error-subprocess-immediate @never:error-subprocess-immediate', async () => {
  const { server, id } = await run('P2', `<bpmn:error id="Er" errorCode="X" />
  <bpmn:process id="P2" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>${flow('s1', 'SS', 'Fail')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="OnFail" attachedToRef="Sub"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Next" /><bpmn:userTask id="Fix" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'Next')}${flow('f3', 'OnFail', 'Fix')}
  </bpmn:process>`);
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(items(inst, 'Next').length, 0, s);
  assert.equal(st(inst, 'Fix'), 'wait', s);
  assert.equal(st(inst, 'Sub'), 'cancelled', s);
  await server.shutdown();
});

// ---- P3 (F05): parallel branches to two end events, no join, inside a sub-process
test('P3 two branches to separate end events in a sub-process: it completes when both have ended @spec:sub-separate-ends', async () => {
  const { server, id } = await run('P3', `<bpmn:process id="P3" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub">
      <bpmn:startEvent id="SS" /><bpmn:parallelGateway id="Split" />
      <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="EA" /><bpmn:endEvent id="EB" />
      ${flow('s1', 'SS', 'Split')}${flow('s2', 'Split', 'A')}${flow('s3', 'Split', 'B')}${flow('s4', 'A', 'EA')}${flow('s5', 'B', 'EB')}
    </bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  let inst = await stored(server, id);
  const s1 = summary(inst);
  assert.equal(st(inst, 'B'), 'wait', 'B still to do after A: ' + s1);
  assert.equal(items(inst, 'After').length, 0, 'not out yet: ' + s1);
  await server.engine.invoke({ id, 'items.elementId': 'B' }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});

// ---- P3c: the sub-process's own path ends while a branch from a non-interrupting boundary event is still open
test('P3c a sub-process whose own path ends first: it waits for the boundary branch still open @spec:sub-separate-ends', async () => {
  const { server, id } = await run('P3c', `<bpmn:message id="M" name="nudge" />
  <bpmn:process id="P3c" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub">
      <bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:endEvent id="EA" /><bpmn:userTask id="Follow" /><bpmn:endEvent id="EF" />
      <bpmn:boundaryEvent id="Nudge" attachedToRef="A" cancelActivity="false"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
      ${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'EA')}${flow('s3', 'Nudge', 'Follow')}${flow('s4', 'Follow', 'EF')}
    </bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}
  </bpmn:process>`);
  await server.engine.throwMessage('nudge', {}, {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Follow'), 'wait', 'the boundary branch still open: ' + summary(inst));
  assert.equal(items(inst, 'After').length, 0, 'not out yet: ' + summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'Follow' }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'Sub'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// ---- P3b: the same at the process level: the case ends when both end
test('P3b two branches to separate end events in a process: the case ends after both @spec:process-separate-ends @never:process-separate-ends', async () => {
  const { server, id } = await run('P3b', `<bpmn:process id="P3b" isExecutable="true">
      <bpmn:startEvent id="SS" /><bpmn:parallelGateway id="Split" />
      <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="EA" /><bpmn:endEvent id="EB" />
      ${flow('s1', 'SS', 'Split')}${flow('s2', 'Split', 'A')}${flow('s3', 'Split', 'B')}${flow('s4', 'A', 'EA')}${flow('s5', 'B', 'EB')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(inst.status, 'running', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'B' }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

// ---- P4 (F03): sequential multi-instance sub-process, a user task in each round
test('P4 sequential multi-instance sub-process: each round once, After once @spec:mi-sequential-subprocess @never:mi-sequential-subprocess', async () => {
  const { server, id } = await run('P4', `<bpmn:process id="P4" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub">
      <bpmn:multiInstanceLoopCharacteristics isSequential="true" camunda:collection="\${data.people}" camunda:elementVariable="who" />
      <bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'SE')}
    </bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}
  </bpmn:process>`, { people: ['x', 'y', 'z'] });
  for (let i = 0; i < 3; i++) {
    const inst = await stored(server, id);
    const waiting = inst.items.filter(it => it.elementId === 'A' && it.status === 'wait');
    assert.equal(waiting.length, 1, `round ${i}: ${summary(inst)}`);
    await server.engine.invoke({ id, 'items.id': waiting[0].id }, {});
  }
  const inst = await stored(server, id);
  assert.equal(items(inst, 'A').length, 3, summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  await server.shutdown();
});

// ---- P4b: parallel multi-instance sub-process
test('P4b parallel multi-instance sub-process: After once, after all @spec:mi-parallel-subprocess @never:mi-parallel-subprocess', async () => {
  const { server, id } = await run('P4b', `<bpmn:process id="P4b" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub">
      <bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.people}" camunda:elementVariable="who" />
      <bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'SE')}
    </bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}
  </bpmn:process>`, { people: ['x', 'y', 'z'] });
  let inst = await stored(server, id);
  const waiting = inst.items.filter(it => it.elementId === 'A' && it.status === 'wait');
  assert.equal(waiting.length, 3, summary(inst));
  for (const [i, w] of waiting.entries()) {
    await server.engine.invoke({ id, 'items.id': w.id }, {});
    inst = await stored(server, id);
    assert.equal(items(inst, 'After').length, i === 2 ? 1 : 0, `after ${i + 1}: ${summary(inst)}`);
  }
  await server.shutdown();
});

// ---- P5 (F06): a node's end fails (an end listener's script throws)
test('P5 a script on a task\'s end throws: the case says so, it does not go on as if nothing happened @spec:script-on-task', async () => {
  const { server, id } = await run('P5', `<bpmn:process id="P5" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:userTask id="A"><bpmn:extensionElements><camunda:executionListener event="end"><camunda:script scriptFormat="JavaScript">throw new Error('end failed');</camunda:script></camunda:executionListener></bpmn:extensionElements></bpmn:userTask>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}
  </bpmn:process>`);
  let err = null;
  try { await server.engine.invoke({ id, 'items.elementId': 'A' }, {}); } catch (e) { err = e; }
  const inst = await stored(server, id);
  console.log('P5 error:', err?.message, '|', summary(inst));
  assert.ok(err || st(inst, 'A') === 'error', 'the failure is seen: ' + summary(inst));
  await server.shutdown();
});

// ---- P6: standard loop ended by end(): After once
test('P6 a standard loop ended: what follows runs once @spec:loop-condition @never:loop-condition', async () => {
  const { server, id } = await run('P6', `<bpmn:process id="P6" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:userTask id="A"><bpmn:standardLoopCharacteristics /></bpmn:userTask>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}
  </bpmn:process>`);
  let inst = await stored(server, id);
  const w1 = inst.items.find(i => i.elementId === 'A' && i.status === 'wait');
  await server.engine.invoke({ id, 'items.id': w1.id }, {});
  inst = await stored(server, id);
  const w2 = inst.items.find(i => i.elementId === 'A' && i.status === 'wait');
  assert.ok(w2, 'a second round: ' + summary(inst));
  // end the loop: as a script would, this.token.loop.end()
  const ex = await server.engine.get({ id });
  const tok = [...ex.tokens.values()].find(t => t.currentItem?.id === w2.id);
  assert.ok(tok?.loop, 'round token has its loop');
  tok.loop.end();
  await ex.save();
  await server.engine.invoke({ id, 'items.id': w2.id }, {});
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// ---- P7: a task with a boundary timer completes: the timer is cancelled and not due any more
test('P7 a task with a boundary timer completes: its timer cancelled, nothing due @spec:boundary-timer-cancelled-on-complete @never:boundary-timer-cancelled-on-complete', async () => {
  const { server, id } = await run('P7', `<bpmn:process id="P7" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" />
    <bpmn:boundaryEvent id="T" attachedToRef="A"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:endEvent id="Late" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}${flow('f3', 'T', 'Late')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'T'), 'cancelled', summary(inst));
  const t = items(inst, 'T')[0];
  assert.ok(!t.timeDue || t.status !== 'wait', 'not due: ' + JSON.stringify({ timeDue: t.timeDue, status: t.status }));
  const due = await server.dataStore.findItems({ 'items.timeDue': { $exists: true }, 'items.status': 'wait' });
  assert.equal(due.filter(i => i.instanceId === id || i.instance?.id === id).length, 0, 'no waiting timer: ' + JSON.stringify(due.map(d => d.elementId)));
  await server.shutdown();
});

// ---- P8: non-interrupting timer cycle on a task: fires, the task still waits; complete: no more
test('P8 a non-interrupting boundary timer: the task goes on waiting after it fires @spec:boundary-timer-noninterrupting @never:boundary-timer-noninterrupting', async () => {
  const { server, id } = await run('P8', `<bpmn:process id="P8" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" />
    <bpmn:boundaryEvent id="T" attachedToRef="A" cancelActivity="false"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="Remind" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}${flow('f3', 'T', 'Remind')}
  </bpmn:process>`);
  const t = (await stored(server, id)).items.find(i => i.elementId === 'T');
  await server.engine.invoke({ id, 'items.id': t.id }, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(st(inst, 'Remind'), 'wait', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'A', 'items.status': 'wait' }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', summary(inst));
  assert.equal(st(inst, 'Remind'), 'wait', 'a reminder already given stays: ' + summary(inst));
  await server.shutdown();
});

// ---- P9: inclusive gateway join: one branch not taken, the join waits only for the taken one
test('P9 inclusive split and join: two taken of three, After once after both @spec:inclusive-join @never:inclusive-join', async () => {
  const { server, id } = await run('P9', `<bpmn:process id="P9" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:inclusiveGateway id="Split" />
    <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />
    <bpmn:inclusiveGateway id="Join" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Split')}${flow('fa', 'Split', 'A', 'data.a')}${flow('fb', 'Split', 'B', 'data.b')}${flow('fc', 'Split', 'C', 'data.c')}
    ${flow('ja', 'A', 'Join')}${flow('jb', 'B', 'Join')}${flow('jc', 'C', 'Join')}${flow('f9', 'Join', 'After')}
  </bpmn:process>`, { a: true, b: true, c: false });
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  let inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 0, summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'B' }, {});
  inst = await stored(server, id);
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await server.shutdown();
});

// ---- P10: parallel join with three branches, completed in reverse order
test('P10 parallel join of three: After once, after the third @spec:parallel-join @never:parallel-join', async () => {
  const { server, id } = await run('P10', `<bpmn:process id="P10" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />
    <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:userTask id="C" />
    <bpmn:parallelGateway id="Join" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Split')}${flow('fa', 'Split', 'A')}${flow('fb', 'Split', 'B')}${flow('fc', 'Split', 'C')}
    ${flow('ja', 'A', 'Join')}${flow('jb', 'B', 'Join')}${flow('jc', 'C', 'Join')}${flow('f9', 'Join', 'After')}
  </bpmn:process>`);
  for (const [n, t] of ['C', 'B', 'A'].entries()) {
    await server.engine.invoke({ id, 'items.elementId': t }, {});
    const inst = await stored(server, id);
    assert.equal(items(inst, 'After').length, n === 2 ? 1 : 0, `after ${t}: ${summary(inst)}`);
  }
  await server.shutdown();
});

// ---- P11: terminate end event in a branch: the other branch cancelled, the case ends
test('P11 terminate end event: the other branch cancelled, the case ends @spec:terminate-process @never:terminate-process', async () => {
  const { server, id } = await run('P11', `<bpmn:process id="P11" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" />
    <bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="Kill"><bpmn:terminateEventDefinition /></bpmn:endEvent><bpmn:endEvent id="EB" />
    ${flow('f1', 'S', 'Split')}${flow('fa', 'Split', 'A')}${flow('fb', 'Split', 'B')}${flow('ka', 'A', 'Kill')}${flow('kb', 'B', 'EB')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'B'), 'cancelled', summary(inst));
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

// ---- P12: interrupting event sub-process (message) in the process: the main flow cancelled
test('P12 interrupting event sub-process: the waiting task cancelled, the handler runs @spec:event-subprocess-interrupting', async () => {
  const { server, id } = await run('P12', `<bpmn:message id="M" name="abort" />
  <bpmn:process id="P12" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'E')}
    <bpmn:subProcess id="Ev" triggeredByEvent="true">
      <bpmn:startEvent id="ES" isInterrupting="true"><bpmn:messageEventDefinition messageRef="M" /></bpmn:startEvent>
      <bpmn:userTask id="Handle" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Handle')}${flow('e2', 'Handle', 'EE')}
    </bpmn:subProcess>
  </bpmn:process>`);
  await server.engine.throwMessage('abort', {}, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'Handle' }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

// ---- P15: error caught by an event sub-process's error start: always interrupting (BPMN): the other branch cancelled
test('P15 an error caught by an event sub-process: the parallel branch cancelled @spec:event-subprocess-error-interrupts', async () => {
  const { server, id } = await run('P15', `<bpmn:error id="Er" errorCode="X" />
  <bpmn:process id="P15" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
    <bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent><bpmn:endEvent id="EB" />
    ${flow('f1', 'S', 'Split')}${flow('fa', 'Split', 'A')}${flow('fb', 'Split', 'B')}${flow('a2', 'A', 'Fail')}${flow('b2', 'B', 'EB')}
    <bpmn:subProcess id="Ev" triggeredByEvent="true">
      <bpmn:startEvent id="ES"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:startEvent>
      <bpmn:userTask id="Handle" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Handle')}${flow('e2', 'Handle', 'EE')}
    </bpmn:subProcess>
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'B'), 'cancelled', summary(inst));
  await server.shutdown();
});

// ---- P12b: isInterrupting="false": the handler runs beside the main flow, and the case ends after both
test('P12b non-interrupting event sub-process: the main flow goes on, the case waits for the handler @never:event-subprocess-interrupting', async () => {
  const { server, id } = await run('P12b', `<bpmn:message id="M" name="note" />
  <bpmn:process id="P12b" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'E')}
    <bpmn:subProcess id="Ev" triggeredByEvent="true">
      <bpmn:startEvent id="ES" isInterrupting="false"><bpmn:messageEventDefinition messageRef="M" /></bpmn:startEvent>
      <bpmn:userTask id="Handle" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Handle')}${flow('e2', 'Handle', 'EE')}
    </bpmn:subProcess>
  </bpmn:process>`);
  await server.engine.throwMessage('note', {}, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'running', 'the handler still runs: ' + summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'Handle' }, {});
  inst = await stored(server, id);
  assert.equal(inst.status, 'end', summary(inst));
  await server.shutdown();
});

// ---- P12c: a timer start in an event sub-process waits on the case's timer, and interrupts when it fires
test('P12c timer event sub-process: it waits, then interrupts the main flow @spec:event-subprocess-interrupting', async () => {
  const { server, id } = await run('P12c', `<bpmn:process id="P12c" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" /><bpmn:endEvent id="E" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'E')}
    <bpmn:subProcess id="Ev" triggeredByEvent="true">
      <bpmn:startEvent id="ES"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:startEvent>
      <bpmn:userTask id="Late" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Late')}${flow('e2', 'Late', 'EE')}
    </bpmn:subProcess>
  </bpmn:process>`);
  let inst = await stored(server, id);
  assert.equal(st(inst, 'ES'), 'wait', 'the timer waits: ' + summary(inst));
  assert.equal(items(inst, 'Late').length, 0, summary(inst));
  const t = inst.items.find(i => i.elementId === 'ES');
  await server.engine.invoke({ id, 'items.id': t.id }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Late'), 'wait', summary(inst));
  await server.shutdown();
});

// ---- P12d: an event sub-process inside a sub-process interrupts that sub-process only: the process goes on after it
test('P12d interrupting event sub-process in a sub-process: its scope only, the process goes on @spec:event-subprocess-interrupting @never:event-subprocess-interrupting', async () => {
  const { server, id } = await run('P12d', `<bpmn:message id="M" name="abort-sub" />
  <bpmn:process id="P12d" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="Other" />
    <bpmn:subProcess id="Sub">
      <bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'SE')}
      <bpmn:subProcess id="Ev" triggeredByEvent="true">
        <bpmn:startEvent id="ES"><bpmn:messageEventDefinition messageRef="M" /></bpmn:startEvent>
        <bpmn:userTask id="Handle" /><bpmn:endEvent id="EE" />${flow('e1', 'ES', 'Handle')}${flow('e2', 'Handle', 'EE')}
      </bpmn:subProcess>
    </bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Split')}${flow('f2', 'Split', 'Sub')}${flow('f3', 'Split', 'Other')}${flow('f4', 'Sub', 'After')}
  </bpmn:process>`);
  await server.engine.throwMessage('abort-sub', {}, {});
  let inst = await stored(server, id);
  assert.equal(st(inst, 'A'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Other'), 'wait', 'outside the sub-process: not interrupted: ' + summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(items(inst, 'After').length, 0, 'the sub-process waits for its handler: ' + summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'Handle' }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'After'), 'wait', 'the sub-process completed through its handler: ' + summary(inst));
  await server.shutdown();
});

// ---- P16: an escalation in a sub-process caught by a non-interrupting boundary escalation on it: the sub goes on
test('P16 an escalation from inside a sub-process, non-interrupting boundary: handler runs, the sub-process goes on @spec:escalation-noninterrupting @never:escalation-noninterrupting', async () => {
  const { server, id } = await run('P16', `<bpmn:escalation id="Esc" escalationCode="UP" />
  <bpmn:process id="P16" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:intermediateThrowEvent id="Throw"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:intermediateThrowEvent>
      <bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'Throw')}${flow('s2', 'Throw', 'A')}${flow('s3', 'A', 'SE')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="Up" attachedToRef="Sub" cancelActivity="false"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Handle" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}${flow('f3', 'Up', 'Handle')}
  </bpmn:process>`);
  let inst = await stored(server, id);
  assert.equal(st(inst, 'Handle'), 'wait', summary(inst));
  assert.equal(st(inst, 'A'), 'wait', summary(inst));
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  inst = await stored(server, id);
  assert.equal(st(inst, 'Sub'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  assert.equal(st(inst, 'Handle'), 'wait', 'the handler still to do: ' + summary(inst));
  await server.shutdown();
});

// ---- P17: an interrupting boundary escalation on a sub-process: the sub cancelled, out by the handler only
test('P17 an escalation from inside a sub-process, interrupting boundary: the sub-process cancelled @spec:escalation-interrupting @never:escalation-interrupting', async () => {
  const { server, id } = await run('P17', `<bpmn:escalation id="Esc" escalationCode="UP" />
  <bpmn:process id="P17" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="Before" /><bpmn:intermediateThrowEvent id="Throw"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:intermediateThrowEvent>
      <bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s0', 'SS', 'Before')}${flow('s1', 'Before', 'Throw')}${flow('s2', 'Throw', 'A')}${flow('s3', 'A', 'SE')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="Up" attachedToRef="Sub"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Handle" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}${flow('f3', 'Up', 'Handle')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'Before' }, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'Handle'), 'wait', s);
  assert.equal(items(inst, 'A').filter(i => i.status === 'wait').length, 0, s);
  assert.equal(st(inst, 'Sub'), 'cancelled', s);
  await server.shutdown();
});

// ---- P18: an exclusive gateway with no flow true and no default: the case says so
test('P18 exclusive gateway, no condition true, no default: an error, not a silent end @spec:exclusive-no-way-out', async () => {
  let err = null, server, id;
  try {
    ({ server, id } = await run('P18', `<bpmn:process id="P18" isExecutable="true">
      <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="G" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
      ${flow('f1', 'S', 'G')}${flow('fa', 'G', 'A', 'data.x == 1')}${flow('fb', 'G', 'B', 'data.x == 2')}
    </bpmn:process>`, { x: 3 }));
  } catch (e) { err = e; }
  if (server) {
    const inst = await stored(server, id);
    console.log('P18', inst.status, summary(inst));
    assert.notEqual(inst.status, 'end', 'a case with no way on is not "done": ' + summary(inst));
    await server.shutdown();
  } else console.log('P18 threw', err?.message);
});

// ---- P18b: the gateway with no way out fails as a step does: error, the reason kept; the data fixed, a retry goes on
test('P18b exclusive gateway with no way out: the step failed (NO_WAY_OUT), retried after the data is fixed it goes on @spec:exclusive-no-way-out', async () => {
  let thrown = null, server, id;
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'P18b.bpmn'), `${head}<bpmn:process id="P18b" isExecutable="true">
      <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="G" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
      ${flow('f1', 'S', 'G')}${flow('fa', 'G', 'A', 'data.x == 1')}${flow('fb', 'G', 'B', 'data.x == 2')}
    </bpmn:process></bpmn:definitions>`);
  ({ server } = await makeServer({ dir }));
  try { await server.engine.start('P18b', { x: 3 }); } catch (e) { thrown = e; }
  assert.match(thrown?.message ?? '', /no way out/, 'the call fails with the reason');
  let [inst] = await server.dataStore.findInstances({ name: 'P18b' }, 'full');
  id = inst.id;
  const g = items(inst, 'G')[0];
  assert.equal(g.status, 'error', summary(inst));
  assert.equal(g.statusDetails?.code, 'NO_WAY_OUT');
  assert.notEqual(inst.status, 'end', summary(inst));
  await server.engine.updateData({ id }, { x: 2 });
  await server.engine.retry({ id, 'items.elementId': 'G', 'items.status': 'error' });
  inst = await stored(server, id);
  assert.equal(st(inst, 'B'), 'wait', summary(inst));
  assert.equal(items(inst, 'A').length, 0, summary(inst));
  await server.shutdown();
});

// ---- P13: boundary error on a task raised by a script (exceptionsAsErrors not needed: an error end in sub)
// interrupting timer on a sub-process fired while inner task waits: inner cancelled, sub cancelled, out once
test('P13 interrupting timer on a sub-process fires: inner task cancelled, out through the timer once @spec:sub-interrupt-timer @never:sub-interrupt-timer', async () => {
  const { server, id } = await run('P13', `<bpmn:process id="P13" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'SE')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="T" attachedToRef="Sub"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Late" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}${flow('f3', 'T', 'Late')}
  </bpmn:process>`);
  const t = (await stored(server, id)).items.find(i => i.elementId === 'T');
  await server.engine.invoke({ id, 'items.id': t.id }, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'A'), 'cancelled', s);
  assert.equal(st(inst, 'Sub'), 'cancelled', s);
  assert.equal(items(inst, 'After').length, 0, s);
  assert.equal(st(inst, 'Late'), 'wait', s);
  await server.shutdown();
});

// ---- P14: restart after a crash mid sub-process: the saved case resumes, finishes once
test('P14 a case saved inside a sub-process, read back by a new server: completes, After once @spec:readback-inside-subprocess', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'P14.bpmn'), `${head}<bpmn:process id="P14" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:userTask id="A" /><bpmn:userTask id="B" /><bpmn:endEvent id="SE" />${flow('s1', 'SS', 'A')}${flow('s2', 'A', 'B')}${flow('s3', 'B', 'SE')}</bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Sub')}${flow('f2', 'Sub', 'After')}
  </bpmn:process></bpmn:definitions>`);
  const { server, store } = await makeServer({ dir });
  const { id } = await server.engine.start('P14', {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  await server.shutdown();
  const { server: second } = await makeServer({ dir, store });
  await second.engine.invoke({ id, 'items.elementId': 'B' }, {});
  const inst = await stored(second, id);
  assert.equal(st(inst, 'Sub'), 'end', summary(inst));
  assert.equal(items(inst, 'After').length, 1, summary(inst));
  await second.shutdown();
});

// ---- P19 (F04): two levels of sub-process, branches waiting at the inner level; interrupting message on the outer
test('P19 interrupting message on an outer sub-process: everything inside, two levels down, cancelled when saved @spec:sub-interrupt-nested @never:sub-interrupt-nested', async () => {
  const inner = (id) => `<bpmn:subProcess id="${id}"><bpmn:startEvent id="${id}S" /><bpmn:parallelGateway id="${id}G" /><bpmn:userTask id="${id}A" /><bpmn:userTask id="${id}B" />
      ${flow(id + 'f1', id + 'S', id + 'G')}${flow(id + 'f2', id + 'G', id + 'A')}${flow(id + 'f3', id + 'G', id + 'B')}</bpmn:subProcess>`;
  const { server, id } = await run('P19', `<bpmn:message id="M" name="stop19" />
  <bpmn:process id="P19" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:subProcess id="Outer"><bpmn:startEvent id="OS" /><bpmn:parallelGateway id="OG" />${inner('I1')}${inner('I2')}
      ${flow('o1', 'OS', 'OG')}${flow('o2', 'OG', 'I1')}${flow('o3', 'OG', 'I2')}</bpmn:subProcess>
    <bpmn:boundaryEvent id="Stop" attachedToRef="Outer"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Stopped" />
    ${flow('f1', 'S', 'Outer')}${flow('f3', 'Stop', 'Stopped')}
  </bpmn:process>`);
  let inst = await stored(server, id);
  assert.equal(inst.items.filter(i => i.status === 'wait' && /^I\d[AB]$/.test(i.elementId)).length, 4, summary(inst));
  await server.engine.throwMessage('stop19', {}, {});
  inst = await stored(server, id);
  const s = summary(inst);
  for (const e of ['I1A', 'I1B', 'I2A', 'I2B', 'I1', 'I2', 'Outer']) assert.equal(st(inst, e), 'cancelled', e + ': ' + s);
  assert.equal(st(inst, 'Stopped'), 'wait', s);
  // nothing left running: one waiting item, and the in-memory tokens agree
  assert.deepEqual(inst.items.filter(i => i.status === 'wait').map(i => i.elementId), ['Stopped'], s);
  await server.shutdown();
});

// ---- P20: an output parameter, evaluated at the task's end (IOBehaviour.exit, not awaited by Node.end), read by the next step
for (const handler of ['ScriptHandler', 'SandboxScriptHandler']) test(`P20 output parameter read by the gateway right after (${handler})`, async () => {
  const lib = await import('../dist/index.js');
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'P20.bpmn'), `${head}<bpmn:process id="P20" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:userTask id="A"><bpmn:extensionElements><camunda:inputOutput><camunda:outputParameter name="doubled">\${data.x * 2}</camunda:outputParameter></camunda:inputOutput></bpmn:extensionElements></bpmn:userTask>
    <bpmn:exclusiveGateway id="G" default="no" /><bpmn:userTask id="Yes" /><bpmn:userTask id="No" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'G')}${flow('yes', 'G', 'Yes', 'data.doubled == 8')}${flow('no', 'G', 'No')}
  </bpmn:process></bpmn:definitions>`);
  const { server } = await makeServer({ dir, extra: { scriptHandler: () => new lib[handler]() } });
  const { id } = await server.engine.start('P20', { x: 4 });
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await stored(server, id);
  assert.equal(inst.data.doubled, 8, summary(inst));
  assert.equal(st(inst, 'Yes'), 'wait', 'the gateway saw it: ' + summary(inst));
  await server.shutdown();
});

// ---- P21: event-based gateway: a message beats a timer; the timer cancelled
test('P21 event-based gateway: the message first, the timer cancelled, one way on @spec:event-gateway-message-first @never:event-gateway-message-first', async () => {
  const { server, id } = await run('P21', `<bpmn:message id="M" name="reply21" />
  <bpmn:process id="P21" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:eventBasedGateway id="EG" />
    <bpmn:intermediateCatchEvent id="Reply"><bpmn:messageEventDefinition messageRef="M" /></bpmn:intermediateCatchEvent>
    <bpmn:intermediateCatchEvent id="Wait"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:intermediateCatchEvent>
    <bpmn:userTask id="Got" /><bpmn:userTask id="Late" />
    ${flow('f1', 'S', 'EG')}${flow('f2', 'EG', 'Reply')}${flow('f3', 'EG', 'Wait')}${flow('f4', 'Reply', 'Got')}${flow('f5', 'Wait', 'Late')}
  </bpmn:process>`);
  await server.engine.throwMessage('reply21', {}, {});
  const inst = await stored(server, id);
  assert.equal(st(inst, 'Wait'), 'cancelled', summary(inst));
  assert.equal(st(inst, 'Got'), 'wait', summary(inst));
  assert.equal(inst.items.filter(i => i.elementId === 'Late').length, 0, summary(inst));
  await server.shutdown();
});

// ---- P22: interrupting boundary on a call activity: the called case ends too
test('P22 interrupting message on a call activity: the called case is ended @spec:call-boundary-events @never:call-boundary-events @spec:call-cancelled-with-caller @never:call-cancelled-with-caller', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'P22child.bpmn'), `${head}<bpmn:process id="P22child" isExecutable="true"><bpmn:startEvent id="CS" /><bpmn:userTask id="CT" />${flow('c1', 'CS', 'CT')}</bpmn:process></bpmn:definitions>`);
  fs.writeFileSync(path.join(dir, 'P22.bpmn'), `${head}<bpmn:message id="M" name="stop22" />
  <bpmn:process id="P22" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:callActivity id="Call" calledElement="P22child" />
    <bpmn:boundaryEvent id="Stop" attachedToRef="Call"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Stopped" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Call')}${flow('f2', 'Call', 'After')}${flow('f3', 'Stop', 'Stopped')}
  </bpmn:process></bpmn:definitions>`);
  const { server } = await makeServer({ dir });
  const { id } = await server.engine.start('P22', {});
  const children = await server.dataStore.findInstances({ parentItemId: { $exists: true } }, 'full');
  const child = children.find(c => c.name === 'P22child');
  assert.ok(child, 'child started');
  await server.engine.throwMessage('stop22', {}, { id });
  const inst = await stored(server, id);
  const ch = await stored(server, child.id);
  console.log('P22', summary(inst), '| child', ch.status, summary(ch));
  assert.equal(st(inst, 'Call'), 'cancelled', summary(inst));
  assert.notEqual(ch.status, 'running', 'the called case: ' + ch.status + ' ' + summary(ch));
  await server.shutdown();
});

// ---- P23: restart with a parallel join half done
test('P23 a parallel join half done, read back by a new server: After once, after the second @spec:readback-join-half', async () => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'P23.bpmn'), `${head}<bpmn:process id="P23" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Split" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
    <bpmn:parallelGateway id="Join" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'Split')}${flow('fa', 'Split', 'A')}${flow('fb', 'Split', 'B')}${flow('ja', 'A', 'Join')}${flow('jb', 'B', 'Join')}${flow('f9', 'Join', 'After')}
  </bpmn:process></bpmn:definitions>`);
  const { server, store } = await makeServer({ dir });
  const { id } = await server.engine.start('P23', {});
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  await server.shutdown();
  const { server: second } = await makeServer({ dir, store });
  let inst = await stored(second, id);
  assert.equal(inst.items.filter(i => i.elementId === 'After').length, 0, summary(inst));
  await second.engine.invoke({ id, 'items.elementId': 'B' }, {});
  inst = await stored(second, id);
  assert.equal(inst.items.filter(i => i.elementId === 'After').length, 1, summary(inst));
  await second.shutdown();
});

// ---- P24: a timer boundary on a parallel multi-instance task fires: all rounds cancelled, out once
test('P24 interrupting timer on a parallel multi-instance task: every round cancelled, out once @spec:mi-parallel-interrupted @never:mi-parallel-interrupted', async () => {
  const { server, id } = await run('P24', `<bpmn:process id="P24" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:userTask id="A"><bpmn:multiInstanceLoopCharacteristics camunda:collection="\${data.people}" camunda:elementVariable="who" /></bpmn:userTask>
    <bpmn:boundaryEvent id="T" attachedToRef="A"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="After" /><bpmn:userTask id="Late" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}${flow('f3', 'T', 'Late')}
  </bpmn:process>`, { people: ['x', 'y', 'z'] });
  let inst = await stored(server, id);
  const timers = inst.items.filter(i => i.elementId === 'T' && i.status === 'wait');
  console.log('P24 timers waiting:', timers.length, summary(inst));
  await server.engine.invoke({ id, 'items.id': timers[0].id }, {});
  inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(inst.items.filter(i => i.elementId === 'A' && i.status === 'wait').length, 0, s);
  assert.equal(inst.items.filter(i => i.elementId === 'Late').length, 1, s);
  assert.equal(inst.items.filter(i => i.elementId === 'After').length, 0, s);
  assert.equal(inst.items.filter(i => i.elementId === 'T' && i.status === 'wait').length, 0, 'no timer left: ' + s);
  await server.shutdown();
});

// ---- P25: terminate end event inside a sub-process: BPMN ends the sub-process only; the case goes on
test('P25 terminate end event in a sub-process: the sub-process ends, its other branch cancelled, the case goes on @spec:terminate-subprocess @never:terminate-subprocess', async () => {
  const { server, id } = await run('P25', `<bpmn:process id="P25" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:parallelGateway id="Out" /><bpmn:userTask id="Beside" />
    <bpmn:subProcess id="Sub"><bpmn:startEvent id="SS" /><bpmn:parallelGateway id="G" /><bpmn:userTask id="A" /><bpmn:userTask id="B" />
      <bpmn:endEvent id="Kill"><bpmn:terminateEventDefinition /></bpmn:endEvent>
      ${flow('s1', 'SS', 'G')}${flow('s2', 'G', 'A')}${flow('s3', 'G', 'B')}${flow('s4', 'A', 'Kill')}</bpmn:subProcess>
    <bpmn:userTask id="After" />
    ${flow('f0', 'S', 'Out')}${flow('f1', 'Out', 'Sub')}${flow('fb', 'Out', 'Beside')}${flow('f2', 'Sub', 'After')}
  </bpmn:process>`);
  await server.engine.invoke({ id, 'items.elementId': 'A' }, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'B'), 'cancelled', s);
  assert.equal(st(inst, 'Beside'), 'wait', 'outside the sub-process, not touched: ' + s);
  assert.equal(st(inst, 'After'), 'wait', 'the case goes on after the sub-process: ' + s);
  assert.equal(inst.status, 'running', s);
  await server.shutdown();
});

// ---- P26: a task with two interrupting boundary timers: one fires, the other cancelled
test('P26 two boundary timers on a task: one fires, the other cancelled, nothing left due @spec:boundary-two-timers @never:boundary-two-timers', async () => {
  const { server, id } = await run('P26', `<bpmn:process id="P26" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" />
    <bpmn:boundaryEvent id="T1" attachedToRef="A"><bpmn:timerEventDefinition><bpmn:timeDuration>PT1H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:boundaryEvent id="T2" attachedToRef="A"><bpmn:timerEventDefinition><bpmn:timeDuration>PT2H</bpmn:timeDuration></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:userTask id="L1" /><bpmn:userTask id="L2" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}${flow('f3', 'T1', 'L1')}${flow('f4', 'T2', 'L2')}
  </bpmn:process>`);
  const t1 = (await stored(server, id)).items.find(i => i.elementId === 'T1');
  await server.engine.invoke({ id, 'items.id': t1.id }, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'A'), 'cancelled', s);
  assert.equal(st(inst, 'T2'), 'cancelled', 'the other timer: ' + s);
  assert.equal(st(inst, 'L1'), 'wait', s);
  await server.shutdown();
});

// ---- P27: an interrupting message on a task with a non-interrupting timer that fired before: the reminder stays, the timer gone
test('P27 a task with a non-interrupting timer and an interrupting message: the message cancels the timer @spec:boundary-timer-and-message @never:boundary-timer-and-message', async () => {
  const { server, id } = await run('P27', `<bpmn:message id="M" name="stop27" />
  <bpmn:process id="P27" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="A" />
    <bpmn:boundaryEvent id="T" attachedToRef="A" cancelActivity="false"><bpmn:timerEventDefinition><bpmn:timeCycle>R3/PT1H</bpmn:timeCycle></bpmn:timerEventDefinition></bpmn:boundaryEvent>
    <bpmn:boundaryEvent id="Stop" attachedToRef="A"><bpmn:messageEventDefinition messageRef="M" /></bpmn:boundaryEvent>
    <bpmn:userTask id="Remind" /><bpmn:userTask id="Stopped" /><bpmn:userTask id="After" />
    ${flow('f1', 'S', 'A')}${flow('f2', 'A', 'After')}${flow('f3', 'T', 'Remind')}${flow('f4', 'Stop', 'Stopped')}
  </bpmn:process>`);
  await server.engine.throwMessage('stop27', {}, {});
  const inst = await stored(server, id);
  const s = summary(inst);
  assert.equal(st(inst, 'A'), 'cancelled', s);
  assert.ok(!inst.items.some(i => i.elementId === 'T' && i.status === 'wait'), 'no timer left waiting: ' + s);
  await server.shutdown();
});
