// @features: instance-page
// A case's timeline (docs/design/case-timeline.md §3): its steps over time from its items, its history's verbs and its
// messages: a task waiting then worked on, a segment per person, the policies' marks, a running case to now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { caseTimeline } from '../../../../packages/bpmn-web/dist/routes/caseTimeline.js';

const at = h => new Date(Date.UTC(2026, 0, 5, 9) + h * 3600000).toISOString();   // Mon 5 Jan 09:00 UTC, plus hours
const decision = (h, seq, action, why = []) => ({ type: 'decision', date: at(h), seq, action, message: `seq: ${seq}   x\naction: ${action}${why.length ? '\nwhy:\n' + why.map(w => '    ' + w).join('\n') : ''}` });

const instance = { id: 'c1', startedAt: at(0), endedAt: at(73), status: 'end' };
const items = [
    { id: 'i1', seq: 1, elementId: 'Start', name: 'Leave requested', type: 'bpmn:StartEvent', status: 'end', startedAt: at(0), endedAt: at(0), userName: 'ann' },
    { id: 'i2', seq: 2, elementId: 'Approve', name: 'Approve', type: 'bpmn:UserTask', status: 'end', startedAt: at(0), endedAt: at(72), userName: 'carol',
        assignee: 'carol', candidateGroups: ['Managers'] },
    { id: 'i3', seq: 3, elementId: 'Record', name: 'Record in HR', type: 'bpmn:ServiceTask', status: 'end', startedAt: at(72), endedAt: at(72.05) },
];
const logs = [
    decision(0, 2, 'offered: Managers', ['policy Approval, rule "Who approves"']),
    decision(2, 2, 'claimed: bob'),
    decision(0, 2, 'timer set: Wed 7 Jan 2026 09:00', ['policy Approval, rule "Late approval goes up"', '2 days after the task was created (Mon 5 Jan 09:00)']),
    decision(48, 2, 'timer fired: Wed 7 Jan 2026 09:00'),
    decision(48, 2, 'escalated: carol', ['policy Approval, rule "Late approval goes up"']),
    decision(1, 2, 'is claimed by someone', []),            // a line of before: no verb, not drawn
];
const notifications = [{ createdAt: at(24), elementId: 'Approve', event: 'reminder', to: ['bob'], subject: 'A task waits', status: 'sent', policy: 'Approval', rule: 'Remind' }];

test('a task: waiting while offered, then a segment per person who had it; another step its span; ended', () => {
    const tl = caseTimeline({ instance, items, logs, notifications, now: new Date(at(100)) });
    assert.equal(tl.running, false);
    assert.equal(tl.start, at(0));
    assert.equal(tl.end, at(73));
    assert.deepEqual(tl.lanes.map(l => l.label), ['Leave requested', 'Approve', 'Record in HR']);
    const approve = tl.lanes[1].bars[0];
    assert.equal(approve.task, true);
    assert.deepEqual(approve.segments.map(s => [s.phase, s.who, s.from, s.to]), [
        ['waiting', 'Managers', at(0), at(2)],
        ['working', 'bob', at(2), at(48)],
        ['working', 'carol', at(48), at(72)]]);
    assert.deepEqual(approve.said.map(s => s.text), ['started', 'offered: Managers', 'claimed: bob', 'escalated: carol', 'ended, by carol']);
    const record = tl.lanes[2].bars[0];
    assert.equal(record.task, false);
    assert.deepEqual(record.segments.map(s => s.phase), ['working']);
});

test("the policies' marks: from the history's verbs and the messages sent, in time order; a line without a verb is not one", () => {
    const tl = caseTimeline({ instance, items, logs, notifications });
    assert.deepEqual(tl.markers.map(m => [m.at, m.verb]), [[at(0), 'timer set'], [at(24), 'reminded'], [at(48), 'timer fired'], [at(48), 'escalated']]);
    const set = tl.markers[0];
    assert.equal(set.elementId, 'Approve');
    assert.deepEqual(set.why, ['policy Approval, rule "Late approval goes up"', '2 days after the task was created (Mon 5 Jan 09:00)']);
    assert.deepEqual(tl.markers[1].why, ['policy Approval, rule "Remind"', 'delivered']);
});

test('a running case: its open task runs to now, and the timeline to now; a task its model assigned works from its start', () => {
    const running = { id: 'c2', startedAt: at(0), status: 'running' };
    const open = [{ id: 'j1', seq: 1, elementId: 'Approve', name: 'Approve', type: 'bpmn:UserTask', status: 'wait', startedAt: at(0), assignee: 'bob' }];
    const tl = caseTimeline({ instance: running, items: open, logs: [], now: new Date(at(5)) });
    assert.equal(tl.running, true);
    assert.equal(tl.end, at(5));
    const bar = tl.lanes[0].bars[0];
    assert.equal(bar.open, true);
    assert.deepEqual(bar.segments.map(s => [s.phase, s.who, s.to]), [['working', 'bob', at(5)]]);
});

test('a task offered to one group saved as text ("legal", as a Camunda 8 model gives it): the name, not its letters', () => {
    const one = [{ id: 'j1', seq: 1, elementId: 'Legal', name: 'Legal review', type: 'bpmn:UserTask', status: 'wait', startedAt: at(0),
        candidateGroups: 'legal', candidateUsers: 'ada, grace' }];
    const tl = caseTimeline({ instance: { id: 'c2', startedAt: at(0), status: 'running' }, items: one, logs: [], notifications: [], now: new Date(at(1)) });
    assert.deepEqual(tl.lanes[0].bars[0].segments.map(s => s.who), ['ada, grace, legal']);
});
