// Project work (3.9, from the Project Work prototype, bpmn-internal/prototypes/project-work): a project's breakdown (its
// parts), the resources that do its work (people, teams, groups) and who is responsible for what. Three relations: work is
// ON a part, work is ASSIGNED TO a resource, a resource is RESPONSIBLE FOR a role on a part. All of it is the HR
// application's: the workflows ask it who is responsible (appServices.responsibleFor, the policy ProjectRole), and the
// tasks go there. In memory, reset on every start, as the rest of the demo's data.
import { employees, projects } from './data.js';

/** A project's breakdown: each part its id, name, the part it is under (none: the project itself). */
export const parts = [
  // Core Banking Platform Modernization
  { projectId: 'PRJ-001', partId: 'discovery', name: 'Discovery', parentId: null },
  { projectId: 'PRJ-001', partId: 'build', name: 'Build', parentId: null },
  { projectId: 'PRJ-001', partId: 'core-ledger', name: 'Core ledger', parentId: 'build' },
  { projectId: 'PRJ-001', partId: 'web-front-end', name: 'Web front end', parentId: 'build' },
  { projectId: 'PRJ-001', partId: 'crm-integration', name: 'CRM integration', parentId: 'build' },
  { projectId: 'PRJ-001', partId: 'test', name: 'Test', parentId: null },
  { projectId: 'PRJ-001', partId: 'go-live', name: 'Go-live', parentId: null },
  // Customer Data Platform
  { projectId: 'PRJ-002', partId: 'ingestion', name: 'Data ingestion', parentId: null },
  { projectId: 'PRJ-002', partId: 'profiles', name: 'Customer profiles', parentId: null },
  { projectId: 'PRJ-002', partId: 'dashboards', name: 'Dashboards', parentId: 'profiles' },
];

/** Teams: a lead allocates their work; any member may take it. Each is a workflow group, `team:<teamId>`. */
export const teams = [
  { teamId: 'core', name: 'Core Team', leadId: 'EMP-003', memberIds: ['EMP-003', 'EMP-004', 'EMP-009'] },
  { teamId: 'web', name: 'Web Team', leadId: 'EMP-007', memberIds: ['EMP-007', 'EMP-013', 'EMP-011'] },
  { teamId: 'data', name: 'Data Team', leadId: 'EMP-013', memberIds: ['EMP-013', 'EMP-010'] },
];

/**
 * Who is responsible for a role on a part (partId null: the whole project). A resource is a person (an employee), a team
 * or a group (a workflow group: any member claims). It reaches the parts below, unless `below` is false; one set lower
 * overrides it there.
 */
export const responsibilities = [
  { projectId: 'PRJ-001', partId: null, role: 'Business Owner', resource: { kind: 'person', employeeId: 'EMP-001' } },
  { projectId: 'PRJ-001', partId: null, role: 'Project Manager', resource: { kind: 'person', employeeId: 'EMP-002' } },
  { projectId: 'PRJ-001', partId: null, role: 'Reviewer', resource: { kind: 'group', group: 'Manager' } },
  { projectId: 'PRJ-001', partId: 'build', role: 'Delivery Team', resource: { kind: 'team', teamId: 'core' } },
  { projectId: 'PRJ-001', partId: 'web-front-end', role: 'Delivery Team', resource: { kind: 'team', teamId: 'web' } },
  { projectId: 'PRJ-001', partId: 'web-front-end', role: 'Reviewer', resource: { kind: 'person', employeeId: 'EMP-003' } },
  { projectId: 'PRJ-001', partId: 'go-live', role: 'Business Owner', resource: { kind: 'person', employeeId: 'EMP-008' }, below: false },
  { projectId: 'PRJ-002', partId: null, role: 'Business Owner', resource: { kind: 'person', employeeId: 'EMP-001' } },
  { projectId: 'PRJ-002', partId: null, role: 'Project Manager', resource: { kind: 'person', employeeId: 'EMP-005' } },
  { projectId: 'PRJ-002', partId: null, role: 'Delivery Team', resource: { kind: 'team', teamId: 'data' } },
  { projectId: 'PRJ-002', partId: 'dashboards', role: 'Delivery Team', resource: { kind: 'team', teamId: 'web' } },
  { projectId: 'PRJ-002', partId: null, role: 'Reviewer', resource: { kind: 'group', group: 'Manager' } },
];

/** The roles a project's processes name. */
export const ROLES = ['Business Owner', 'Project Manager', 'Delivery Team', 'Reviewer'];

/** An employee's sign-in name: their mail name (david.kim@company.com: david.kim), as the demo's users have it. */
export const userNameOf = employeeId => {
  const employee = employees.find(e => e.employeeId === employeeId);
  return employee?.email ? String(employee.email).split('@')[0] : null;
};
const nameOf = employeeId => {
  const e = employees.find(x => x.employeeId === employeeId);
  return e ? `${e.firstName} ${e.lastName}` : employeeId;
};

/** A resource in words, and as a task is given to it: a person is its assignee; a team or a group is offered it. */
export function describe(resource) {
  if (!resource) return null;
  if (resource.kind === 'person')
    return { kind: 'person', name: nameOf(resource.employeeId), employeeId: resource.employeeId, assignee: userNameOf(resource.employeeId), groups: [] };
  if (resource.kind === 'team') {
    const team = teams.find(t => t.teamId === resource.teamId);
    return { kind: 'team', name: team?.name ?? resource.teamId, teamId: resource.teamId, lead: team ? nameOf(team.leadId) : null, assignee: null, groups: [`team:${resource.teamId}`] };
  }
  return { kind: 'group', name: resource.group, assignee: null, groups: [resource.group] };
}

/** The parts from `partId` up to the project: [part, its parent, ..., null (the project)]. */
function upwards(projectId, partId) {
  const chain = [];
  let at = partId ? parts.find(p => p.projectId === projectId && p.partId === partId) : null;
  if (partId && !at) return null;
  while (at) { chain.push(at.partId); at = at.parentId ? parts.find(p => p.projectId === projectId && p.partId === at.parentId) : null; }
  chain.push(null);
  return chain;
}

/**
 * Who is responsible for `role` on a part: the one set on it, else the nearest above it that reaches below. Answers the
 * resource described, where it was set (`from`: a part, or null for the project) and whether it is inherited; null when
 * no one is (or no such project or part).
 */
export function responsibleFor(projectId, partId, role) {
  if (!projects.some(p => p.projectId === projectId)) return null;
  const chain = upwards(projectId, partId || null);
  if (!chain) return null;
  for (const [i, at] of chain.entries()) {
    const found = responsibilities.find(r => r.projectId === projectId && (r.partId ?? null) === at && r.role === role && (i === 0 || r.below !== false));
    if (found) return { ...describe(found.resource), role, from: at, inherited: i > 0 };
  }
  return null;
}

/** A project's breakdown as a tree, each part with who is responsible for each role there (set or inherited). */
export function projectWork(projectId) {
  const project = projects.find(p => p.projectId === projectId);
  if (!project) return null;
  const node = partId => {
    const part = partId ? parts.find(p => p.projectId === projectId && p.partId === partId) : null;
    return {
      partId, name: part ? part.name : project.name,
      responsible: ROLES.map(role => ({ role, ...(responsibleFor(projectId, partId, role) ?? { kind: null }) })),
      parts: parts.filter(p => p.projectId === projectId && p.parentId === partId).map(p => node(p.partId)),
    };
  };
  return { projectId, name: project.name, roles: ROLES, root: node(null) };
}

/** A part's path, for a task to say where it belongs: Core Banking Platform Modernization › Build › Web front end. */
export function pathOf(projectId, partId) {
  const project = projects.find(p => p.projectId === projectId);
  if (!project) return null;
  const chain = upwards(projectId, partId || null);
  if (!chain) return null;
  return [project.name, ...chain.filter(Boolean).reverse().map(id => parts.find(p => p.projectId === projectId && p.partId === id).name)].join(' › ');
}

/**
 * Where work belongs, for OWF's Task List (ui-shell.json's scope: from projectId and partId): every project and its parts,
 * as a tree; each id `<projectId>/<partId>` (the project itself: `<projectId>/`), its path, depth and the one above it.
 */
export function scopes() {
  const list = [];
  for (const project of projects) {
    list.push({ id: `${project.projectId}/`, path: project.name, depth: 0, parentId: null });
    const walk = (parentId, depth) => {
      for (const part of parts.filter(p => p.projectId === project.projectId && p.parentId === parentId)) {
        list.push({ id: `${project.projectId}/${part.partId}`, path: pathOf(project.projectId, part.partId), depth,
          parentId: `${project.projectId}/${parentId ?? ''}` });
        walk(part.partId, depth + 1);
      }
    };
    walk(null, 1);
  }
  return list;
}

/** The workflow groups an employee has by their teams: `team:<teamId>` for each team they are a member of. */
export function teamGroupsOf(employeeId) {
  return teams.filter(t => t.memberIds.includes(employeeId)).map(t => `team:${t.teamId}`);
}

/** The teams, for the Resources view: each with its lead and members by name, and what it is responsible for. */
export function teamList() {
  return teams.map(t => ({
    teamId: t.teamId, name: t.name, lead: nameOf(t.leadId), members: t.memberIds.map(id => ({ employeeId: id, name: nameOf(id), userName: userNameOf(id) })),
    responsibleFor: responsibilities.filter(r => r.resource.kind === 'team' && r.resource.teamId === t.teamId)
      .map(r => ({ role: r.role, path: pathOf(r.projectId, r.partId), projectId: r.projectId, partId: r.partId })),
  }));
}
