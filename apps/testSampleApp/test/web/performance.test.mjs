// @features: performance-dashboard
// The Performance page (docs/design/scheduling-performance.md §4): how long cases and their steps take; for those
// who design or run the processes; the same figures as JSON.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';

const SAMPLE = fileURLToPath(new URL('../../processes/', import.meta.url));
let web, designer, staff;
test.before(async () => {
    web = await startWebApp();
    [designer, staff] = await Promise.all([web.login('designer'), web.login('staff')]);
    fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
    for (const f of fs.readdirSync(path.join(SAMPLE, 'policies'))) if (f !== 'vocabulary.json') fs.copyFileSync(path.join(SAMPLE, 'policies', f), path.join(web.definitionsPath, 'policies', f));
    fs.copyFileSync(path.join(SAMPLE, 'Policy Leave.bpmn'), path.join(web.definitionsPath, 'Policy Leave.bpmn'));
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('Performance: the cases of each model and their steps, a range and a model chosen; JSON; not for everyone', async () => {
    const srv = web.bpmnServer;
    // one leave finished (claimed, completed), one still waiting
    const done = await srv.engine.start('Policy Leave', { days: 3 }, null, 'ann');
    const task = done.instance.items.find(i => i.elementId === 'Approve');
    await srv.engine.assign({ 'items.id': task.id }, {}, { assignee: 'bob' }, 'bob');
    await srv.engine.invoke({ 'items.id': task.id }, {}, 'bob');
    await srv.engine.start('Policy Leave', { days: 2 }, null, 'ann');

    const page = await designer.get('/dashboard/performance');
    assert.equal(page.status, 200, why(page));
    const row = page.text.split('<tr data-model="Policy Leave">')[1]?.split('</tr>')[0] ?? '';
    assert.ok(row, 'a row for the model');
    const nums = [...row.matchAll(/<td class="num">(\d+)<\/td>/g)].map(m => Number(m[1]));
    assert.ok(nums[1] >= 1 && nums[3] >= 1, `finished and running: ${nums.join(', ')}`);
    assert.match(page.text, /<tr data-step="Approve">/);
    assert.match(page.text, /href="\/dashboard\/performance"[^>]*>Analytics</, 'in the Dashboard menu: Analytics (the page is still /dashboard/performance)');

    const one = await designer.get('/dashboard/performance?range=7&model=Policy%20Leave');
    assert.equal(one.status, 200, why(one));
    assert.match(one.text, /<h2>Steps of Policy Leave/);
    assert.match(one.text, /<option value="7" selected/);

    const data = await designer.get('/dashboard/performance/data?range=30');
    const report = JSON.parse(data.text);
    const leave = report.models.find(m => m.model === 'Policy Leave');
    assert.ok(leave.finished >= 1 && leave.running >= 1);
    const approve = report.steps.find(s => s.model === 'Policy Leave' && s.elementId === 'Approve');
    assert.ok(approve.done >= 1 && approve.open >= 1);
    assert.ok(approve.waiting && approve.working, 'a task claimed: its waiting and working');

    // by step type: only those steps; the cases as they were
    const tasks = await designer.get('/dashboard/performance?range=30&type=bpmn%3AUserTask');
    assert.equal(tasks.status, 200, why(tasks));
    assert.match(tasks.text, /<option value="bpmn:UserTask" selected[^>]*>User task<\/option>/);
    assert.match(tasks.text, /<h2>User tasks/);
    assert.match(tasks.text, /<tr data-step="Approve">/);
    assert.match(tasks.text, /<tr data-model="Policy Leave">/, 'the cases stay');
    const none = JSON.parse((await designer.get('/dashboard/performance/data?type=bpmn%3AScriptTask')).text);
    assert.ok(none.steps.every(s => s.type === 'bpmn:ScriptTask'));
    assert.ok(none.models.length >= 1, 'the cases stay');

    assert.equal((await staff.get('/dashboard/performance')).status, 403);
    assert.equal((await staff.get('/dashboard/performance/data')).status, 403);
});

const v3 = (url, token) => new WebClient(web.base).request('GET', '/api/v3' + url, { headers: token === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${token}` } });
async function tokenFor(userName, groups) {
    const res = await new WebClient(web.base).request('POST', '/api/v3/tokens', { json: { userName, groups }, headers: { 'x-api-key': API_KEY } });
    assert.equal(res.status, 201, why(res));
    return res.body.token;
}

test("API v3's /performance: processes, steps (by type), people (when PERFORMANCE_BY_PERSON); for whom it is", async () => {
    const processes = await v3('/performance/processes?days=30', 'service');
    assert.equal(processes.status, 200, why(processes));
    assert.ok(processes.body.items.some(m => m.model === 'Policy Leave'));
    assert.equal(typeof processes.body.capped, 'boolean');
    const steps = await v3('/performance/steps?type=bpmn:UserTask', 'service');
    assert.ok(steps.body.items.length && steps.body.items.every(s => s.type === 'bpmn:UserTask'));
    assert.equal((await v3('/performance/people', 'service')).status, 404, 'off');
    process.env.PERFORMANCE_BY_PERSON = 'true';
    try {
        const people = await v3('/performance/people', 'service');
        assert.equal(people.status, 200, why(people));
        assert.ok(people.body.items.some(p => p.who === 'bob' && p.kind === 'person'), JSON.stringify(people.body.items));
        // the page shows them too
        const page = await designer.get('/dashboard/performance');
        assert.match(page.text, /<h2>People and groups/);
        assert.match(page.text, /<tr data-who="bob" data-kind="person">/);
    } finally { delete process.env.PERFORMANCE_BY_PERSON; }
    // a staff member: not, until their group is named
    const staffToken = await tokenFor('sam', ['staff']);
    assert.equal((await v3('/performance/processes', staffToken)).status, 403);
    process.env.PERFORMANCE_GROUPS = 'staff';   // the token's group and the signed-in staff user's (groups as written)
    try {
        assert.equal((await v3('/performance/processes', staffToken)).status, 200);
        assert.equal((await staff.get('/dashboard/performance')).status, 200, 'the page too');
        assert.match((await staff.get('/dashboard')).text, /href="\/dashboard\/performance"/, 'and in their menu');
    } finally { delete process.env.PERFORMANCE_GROUPS; }
});
