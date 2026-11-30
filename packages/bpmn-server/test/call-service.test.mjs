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

test('a connector operation (connector/operationId) is called the same way, as the user it is told; its failure is the code HTTP_<status>', async () => {
    const seen = [];
    const withConnectors = {
        appDelegate: { getServicesProvider: async () => ({}) }, configuration: {},
        connectors: { async call(ref, input, options) {
            seen.push({ ref, input, as: options.actingAs });
            if (ref === 'hr/refused') throw Object.assign(new Error('hr: HTTP 403'), { code: 'HTTP_403' });
            return { status: 200, output: [{ userName: 'a' }] };
        } },
    };
    const ok = await callService(withConnectors, 'hr/listEmployees', { team: 'x' }, 'sarah.chen@example.test');
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.output, [{ userName: 'a' }]);
    assert.deepEqual(seen[0], { ref: 'hr/listEmployees', input: { team: 'x' }, as: 'sarah.chen@example.test' });
    const none = await callService(withConnectors, 'hr/listEmployees');
    assert.equal(seen[1].as, null, 'no user: the call is made by the server itself (SYSTEM)');
    assert.equal(none.ok, true);
    const refused = await callService(withConnectors, 'hr/refused', {}, 'nobody');
    assert.equal(refused.ok, false);
    assert.equal(refused.error.code, 'HTTP_403');
    // a method of the services wins over a connector of that name; a name with no slash never reaches a connector
    assert.equal((await callService({ ...withConnectors, appDelegate: { getServicesProvider: async () => ({ hr: { listEmployees: async () => 'own' } }) } }, 'hr.listEmployees')).output, 'own');
    assert.equal((await callService(withConnectors, 'nope')).error.code, 'NO_SERVICE');
});
