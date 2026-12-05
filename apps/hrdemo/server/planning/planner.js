// The Resource Planner (C:/bp/or-tools/design.md, sections 5, 10, 11): OWF's open steps, their estimates, HR's people,
// skills and calendars, and the stored assignments, consolidated into the three planning inputs; solved by the OR-Tools
// service (PLANNING_URL, its POST /planning/solve), else by a simple built-in planner that says so; the proposal kept
// until it is approved, which writes assignments.json (Table 8). OWF is read, never changed: a step's BPMN assignee is
// not touched by its resource assignments.
import crypto from 'node:crypto';
import { table, saveAssignments, availability, resources, demand } from './planning.js';
import { pathOf } from '../projectWork.js';

const proposals = new Map();              // planId -> the proposal, until approved (a prototype: in memory)
const fingerprint = () => crypto.createHash('sha256').update(JSON.stringify(table('assignments').assignments)).digest('hex');

/**
 * OWF's open user tasks with what planning needs: their process and step, their case's project and part (projectId,
 * partId in its data), when they became available, when they are due. `owf`: the server (its dataStore is read).
 */
export async function openSteps(owf) {
  const instances = await owf.dataStore.findInstances({ status: 'running' }, 'full');
  const steps = [];
  for (const instance of instances ?? [])
    for (const item of instance.items ?? [])
      if (item.type === 'bpmn:UserTask' && item.status === 'wait')
        steps.push({
          itemId: item.id, instanceId: instance.id, processId: instance.name, taskId: item.elementId, name: item.name || item.elementId,
          projectId: instance.data?.projectId ?? null, targetId: instance.data?.projectId ? `${instance.data.projectId}/${instance.data.partId ?? ''}` : null,
          where: instance.data?.projectId ? pathOf(instance.data.projectId, instance.data.partId || null) : null,
          availableAt: item.startedAt ? new Date(item.startedAt).toISOString().slice(0, 10) : null,
          dueDate: item.dueDate ? new Date(item.dueDate).toISOString().slice(0, 10) : null,
          priority: Number(item.priority) || 1, assignee: item.assignee ?? null, candidateGroups: item.candidateGroups ?? [],
        });
  return steps;
}

/** Assignments a replan of this scope and horizon may move: not locked, not done or cancelled, within both. */
function flexible(assignments, { start, end, projectId, steps }) {
  const inScope = new Set(steps.map(s => s.itemId));
  return assignments.filter(a => !a.locked && ['Proposed', 'Committed'].includes(a.status) && a.date >= start && a.date <= end && inScope.has(a.itemId)
    && (!projectId || steps.find(s => s.itemId === a.itemId)?.projectId === projectId));
}

/** A plan for a scope and horizon: the proposal (not saved: approve it). */
export async function plan(owf, { start, end, projectId = null, allowLate = false } = {}) {
  const all = await openSteps(owf);
  const steps = all.filter(s => !projectId || s.projectId === projectId);
  const stored = table('assignments').assignments;
  const released = flexible(stored, { start, end, projectId, steps });
  const except = new Set(released.map(a => a.assignmentId));
  const request = {
    solver: 'min-cost-flow', horizon: { start, end },
    demands: demand(steps, { except }), resources: resources(),
    availability: availability(start, end, { except }).filter(r => r.availableHours > 0).map(r => ({ employeeId: r.employeeId, date: r.date, hours: r.availableHours })),
    policy: { allowLateAllocation: allowLate, preferEarlierDates: true },
  };
  const result = await solveWith(request);
  const planId = crypto.randomUUID();
  const proposal = { planId, createdAt: new Date().toISOString(), scope: { start, end, projectId, allowLate }, basedOn: fingerprint(),
    released: released.map(a => a.assignmentId), steps, request, result };
  proposals.set(planId, proposal);
  return proposal;
}

/** The solver: the OR-Tools service, else the built-in planner (said in `solver`). */
async function solveWith(request) {
  const url = (process.env.PLANNING_URL || 'http://127.0.0.1:8095').replace(/\/$/, '') + '/planning/solve';
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request), signal: AbortSignal.timeout(15_000) });
    if (res.ok) return await res.json();
    const answer = await res.json().catch(() => ({}));
    throw new Error(answer.error ?? `the planning service answered ${res.status}`);
  }
  catch (error) {
    if (error?.name === 'TypeError' || error?.cause?.code === 'ECONNREFUSED' || error?.name === 'TimeoutError')
      return { ...builtIn(request), solver: 'built-in (the OR-Tools service is not running)' };
    throw error;
  }
}

/**
 * The stand-in when the OR-Tools service is not there: each demand, most urgent first, takes the earliest hours of
 * whoever has the skill, within its dates. Feasible, not optimal.
 */
export function builtIn({ demands, resources: people, availability: rows, policy = {} }) {
  const left = new Map(rows.map(r => [`${r.employeeId}|${r.date}`, r.hours]));
  const skills = new Map(people.map(p => [p.employeeId, new Set(p.skills)]));
  const dates = [...new Set(rows.map(r => r.date))].sort();
  const order = [...demands].sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1) || String(a.dueDate ?? '9').localeCompare(String(b.dueDate ?? '9')));
  const assignments = [], unallocatedDemand = [];
  for (const d of order) {
    let need = d.hours;
    for (const date of dates) {
      if (!need) break;
      if (d.earliestStart && date < d.earliestStart) continue;
      if (d.dueDate && date > d.dueDate && !policy.allowLateAllocation) continue;
      for (const [employeeId, has] of skills) {
        if (!need) break;
        if (!has.has(d.skillId)) continue;
        const key = `${employeeId}|${date}`, free = left.get(key) ?? 0;
        if (!free) continue;
        const hours = Math.min(free, need);
        left.set(key, free - hours); need -= hours;
        assignments.push({ demandId: d.demandId, itemId: d.itemId, employeeId, skillId: d.skillId, date, hours });
      }
    }
    if (need) unallocatedDemand.push({ demandId: d.demandId, itemId: d.itemId, skillId: d.skillId, hours: need });
  }
  const required = demands.reduce((n, d) => n + d.hours, 0), allocated = assignments.reduce((n, a) => n + a.hours, 0);
  return { status: 'FEASIBLE', assignments, unallocatedDemand, lateAllocations: [], objective: null, utilization: [],
    summary: { requiredHours: required, allocatedHours: allocated, unallocatedHours: required - allocated } };
}

/**
 * A proposal approved (section 10, steps 11 and 12): only if the stored assignments are as they were when it was made
 * (else stale: plan again); the assignments it replaces cancelled, its own written Committed.
 */
export function approve(planId, by) {
  const proposal = proposals.get(planId);
  if (!proposal) throw Object.assign(new Error('No such plan: plan again'), { status: 404 });
  if (proposal.basedOn !== fingerprint()) { proposals.delete(planId); throw Object.assign(new Error('The assignments changed since this plan was made: plan again'), { status: 409 }); }
  const released = new Set(proposal.released);
  const now = new Date().toISOString();
  const kept = table('assignments').assignments.map(a => released.has(a.assignmentId) ? { ...a, status: 'Cancelled', supersededBy: planId } : a);
  const added = proposal.result.assignments.map(a => ({ assignmentId: crypto.randomUUID(), itemId: a.itemId, employeeId: a.employeeId, skillId: a.skillId,
    date: a.date, hours: a.hours, status: 'Committed', locked: false, planId, approvedBy: by ?? null, approvedAt: now }));
  saveAssignments([...kept, ...added]);
  proposals.delete(planId);
  return { planId, added: added.length, cancelled: released.size };
}

/** An assignment locked (kept as it is by a replan) or freed. */
export function lock(assignmentId, locked) {
  const list = table('assignments').assignments;
  const a = list.find(x => x.assignmentId === assignmentId);
  if (!a) throw Object.assign(new Error('No such assignment'), { status: 404 });
  a.locked = !!locked;
  saveAssignments(list);
  return a;
}
