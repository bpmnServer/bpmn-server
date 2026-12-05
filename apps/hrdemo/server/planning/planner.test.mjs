// The Resource Planner (server/planning/planner.js): OWF's open steps planned, a plan approved and kept, a replan that
// counts nothing twice, a locked assignment kept, a stale plan refused. On a copy of the tables (PLANNING_DATA), OWF a
// stand-in, the solver the built-in one (no OR-Tools service here: PLANNING_URL unreachable).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-'));
for (const f of fs.readdirSync(HERE).filter(f => f.endsWith('.json'))) fs.copyFileSync(path.join(HERE, f), path.join(dir, f));
process.env.PLANNING_DATA = dir;
process.env.PLANNING_URL = 'http://127.0.0.1:9';         // nothing there: the built-in planner
const { plan, approve, lock, openSteps } = await import('./planner.js');
const { table } = await import('./planning.js');

// OWF, a stand-in: one running case of Deliver Work Package on the web front end, its Design and Build waiting
const owf = { dataStore: { findInstances: async () => [{ id: 'C1', name: 'Deliver Work Package', status: 'running', data: { projectId: 'PRJ-001', partId: 'web-front-end' },
  items: [
    { id: 'I-design', elementId: 'Design', name: 'Design', type: 'bpmn:UserTask', status: 'wait', startedAt: '2026-12-07T09:00:00Z', dueDate: '2026-12-18T00:00:00Z' },
    { id: 'I-build', elementId: 'Build', name: 'Build', type: 'bpmn:UserTask', status: 'wait', startedAt: '2026-12-07T09:00:00Z' },
    { id: 'I-old', elementId: 'Prepare', type: 'bpmn:UserTask', status: 'end' },
  ] }] } };
const H = { start: '2026-12-07', end: '2026-12-18' };
const sum = list => list.reduce((n, a) => n + a.hours, 0);

test("the open steps: OWF's waiting user tasks, with their project, part and where they belong", async () => {
  const steps = await openSteps(owf);
  assert.deepEqual(steps.map(s => s.itemId), ['I-design', 'I-build']);
  assert.equal(steps[0].targetId, 'PRJ-001/web-front-end');
  assert.match(steps[0].where, /Build › Web front end/);
});

test('a plan: every hour of the estimates planned with the people who have the skill; nothing kept until approved', async () => {
  const p = await plan(owf, H);
  assert.match(p.result.solver, /built-in/);
  assert.equal(p.result.summary.requiredHours, 16 + 4 + 24, 'Design: 16 engineering + 4 documentation; Build: 24 front-end');
  assert.equal(p.result.summary.unallocatedHours, 0);
  const { employeeSkills } = table('employeeSkills');
  for (const a of p.result.assignments) assert.ok(employeeSkills.some(s => s.employeeId === a.employeeId && s.skillId === a.skillId), JSON.stringify(a));
  assert.equal(table('assignments').assignments.length, 0, 'not kept');
  const done = approve(p.planId, 'sarah.chen');
  assert.equal(done.added, p.result.assignments.length);
  assert.equal(sum(table('assignments').assignments), 44);
});

test('a replan counts nothing twice: the flexible assignments released and replaced, a locked one kept', async () => {
  const first = table('assignments').assignments;
  const locked = first.find(a => a.skillId === 'frontend');
  lock(locked.assignmentId, true);
  const p = await plan(owf, H);
  assert.equal(p.result.summary.requiredHours, 44 - locked.hours, 'the locked hours are not demand again');
  approve(p.planId, 'sarah.chen');
  const now = table('assignments').assignments;
  const live = now.filter(a => a.status !== 'Cancelled');
  assert.equal(sum(live), 44, 'still 44 hours: none twice');
  assert.ok(live.some(a => a.assignmentId === locked.assignmentId && a.locked), 'the locked one kept as it was');
  assert.equal(now.filter(a => a.status === 'Cancelled').length, first.length - 1, 'the others replaced, kept as cancelled');
});

test('a stale plan is refused: the assignments changed since it was made', async () => {
  const p = await plan(owf, H);
  const any = table('assignments').assignments.find(a => a.status !== 'Cancelled');
  lock(any.assignmentId, !any.locked);
  assert.throws(() => approve(p.planId, 'sarah.chen'), /changed since this plan was made/);
  assert.throws(() => approve('nothing', 'x'), /No such plan/);
});
