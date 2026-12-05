// Resource planning's API, for the Resource Planning page (Managers and HR): what is to be planned, a plan proposed,
// approved, an assignment locked. `owfOf()`: the workflow server, once it is running (its open steps are read).
import { employees, projects } from '../data.js';
import { table, availability, demand, resources } from './planning.js';
import { openSteps, plan, approve, lock } from './planner.js';

const may = req => (req.user?.userGroups ?? []).some(g => g === 'Manager' || g === 'HR');
const day = d => d.toISOString().slice(0, 10);
/** The horizon asked for, else from today, two weeks; never before today (no work is planned in the past). */
function horizon(query) {
  const today = day(new Date());
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.start ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(query.end ?? '') && query.start <= query.end)
    return { start: query.start < today ? today : query.start, end: query.end < today ? today : query.end };
  const end = new Date(); end.setUTCDate(end.getUTCDate() + 13);
  return { start: today, end: day(end) };
}
const handle = fn => async (req, res) => {
  if (!may(req)) return res.status(403).json({ error: 'Resource planning is for Managers and HR' });
  try { res.json(await fn(req)); }
  catch (error) { res.status(error?.status ?? 500).json({ error: error?.message ?? String(error) }); }
};

export function planningRoutes(app, owfOf) {
  const owf = () => { const s = owfOf(); if (!s) throw Object.assign(new Error('The workflow server is starting'), { status: 503 }); return s; };

  // what there is to plan, in a scope and horizon: the open steps with their demand, the people and their availability,
  // the assignments there
  app.get('/api/hr/planning', handle(async req => {
    const { start, end } = horizon(req.query);
    const projectId = req.query.project || null;
    const steps = (await openSteps(owf())).filter(s => !projectId || s.projectId === projectId);
    const { estimates } = table('estimates');
    const { skills } = table('skills');
    const planned = steps.filter(s => estimates.some(e => e.processId === s.processId && e.taskId === s.taskId));
    const names = Object.fromEntries(employees.map(e => [e.employeeId, `${e.firstName} ${e.lastName}`]));
    return {
      horizon: { start, end }, projectId,
      projects: projects.map(p => ({ projectId: p.projectId, name: p.name })),
      skills, names, steps: planned,
      demand: demand(planned), resources: resources(),
      availability: availability(start, end),
      assignments: table('assignments').assignments.filter(a => a.date >= start && a.date <= end && a.status !== 'Cancelled'),
    };
  }));
  app.post('/api/hr/planning/plan', handle(async req => {
    const { start, end } = horizon(req.body ?? {});
    return plan(owf(), { start, end, projectId: req.body?.project || null, allowLate: req.body?.allowLate === true });
  }));
  app.post('/api/hr/planning/approve', handle(async req => approve(String(req.body?.planId ?? ''), req.user?.userName)));
  app.post('/api/hr/planning/assignments/:id/lock', handle(async req => lock(req.params.id, req.body?.locked !== false)));
}
