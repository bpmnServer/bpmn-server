// @features: acting-user, service-call
import test from 'node:test';
import assert from 'node:assert/strict';
import { callService } from '../dist/server/EngineService.js';

// One of the application's services called on its own: no model, no case (an integration point tried in a test environment).
const calls = [];
const services = {
    async managerOf({ userName }) { calls.push(userName); return { userName: 'sarah.chen' }; },
    async refused() { return { bpmnError: 'RecordFailed' }; },
    async broken() { throw Object.assign(new Error('HR is down'), { code: 'HTTP_503' }); },
    async needsItem(input, context) { return context.item.data; },
    hr: { async operation({ n }) { return n + 1; } },
};
const server = { appDelegate: { getServicesProvider: async () => services }, configuration: {} };

test('a service is called by its name with its input, and its answer comes back with the time', async () => {
    const answer = await callService(server, 'managerOf', { userName: 'david.kim' });
    assert.equal(answer.ok, true);
    assert.deepEqual(answer.output, { userName: 'sarah.chen' });
    assert.equal(typeof answer.ms, 'number');
    assert.deepEqual(calls, ['david.kim']);
});

test('a dotted name reaches a method of a nested object', async () => {
    assert.equal((await callService(server, 'hr.operation', { n: 1 })).output, 2);
});

test('a service that is not there, one that fails, one that raises a BPMN error, and one that needs a case: each said, none passed', async () => {
    assert.equal((await callService(server, 'nope')).error.code, 'NO_SERVICE');
    const broken = await callService(server, 'broken');
    assert.equal(broken.ok, false);
    assert.equal(broken.error.code, 'HTTP_503');
    assert.equal(broken.error.message, 'HR is down');
    const refused = await callService(server, 'refused');
    assert.equal(refused.ok, false);
    assert.equal(refused.error.code, 'BPMN_ERROR');
    assert.equal(refused.error.message, 'RecordFailed');
    assert.equal((await callService(server, 'needsItem')).ok, false);
});

test('a service is called as the user it is told, or as SYSTEM: who the request is for', async () => {
    let seenUser;
    const who = { delegate: { getServicesProvider: async () => ({ async whoAmI(input, context) { seenUser = context.user; return context.user.userName; } }) } };
    const s = { appDelegate: who.delegate, configuration: {} };
    assert.equal((await callService(s, 'whoAmI', {}, 'sarah.chen')).output, 'sarah.chen');
    assert.equal(seenUser.userName, 'sarah.chen');
    assert.equal((await callService(s, 'whoAmI', {})).output, 'SYSTEM');
});
