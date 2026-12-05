// Resource planning's tables (JSON) and what is derived from them (server/planning/planning.js; C:/bp/or-tools/design.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { capacity, availability, resources, demand, datesOf, saveAssignments, table } from './planning.js';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
/** A copy of the tables, to change in a test. */
function copy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-'));
  for (const f of fs.readdirSync(HERE).filter(f => f.endsWith('.json'))) fs.copyFileSync(path.join(HERE, f), path.join(dir, f));
  return dir;
}

test('capacity: the calendar\'s weekday hours; none on a weekend or a holiday; a part-time calendar', () => {
  assert.equal(capacity('EMP-003', '2026-12-07'), 8, 'a Monday');
  assert.equal(capacity('EMP-003', '2026-12-12'), 0, 'a Saturday');
  assert.equal(capacity('EMP-003', '2026-12-25'), 0, 'a holiday');
  assert.equal(capacity('EMP-011', '2026-12-10'), 0, 'part-time: no Thursdays');
});

test('availability: capacity less absences less assignments (not cancelled, not those replanned)', () => {
  const dir = copy();
  saveAssignments([
    { assignmentId: 'A1', itemId: 'T1', employeeId: 'EMP-013', skillId: 'data', date: '2026-12-10', hours: 2, status: 'Committed', locked: false },
    { assignmentId: 'A2', itemId: 'T1', employeeId: 'EMP-013', skillId: 'data', date: '2026-12-10', hours: 2, status: 'Cancelled', locked: false },
  ], dir);
  const row = availability('2026-12-10', '2026-12-10', { folder: dir }).find(r => r.employeeId === 'EMP-013');
  assert.deepEqual(row, { employeeId: 'EMP-013', date: '2026-12-10', capacityHours: 8, absenceHours: 4, assignedHours: 2, availableHours: 2 });
  const replanned = availability('2026-12-10', '2026-12-10', { folder: dir, except: new Set(['A1']) }).find(r => r.employeeId === 'EMP-013');
  assert.equal(replanned.availableHours, 4, 'a flexible assignment being replanned releases its hours');
  assert.equal(availability('2026-12-09', '2026-12-09').find(r => r.employeeId === 'EMP-007').availableHours, 0, 'a full day\'s leave');
});

test('resources: active employees with skills; demand: a step\'s estimates, one per skill, less what is assigned', () => {
  assert.deepEqual(resources().find(r => r.employeeId === 'EMP-013').skills, ['frontend', 'data', 'testing']);
  assert.ok(!resources().some(r => r.employeeId === 'EMP-012'), 'not a terminated employee');
  const dir = copy();
  const steps = [{ itemId: 'I1', processId: 'Deliver Work Package', taskId: 'Design', projectId: 'PRJ-001', targetId: 'PRJ-001/web-front-end', dueDate: '2026-12-11' }];
  assert.deepEqual(demand(steps, { folder: dir }).map(d => [d.skillId, d.hours]), [['engineering', 16], ['documentation', 4]]);
  saveAssignments([{ assignmentId: 'A1', itemId: 'I1', employeeId: 'EMP-003', skillId: 'engineering', date: '2026-12-07', hours: 8, status: 'Committed', locked: true }], dir);
  assert.deepEqual(demand(steps, { folder: dir }).map(d => [d.skillId, d.hours]), [['engineering', 8], ['documentation', 4]], 'outstanding effort');
  assert.equal(table('assignments', dir).assignments.length, 1);
  assert.deepEqual(datesOf('2026-12-07', '2026-12-09'), ['2026-12-07', '2026-12-08', '2026-12-09']);
});
