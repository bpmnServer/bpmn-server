// The Analytics page's figures (src/analytics.js), from cases and waiting tasks as BPMN Server's API answers them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, duration, mayOpenAnalytics } from './analytics.js';

const now = new Date('2026-12-03T12:00:00Z').getTime();
const at = hoursAgo => new Date(now - hoursAgo * 3600000).toISOString();
const cases = [
  { id: '1', name: 'Leave Application', status: 'end', startedAt: at(50), endedAt: at(48), data: { approval: 'A' } },
  { id: '2', name: 'Leave Application', status: 'end', startedAt: at(30), endedAt: at(26), data: { approval: 'Reject' } },
  { id: '3', name: 'Leave Application', status: 'running', startedAt: at(5) },
  { id: '4', name: 'Assign Employee', status: 'end', startedAt: at(2), endedAt: at(2) },
  { id: '5', name: 'Assign Employee', status: 'terminated', startedAt: at(400) },
  { id: '6', name: 'Leave Application', status: 'end', startedAt: at(1), endedAt: at(1), test: true },
];
const waiting = [
  { name: 'Approve', process: 'Leave Application', instanceId: '3', startedAt: at(4) },
  { name: 'Review', process: 'Onboarding', instanceId: '7', startedAt: at(72) },
];

test('totals: the cases, running, done, their average time; a test run is not counted', () => {
  const { totals } = analyze(cases, waiting, { now });
  assert.deepEqual({ ...totals, average: Math.round(totals.average / 3600000) },
    { cases: 5, running: 1, done: 3, startedRecently: 4, average: 2, waiting: 2, overdue: 1 });
});

test('by process: most cases first, with their average time', () => {
  const [leave, assign] = analyze(cases, [], { now }).processes;
  assert.deepEqual([leave.name, leave.total, leave.running, leave.done, leave.average / 3600000], ['Leave Application', 3, 1, 2, 3]);
  assert.deepEqual([assign.name, assign.done, assign.other], ['Assign Employee', 1, 1]);
});

test('leave requests: approved, rejected, open', () => {
  assert.deepEqual(analyze(cases, [], { now }).leaves, { total: 3, approved: 1, rejected: 1, open: 1 });
});

test('started per day, the last days, today last', () => {
  const perDay = analyze(cases, [], { now, days: 3 }).perDay;
  assert.equal(perDay.length, 3);
  assert.equal(perDay.reduce((a, d) => a + d.started, 0), 4);
});

test('waiting tasks: the longest waiting first', () => {
  const { tasks, longest } = analyze(cases, waiting, { now });
  assert.deepEqual(tasks.map(t => t.task), ['Review', 'Approve']);
  assert.equal(longest[0].instanceId, '7');
});

test('durations, short; Analytics is for HR Administrators and Managers', () => {
  assert.deepEqual([duration(30 * 60000), duration(5 * 3600000), duration(3 * 86400000), duration(null)], ['30 min', '5 h', '3 days', '—']);
  assert.deepEqual(['HR Administrator', 'Manager', 'Employee'].map(role => mayOpenAnalytics({ role })), [true, true, false]);
});
