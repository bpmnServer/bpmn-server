// @features: performance-dashboard
// Performance (docs/design/scheduling-performance.md §4): how long cases and their steps take over a range; a task's
// waiting and working from its case's history; on time, escalated, open; test runs left out; the cap said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { performanceReport, spread, mayMeasure } from '../../../../packages/bpmn-web/dist/routes/performance.js';

const H = 3600000;
const now = new Date(Date.UTC(2026, 0, 31, 12));
const at = h => new Date(now.getTime() - h * H);   // h hours ago
const decision = (h, seq, action) => ({ type: 'decision', date: at(h), seq, action, message: `seq: ${seq}   x\naction: ${action}` });

/** A leave case: started `start` hours ago; Approve offered, claimed after `wait` hours, done after `work` more; ended. */
function leave(id, start, wait, work, { escalated = false, due = null, status = 'end' } = {}) {
    const claimed = start - wait, done = claimed - work;
    return {
        id, name: 'Leave', status, startedAt: at(start), endedAt: status === 'running' ? null : at(done),
        items: [
            { id: `${id}-1`, seq: 1, elementId: 'Start', name: 'Leave requested', type: 'bpmn:StartEvent', status: 'end', startedAt: at(start), endedAt: at(start) },
            { id: `${id}-2`, seq: 2, elementId: 'Approve', name: 'Approve', type: 'bpmn:UserTask', status: status === 'running' ? 'wait' : 'end', startedAt: at(start),
                endedAt: status === 'running' ? null : at(done), assignee: 'bob', candidateGroups: ['Managers'], ...(due != null ? { dueDate: at(due) } : {}) },
        ],
        logs: [decision(start, 2, 'offered: Managers'), decision(claimed, 2, 'claimed: bob'), ...(escalated ? [decision(claimed - 1, 2, 'escalated: carol')] : [])],
    };
}

const store = cases => ({ dataStore: { findInstances: async (filter, options) => {
    const from = filter.$or[0].endedAt.$gte;
    const found = cases.filter(c => (c.status === 'running' || (c.endedAt && c.endedAt >= from)) && (!filter.name || c.name === filter.name))
        .sort((a, b) => b.startedAt - a.startedAt);
    return found.slice(0, options.limit);
} } });

test('the median and the 90th percentile, by nearest rank', () => {
    assert.deepEqual(spread([]), { n: 0, median: null, p90: null });
    assert.deepEqual(spread([5]), { n: 1, median: 5, p90: 5 });
    assert.deepEqual(spread([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), { n: 10, median: 5, p90: 9 });
});

test("cases and their steps: duration, waiting and working from the history, on time, escalated, open now; test runs left out", async () => {
    const cases = [
        leave('a', 30, 2, 4, { due: 20 }),                 // waits 2 h, works 4 h; done 24 h ago, due 20 h ago: on time
        leave('b', 50, 6, 10, { due: 40, escalated: true }), // waits 6 h, works 10 h; done 34 h ago, due 40 h ago: late
        leave('c', 20, 1, 2),
        leave('d', 10, 3, 0, { status: 'running' }),       // still open: claimed 7 h ago
        { ...leave('test-x', 5, 1, 1), id: 'test-x' },     // a test run
        leave('old', 2000, 1, 1),                          // ended before the range
    ];
    const r = await performanceReport(store(cases), { from: at(24 * 30), to: now }, now);
    assert.equal(r.cases, 4, 'the old one ended before the range; the test run left out');
    assert.equal(r.capped, false);
    const [leaveModel] = r.models;
    assert.deepEqual([leaveModel.model, leaveModel.started, leaveModel.finished, leaveModel.running, leaveModel.stopped], ['Leave', 4, 3, 1, 0]);
    assert.deepEqual(leaveModel.duration, { n: 3, median: 6 * H, p90: 16 * H });
    assert.equal(leaveModel.trend.reduce((a, n) => a + n, 0), 3, 'each finished case in one period');
    const approve = r.steps.find(s => s.elementId === 'Approve');
    assert.equal(approve.done, 3);
    assert.deepEqual(approve.waiting, { n: 3, median: 2 * H, p90: 6 * H });
    assert.deepEqual(approve.working, { n: 3, median: 4 * H, p90: 10 * H });
    assert.deepEqual(approve.total, { n: 3, median: 6 * H, p90: 16 * H });
    assert.equal(approve.open, 1);
    assert.equal(approve.oldest, 10 * H);
    assert.deepEqual(approve.onTime, { due: 2, met: 1 });
    assert.equal(approve.escalated, 1);
    assert.ok(!r.steps.some(s => s.elementId === 'Start'), 'events are not steps here');
    // with the test runs
    assert.equal((await performanceReport(store(cases), { from: at(24 * 30), includeTests: true }, now)).cases, 5);
});

test('the cap: the newest cases only, and said', async () => {
    const many = Array.from({ length: 5 }, (_, i) => leave(`c${i}`, 10 + i, 1, 1));
    const r = await performanceReport(store(many), { from: at(24 * 7), cap: 3 }, now);
    assert.equal(r.cases, 3);
    assert.equal(r.capped, true);
});

test("each person's and group's: a person's working time and the tasks theirs at the end; a group's waiting; open now", async () => {
    const cases = [leave('a', 30, 2, 4), leave('b', 50, 6, 10, { escalated: true }), leave('d', 10, 3, 0, { status: 'running' })];
    const r = await performanceReport(store(cases), { from: at(24 * 30), byPerson: true }, now);
    const of = (who, kind) => r.people.find(p => p.who === who && p.kind === kind);
    // a: bob 4 h; b: bob 1 h, then carol from the escalation (9 h), carol's at the end
    assert.deepEqual([of('bob', 'person').done, of('bob', 'person').time.n], [1, 2]);
    assert.equal(of('carol', 'person').done, 1);
    assert.deepEqual([of('Managers', 'group').done, of('Managers', 'group').time.median], [2, 2 * H]);
    assert.equal(of('bob', 'person').open, 1, 'd: claimed by bob, still open');
    assert.equal((await performanceReport(store(cases), { from: at(24 * 30) }, now)).people, undefined, 'off unless asked');
});

test('whom Performance is for: administrators, designers, the groups PERFORMANCE_GROUPS names', () => {
    const before = process.env.PERFORMANCE_GROUPS;
    try {
        process.env.PERFORMANCE_GROUPS = 'Managers, Ops';
        assert.equal(mayMeasure({ userGroups: ['Staff'] }), false);
        assert.equal(mayMeasure({ userGroups: ['Ops'] }), true);
        assert.equal(mayMeasure({ userGroups: 'Staff,Managers' }), true, 'groups as a list in text');
        assert.equal(mayMeasure(null), false);
    } finally { if (before === undefined) delete process.env.PERFORMANCE_GROUPS; else process.env.PERFORMANCE_GROUPS = before; }
});
