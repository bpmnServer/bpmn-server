// @features: event-sub-process, errors-escalations, parallel-gateway
// Specs (docs/specs.yaml), verified: probing round 19, the scenario "Error 4 (error.js)" that failed under load. Two
// branches run at once; each step saves the case before its work (Node.perform), and while one branch waits for its
// save the other goes on, so which gets further first depends on how long the saves take. BPMN orders parallel paths
// by nothing; the test holds what does not depend on the order, with saves made slow by a random amount.
// Each title names its spec (@spec:<id>, and @never:<id> where it shows what the rule forbids does not happen).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryDocumentStore } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}" />`;

/** T forks to an escalation's throw and, by W1 -> W2 -> W3, an error's end; the escalation's handler (non-interrupting)
 *  is R1 -> R2 -> RE, the error's handler interrupts the process. The branches are about as long: either may get
 *  further first. */
const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">
  <bpmn:error id="Er" errorCode="X" /><bpmn:escalation id="Esc" escalationCode="Review" />
  <bpmn:process id="B1" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:userTask id="T" />
    <bpmn:intermediateThrowEvent id="Ask"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:intermediateThrowEvent>
    <bpmn:endEvent id="AskEnd" />
    <bpmn:endEvent id="Fail"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:endEvent>
    <bpmn:task id="W1" /><bpmn:task id="W2" /><bpmn:task id="W3" />
    ${flow('f1', 'S', 'T')}${flow('f2', 'T', 'Ask')}${flow('f4', 'Ask', 'AskEnd')}
    ${flow('f3', 'T', 'W1')}${flow('w1', 'W1', 'W2')}${flow('w2', 'W2', 'W3')}${flow('w3', 'W3', 'Fail')}
    <bpmn:subProcess id="Review" triggeredByEvent="true">
      <bpmn:startEvent id="RS" isInterrupting="false"><bpmn:escalationEventDefinition escalationRef="Esc" /></bpmn:startEvent>
      <bpmn:task id="R1" /><bpmn:task id="R2" /><bpmn:endEvent id="RE" />
      ${flow('r1', 'RS', 'R1')}${flow('r2', 'R1', 'R2')}${flow('r3', 'R2', 'RE')}
    </bpmn:subProcess>
    <bpmn:subProcess id="OnError" triggeredByEvent="true">
      <bpmn:startEvent id="ES"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:startEvent>
      <bpmn:endEvent id="EE" />${flow('e1', 'ES', 'EE')}
    </bpmn:subProcess>
  </bpmn:process>
</bpmn:definitions>`;

const OPEN = ['wait', 'start', 'enter'];
const REVIEW = ['RS', 'R1', 'R2', 'RE'];

test('B1 branches run in no order: the error\'s interrupt holds whichever got further, and nothing goes on after it @spec:branches-no-order @never:branches-no-order', async t => {
  const dir = definitionsFolder();
  fs.writeFileSync(path.join(dir, 'B1.bpmn'), MODEL);
  const server = (await makeServer({ dir, store: new MemoryDocumentStore() })).server;
  // a save takes 0 to 10 ms, as a database's does under load
  const save = server.dataStore.saveInstance.bind(server.dataStore);
  server.dataStore.saveInstance = async (...args) => { await new Promise(r => setTimeout(r, Math.random() * 10)); return save(...args); };
  const outcomes = new Set();
  for (let n = 0; n < 20; n++) {
    const id = (await server.engine.start('B1', {})).id;
    await server.engine.invoke({ id, 'items.elementId': 'T', 'items.status': 'wait' }, {});
    const inst = await server.dataStore.findInstance({ id }, 'full');
    const of = el => inst.items.filter(i => i.elementId === el).map(i => i.status).join(',');
    const said = inst.items.map(i => `${i.elementId}:${i.status}`).join(' ');
    // what holds in any order: the error is caught and ends the case; the escalation was caught
    assert.equal(inst.status, 'end', said);
    assert.equal(of('ES'), 'end', said);
    assert.equal(of('EE'), 'end', said);
    assert.equal(of('RS'), 'end', said);
    // never: anything left running, or a step of the review after one the interrupt cancelled
    assert.deepEqual(inst.items.filter(i => OPEN.includes(i.status)).map(i => i.elementId), [], said);
    const review = REVIEW.map(of);
    const cut = review.findIndex(s => s === 'cancelled');
    if (cut >= 0) assert.deepEqual(review.slice(cut + 1).filter(Boolean), [], `nothing after ${REVIEW[cut]}: ${said}`);
    outcomes.add(review.map((s, i) => s && `${REVIEW[i]}:${s}`).filter(Boolean).join(' '));
  }
  // which got further varies with the saves' times; not asserted, it is not promised either way
  t.diagnostic(`outcomes: ${[...outcomes].join(' | ')}`);
  await server.shutdown();
});
