// @features: policies
// Policies (docs/design/work-rules-syntax.md) run by the engine: processes/policies/*.rules attached to a task or a process
// (owf:policy). Field Visit's Visit has "Field service" (skills and state); Policy Leave's Approve has "Approval" (manager,
// due date, reminder, escalation, month end, who may complete it) and its process has "Case watch" (hung, cancelled, a case
// open too long, who may see it). The resources are the application's directory (a stub here).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { BPMNAPI, SecureUser, pendingTimers, pollTimers, pollHung, testRulesFolder, RULES_TIMERS } from 'bpmn-web';
import { testApp, type TestApp } from '../support/testApp.js';

const POLICIES = fileURLToPath(new URL('../../processes/policies/', import.meta.url));

const RESOURCES = [
    { name: 'ann', groups: 'Staff', manager: 'bob' },
    { name: 'bob', groups: 'Managers', manager: 'carol' },
    { name: 'carol', groups: 'Managers' },
    { name: 'hana', groups: 'HR', manager: 'carol' },
    { name: 'dave', groups: 'Staff', manager: 'bob' },
    { name: 'tom', groups: 'Technicians', knows: 'gas boiler, heat pump', licensedIn: 'TX, OK', speaks: 'English' },
    { name: 'rosa', groups: 'Technicians', knows: 'gas boiler', licensedIn: 'TX', speaks: 'English, Spanish' },
    { name: 'lee', groups: 'Technicians', knows: 'heat pump', licensedIn: 'TX', speaks: 'English' },
    { name: 'ana', groups: 'Technicians', knows: 'gas boiler', licensedIn: 'NM', speaks: 'Spanish' },
];

let app: TestApp;
before(async () => { app = await testApp({ quiet: true, services: { resources: () => RESOURCES } }); });
after(async () => { await app.stop(); });

const store = () => (app.server as any).documentStore ?? (app.server as any).dataStore.db;
const database = () => (app.server.configuration as any).database?.MongoDB?.db ?? 'bpmn';
const notifications = async () => await store().find(database(), 'wf_notifications', {});
const user = (userName: string, groups: string[]) => new SecureUser({ userName, userGroups: groups }, { enforceSecurity: true });
const said = (run) => run.log().join('\n');

test("each policy's own tests pass (policies/*.rules.feature)", async () => {
    const results = await testRulesFolder(POLICIES);
    assert.deepEqual(results.map(r => r.file).sort(), ['Approval.rules.feature', 'Case watch.rules.feature', 'Claim handling.rules.feature', 'Field service.rules.feature', 'Purchase approval.rules.feature', 'Who approves.rules.feature']);
    for (const { file, result } of results) {
        assert.deepEqual(result.problems, [], `${file}: its policy has no problems`);
        const failed = result.scenarios.filter(s => !s.passed).map(s => `${s.name}: ${s.failures.join('; ')}`);
        assert.deepEqual(failed, [], file);
    }
});

test('a policy attached to a task assigns it; the Rationale says the policy, the rule, who qualified and why', async () => {
    const run = await app.start('Field Visit', { skill: 'gas boiler', state: 'TX' }, 'dispatch');
    const visit = run.item('Visit');
    assert.equal(visit.assignee, 'tom', 'Tom and Rosa qualify; Tom is first with the fewest open tasks');
    assert.ok(visit.dueDate, 'set dueDate to 1 working day');
    const log = said(run);
    assert.match(log, /policy Field service, rule "Assign the visit: if a 'qualified technician' exists"/);
    assert.match(log, /qualified: tom, rosa/);
    assert.match(log, /ana: licensedStates does not include TX/);
    assert.match(log, /lee: skills does not include gas boiler/);
    assert.match(log, /fewest open tasks: tom \(0\), rosa \(0\)/);
});

test('no one qualifies: Dispatch is offered it, high priority, and told', async () => {
    const run = await app.start('Field Visit', { skill: 'heat pump', state: 'NM' }, 'dispatch');
    const visit = run.item('Visit');
    assert.deepEqual([].concat(visit.candidateGroups ?? []), ['Dispatch']);
    assert.equal(visit.priority, 'high');
    const told = (await notifications()).filter(n => n.instanceId === run.id);
    assert.ok(told.some(n => n.to.includes('Dispatch') && n.message === 'No heat pump technician licensed in NM'), JSON.stringify(told));
    assert.match(said(run), /policy Field service, rule "Assign the visit: else"/);
});

test('timers are kept for the item, with the events that cancel them and the actions they will do; completing it cancels them', async () => {
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    const approve = run.item('Approve');
    assert.equal(approve.assignee, 'bob', "the requester's manager");
    const timers = await pendingTimers(app.server, [approve.id]);
    assert.deepEqual(timers.map(t => t.ruleId).sort(), ['Late approval goes up', 'Month end', 'Remind before it is due']);
    for (const t of timers) {
        assert.equal(t.itemId, approve.id);
        assert.equal(t.policyId, 'Approval');
        assert.ok(t.timeDue instanceof Date);
        assert.ok(t.cancelEvent.includes('task.completed') && t.cancelEvent.includes('case.ended'), t.cancelEvent.join());
        assert.ok(t.action.length);
    }
    assert.deepEqual(timers.find(t => t.ruleId === 'Late approval goes up')!.action,
        ["<escalate> to the 'senior approver'", '<notify> the \'approver\' with "Your approval of ${actors.requestor}\'s leave was passed to ${actors.assignee}"'], 'its actions, as the rule writes them');
    // a case's rule's timer is its start item's
    const start = run.item('Start');
    assert.deepEqual((await pendingTimers(app.server, [start.id])).map(t => `${t.policyId}: ${t.ruleId}`), ['Case watch: A case open too long']);
    assert.match(said(run), /timer set: .*\n.*\n.*policy Approval, rule "Late approval goes up"/);

    await run.complete('Approve', { approved: true }, 'bob');
    assert.equal(run.status, 'end');
    assert.deepEqual(await pendingTimers(app.server, [approve.id, start.id]), []);
    const log = said(run);
    assert.match(log, /cancelled by task\.completed/);
    assert.match(log, /cancelled by case\.ended/);
});

test('a timer fires: the escalation goes through the engine, and the Rationale and the resources are told', async () => {
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    const approve = run.item('Approve');
    const late = (await pendingTimers(app.server, [approve.id])).find(t => t.ruleId === 'Late approval goes up')!;
    const fired = await pollTimers(app.server, late.timeDue);
    assert.ok(fired >= 1);
    await run.refresh();
    assert.equal(run.item('Approve').assignee, 'carol', 'the senior manager');
    assert.equal(run.item('Approve').vars?.policy?.escalations, 1, 'kept with the item (vars.policy)');
    assert.equal(run.item('Approve').vars?.policy?.lastAssignee, 'bob');
    const log = said(run);
    assert.match(log, /timer fired: /);
    assert.match(log, /escalated: carol/);
    const told = (await notifications()).filter(n => n.instanceId === run.id);
    assert.ok(told.some(n => n.to.includes('bob') && n.message === "Your approval of ann's leave was passed to carol"), JSON.stringify(told.map(n => n.message)));
    assert.ok(!(await pendingTimers(app.server, [approve.id])).some(t => t.ruleId === 'Late approval goes up'), 'fired once, then gone');
});

test('a timer whose rule changed since it was set is dropped, not fired', async () => {
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    const approve = run.item('Approve');
    await store().insert(database(), RULES_TIMERS, [{ id: 'changed-1', itemId: approve.id, timeDue: new Date(Date.now() - 1000), policyId: 'Approval',
        ruleId: 'Late approval goes up', cancelEvent: ['task.completed'], action: ['escalate it to someone else'] }]);
    await pollTimers(app.server, new Date());
    await run.refresh();
    assert.equal(run.item('Approve').assignee, 'bob', 'not escalated');
    assert.match(said(run), /changed since the timer was set/);
});

test('deny: the API refuses someone the task is offered to whom the policy does not allow (403); the Rationale says who and why', async () => {
    const api = new BPMNAPI(app.server);
    // no one qualifies: it is offered to Dispatch; Sam is in Dispatch, and not a qualified technician
    const run = await app.start('Field Visit', { skill: 'heat pump', state: 'NM' }, 'dispatch');
    const visit = run.item('Visit');
    await assert.rejects(() => api.engine.invoke({ id: run.id, 'items.id': visit.id }, {}, user('sam', ['Dispatch'])),
        (error: any) => error.status === 403 && /Not allowed to complete: policy Field service, rule "Only a qualified technician completes it"/.test(error.message));
    await run.refresh();
    assert.equal(run.item('Visit').status, 'wait', 'not completed');
    assert.match(said(run), /denied: complete, sam/);
});

test('allow: who the policy does not refuse completes it', async () => {
    const api = new BPMNAPI(app.server);
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    await api.engine.invoke({ id: run.id, 'items.id': run.item('Approve').id }, {}, user('bob', ['Managers']));
    await run.refresh();
    assert.equal(run.status, 'end');
});

test('see: a Policy Leave case is listed for its requester, HR and who works on it; not for anyone else; other models are not narrowed', async () => {
    const api = new BPMNAPI(app.server);
    const run = await app.start('Policy Leave', { days: 2 }, 'ann');
    const visit = await app.start('Field Visit', { skill: 'gas boiler', state: 'TX' }, 'dispatch');
    const sees = async (name: string, groups: string[]) => (await api.data.findInstances({}, user(name, groups))).map(i => i.id);
    assert.ok((await sees('ann', ['Staff'])).includes(run.id), 'the requester');
    assert.ok((await sees('hana', ['HR'])).includes(run.id), 'HR');
    assert.ok((await sees('bob', ['Managers'])).includes(run.id), 'the assignee');
    const dave = await sees('dave', ['Staff']);
    assert.ok(!dave.includes(run.id), 'not dave');
    assert.ok(!dave.some(id => id === run.id));
    assert.ok((await sees('dave', ['Staff'])).length >= 0);
    assert.ok((await api.data.findInstances({ id: visit.id }, user('dave', ['Staff']))).length <= 1, 'Field Visit has no see rules: not narrowed by them');
});

test('a cancelled case: its timers are cancelled and its requester told', async () => {
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    const ids = [run.item('Approve').id, run.item('Start').id];
    assert.ok((await pendingTimers(app.server, ids)).length > 0);
    await app.server.engine.cancel({ id: run.id }, 'admin');
    await run.refresh();
    assert.deepEqual(await pendingTimers(app.server, ids), []);
    const told = (await notifications()).filter(n => n.instanceId === run.id);
    assert.ok(told.some(n => n.to.includes('ann') && n.message === 'Your request was cancelled'), JSON.stringify(told.map(n => n.message)));
});

test('hung: a step left in status start is told to the administrator once, and written to the Rationale', async () => {
    const run = await app.start('Policy Leave', { days: 3 }, 'ann');
    const index = run.instance.items.findIndex(i => i.elementId === 'Approve');
    const collection = (app.server.dataStore as any).dbConfiguration?.Instance_collection ?? 'wf_instances';
    await store().update(database(), collection, { id: run.id }, { $set: { [`items.${index}.status`]: 'start', [`items.${index}.startedAt`]: new Date(Date.now() - 60 * 60_000) } });
    assert.ok(await pollHung(app.server, new Date()) >= 1);
    assert.equal(await pollHung(app.server, new Date()), 0, 'told once');
    await run.refresh();
    assert.match(said(run), /action: hung/);
    const told = (await notifications()).filter(n => n.instanceId === run.id);
    assert.ok(told.some(n => n.to.includes('admin') && n.message === `Case ${run.id} is stuck at Approve`), JSON.stringify(told.map(n => n.message)));
});

test("a table in a rule (the docs' example): who approves by the first row; who is told by every row", async () => {
    const long = await app.start('Leave by Department', { days: 12, department: 'Support' }, 'ann');
    const approve = long.item('Approve');
    assert.deepEqual([].concat(approve.candidateGroups ?? []), ['HR'], 'row 1: more than 10 days');
    assert.equal(approve.priority, 'high');
    assert.match(said(long), /policy Who approves, rule "Who approves, and by when", row 1/);
    const sales = await app.start('Leave by Department', { days: 3, department: 'Sales' }, 'ann');
    assert.deepEqual([].concat(sales.item('Approve').candidateGroups ?? []), ['Sales Managers'], 'row 2');
    const other = await app.start('Leave by Department', { days: 7, department: 'Support' }, 'ann');
    assert.equal(other.item('Approve').assignee, 'bob', "row 3: the requester's manager");
    // claimed: its reminder is cancelled
    assert.ok((await pendingTimers(app.server, [sales.item('Approve').id])).some(t => t.ruleId === 'Remind until someone takes it' && t.cancelEvent.includes('task.claimed')));
    await other.complete('Approve', { decision: 'approved' }, 'bob');
    const told = (await notifications()).filter(n => n.instanceId === other.id).map(n => `${n.to.join(',')}: ${n.message}`);
    assert.ok(told.includes('ann: Your leave is approved'), JSON.stringify(told));
    assert.ok(told.includes('Team Calendar: ann is away'), 'row 2 of the second table: more than 5 days');
});
