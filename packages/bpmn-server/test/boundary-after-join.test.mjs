// An error boundary event after a join reached straight from a split, with a wait between: the branch's token, which
// ran nothing but the join (its item taken by the parent token), comes back from the store with no items; looking for
// the boundary event among the token's children read its current item and failed, and the error was reported as
// uncaught ("nothing catches it") though the boundary event was there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, definitionsFolder } from './helpers.mjs';

const flow = (id, s, t, cond) => `<bpmn:sequenceFlow id="${id}" sourceRef="${s}" targetRef="${t}">${cond ? `<bpmn:conditionExpression>${cond}</bpmn:conditionExpression>` : ''}</bpmn:sequenceFlow>`;
const model = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="t">
  <bpmn:error id="Er" errorCode="FAIL" />
  <bpmn:process id="AfterJoin" isExecutable="true">
    <bpmn:startEvent id="S" /><bpmn:exclusiveGateway id="Split" default="direct" /><bpmn:task id="A" /><bpmn:exclusiveGateway id="Join" />
    <bpmn:receiveTask id="Wait" />
    <bpmn:serviceTask id="Work" implementation="work" />
    <bpmn:boundaryEvent id="Failed" attachedToRef="Work"><bpmn:errorEventDefinition errorRef="Er" /></bpmn:boundaryEvent>
    <bpmn:userTask id="ByHand" /><bpmn:endEvent id="Done" /><bpmn:endEvent id="DoneByHand" />
    ${flow('f0', 'S', 'Split')}${flow('viaA', 'Split', 'A', 'data.a == 1')}${flow('direct', 'Split', 'Join')}${flow('fromA', 'A', 'Join')}
    ${flow('f1', 'Join', 'Wait')}${flow('f2', 'Wait', 'Work')}${flow('f3', 'Work', 'Done')}${flow('f4', 'Failed', 'ByHand')}${flow('f5', 'ByHand', 'DoneByHand')}
  </bpmn:process>
</bpmn:definitions>`;

for (const [way, a] of [['straight from the split', 0], ['through a task', 1]])
    test(`an error after a join reached ${way}, and a wait: the boundary event catches it`, async () => {
        const dir = definitionsFolder();
        fs.writeFileSync(path.join(dir, 'AfterJoin.bpmn'), model);
        const { server } = await makeServer({ dir, services: { work: async () => ({ bpmnError: 'FAIL' }) } });
        try {
            const started = await server.engine.start('AfterJoin', { a });
            await server.engine.invoke({ id: started.instance.id, 'items.elementId': 'Wait' }, {});
            const [inst] = await server.dataStore.findInstances({ id: started.instance.id }, 'full');
            const status = id => inst.items.filter(i => i.elementId === id).map(i => i.status).join(',');
            assert.equal(status('Failed'), 'end', inst.items.map(i => `${i.elementId}:${i.status}`).join(' '));
            assert.equal(status('ByHand'), 'wait');
            assert.equal(status('Done'), '', 'not ended as if the work were done');
        }
        finally { await server.shutdown(); }
    });
