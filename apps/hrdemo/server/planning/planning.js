// Resource planning, the prototype (C:/bp/or-tools/design.md): its tables are the JSON files beside this one; no database.
// HR's skills, employee skills and working calendars (with absences), the Estimating Module's estimates, and the stored
// assignments (Table 8). From them: an employee's capacity on a date, availability (Table 7: capacity - absences -
// assignments), and the work demand (Input A: OWF's open steps joined with their estimates, less what is assigned).
import fs from 'node:fs';
import path from 'node:path';
import { employees } from '../data.js';

// the seed tables are this folder's (in git, as they start); the working ones the demo reads and writes are data/planning
// (beside the HR users, not in git), copied from the seeds the first time; PLANNING_DATA names another folder (a test's)
const SEEDS = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const HERE = process.env.PLANNING_DATA || path.resolve(SEEDS, '..', '..', 'data', 'planning');
function ensure(folder) {
  if (folder !== HERE || fs.existsSync(path.join(folder, 'assignments.json'))) return;
  fs.mkdirSync(folder, { recursive: true });
  for (const f of fs.readdirSync(SEEDS).filter(f => f.endsWith('.json')))
    if (!fs.existsSync(path.join(folder, f))) fs.copyFileSync(path.join(SEEDS, f), path.join(folder, f));
}
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** A table: its file read each time (an edit shows at once). */
export function table(name, folder = HERE) {
  ensure(folder);
  return JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`), 'utf8'));
}
/** Table 8 written (approving a plan): the whole list, replacing the file's. */
export function saveAssignments(assignments, folder = HERE) {
  const file = path.join(folder, 'assignments.json');
  const doc = table('assignments', folder);
  fs.writeFileSync(file, JSON.stringify({ ...doc, assignments }, null, 2) + '\n');
}

/** The dates from `start` to `end`, inclusive (YYYY-MM-DD). */
export function datesOf(start, end) {
  const out = [];
  for (let d = new Date(start + 'T00:00:00Z'); d <= new Date(end + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** An employee's working hours on a date: their calendar's weekday hours, none on a holiday. */
export function capacity(employeeId, date, folder = HERE) {
  const { calendars, employeeCalendars } = table('calendars', folder);
  const calendar = calendars.find(c => c.calendarId === (employeeCalendars[employeeId] ?? employeeCalendars['*']));
  if (!calendar || calendar.holidays?.includes(date)) return 0;
  return calendar.weekHours[DAYS[new Date(date + 'T00:00:00Z').getUTCDay()]] ?? 0;
}

/**
 * Table 7, derived: each active employee's hours on each date of the horizon: capacity, absence, assigned (the stored
 * assignments not cancelled, `except` those being replanned), available (what is left, never below 0).
 */
export function availability(start, end, { except = new Set(), folder = HERE } = {}) {
  const { absences } = table('calendars', folder);
  const { assignments } = table('assignments', folder);
  const rows = [];
  for (const e of employees.filter(e => e.status === 'Active'))
    for (const date of datesOf(start, end)) {
      const capacityHours = capacity(e.employeeId, date, folder);
      const absenceHours = absences.filter(a => a.employeeId === e.employeeId && a.date === date).reduce((n, a) => n + a.hours, 0);
      const assignedHours = assignments.filter(a => a.employeeId === e.employeeId && a.date === date && a.status !== 'Cancelled' && !except.has(a.assignmentId))
        .reduce((n, a) => n + a.hours, 0);
      rows.push({ employeeId: e.employeeId, date, capacityHours, absenceHours, assignedHours,
        availableHours: Math.max(0, capacityHours - absenceHours - assignedHours) });
    }
  return rows;
}

/** Input B: each active employee with their skills. */
export function resources(folder = HERE) {
  const { employeeSkills } = table('employeeSkills', folder);
  return employees.filter(e => e.status === 'Active').map(e => ({
    employeeId: e.employeeId, name: `${e.firstName} ${e.lastName}`,
    skills: employeeSkills.filter(s => s.employeeId === e.employeeId).map(s => s.skillId),
  })).filter(r => r.skills.length);
}

/**
 * Input A: OWF's open steps (`tasks`: { itemId, instanceId, processId, taskId, projectId, targetId, dueDate, priority,
 * availableAt }) joined with their estimates, one demand per step and skill, less the hours already assigned to it.
 */
export function demand(tasks, { except = new Set(), folder = HERE } = {}) {
  const { estimates } = table('estimates', folder);
  const { assignments } = table('assignments', folder);
  const out = [];
  for (const t of tasks)
    for (const e of estimates.filter(x => x.processId === t.processId && x.taskId === t.taskId)) {
      const assigned = assignments.filter(a => a.itemId === t.itemId && a.skillId === e.skillId && a.status !== 'Cancelled' && !except.has(a.assignmentId))
        .reduce((n, a) => n + a.hours, 0);
      const hours = Math.max(0, e.hours - assigned);
      if (hours) out.push({ demandId: `${t.itemId}:${e.skillId}`, itemId: t.itemId, skillId: e.skillId, hours,
        earliestStart: t.availableAt ?? null, dueDate: t.dueDate ?? null, priority: t.priority ?? 1, projectId: t.projectId ?? null, targetId: t.targetId ?? null });
    }
  return out;
}
