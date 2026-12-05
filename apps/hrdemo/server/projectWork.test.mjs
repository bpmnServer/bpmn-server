// Project work (server/projectWork.js): who is responsible for a role on a part, set there or inherited from above; a
// person is the task's assignee, a team or a group is offered it; team members have the team's workflow group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { responsibleFor, projectWork, pathOf, teamGroupsOf, teamList, scopes } from './projectWork.js';

test('set on the part: it, not the one above', () => {
  const r = responsibleFor('PRJ-001', 'web-front-end', 'Delivery Team');
  assert.equal(r.kind, 'team');
  assert.equal(r.teamId, 'web');
  assert.deepEqual(r.groups, ['team:web']);
  assert.equal(r.inherited, false);
});
test('inherited from the part above, then from the project', () => {
  const r = responsibleFor('PRJ-001', 'core-ledger', 'Delivery Team');
  assert.equal(r.teamId, 'core');
  assert.equal(r.from, 'build');
  assert.equal(r.inherited, true);
  const owner = responsibleFor('PRJ-001', 'core-ledger', 'Business Owner');
  assert.equal(owner.assignee, 'sarah.chen', 'a person: the assignee, by their sign-in name');
  assert.equal(owner.from, null, "the project's");
});
test('one that does not reach below applies to its own part only', () => {
  assert.equal(responsibleFor('PRJ-001', 'go-live', 'Business Owner').assignee, 'michael.brown');
});
test('no one, no such project, no such part: null', () => {
  assert.equal(responsibleFor('PRJ-001', 'build', 'Auditor'), null);
  assert.equal(responsibleFor('PRJ-999', null, 'Business Owner'), null);
  assert.equal(responsibleFor('PRJ-001', 'nowhere', 'Business Owner'), null);
});
test('the breakdown, with who is responsible for each role on each part; a part\'s path; team groups', () => {
  const work = projectWork('PRJ-001');
  const build = work.root.parts.find(p => p.partId === 'build');
  assert.deepEqual(build.parts.map(p => p.partId), ['core-ledger', 'web-front-end', 'crm-integration']);
  assert.equal(build.responsible.find(r => r.role === 'Delivery Team').name, 'Core Team');
  assert.equal(pathOf('PRJ-001', 'web-front-end'), 'Core Banking Platform Modernization › Build › Web front end');
  assert.deepEqual(teamGroupsOf('EMP-013'), ['team:web', 'team:data']);
  assert.ok(teamList().find(t => t.teamId === 'web').responsibleFor.some(r => r.role === 'Delivery Team'));
});

test("the scopes, for OWF's Task List: each project and its parts, a tree by id", () => {
  const list = scopes();
  const web = list.find(s => s.id === 'PRJ-001/web-front-end');
  assert.equal(web.path, 'Core Banking Platform Modernization › Build › Web front end');
  assert.equal(web.parentId, 'PRJ-001/build');
  assert.equal(list.find(s => s.id === 'PRJ-001/build').parentId, 'PRJ-001/');
  assert.equal(list.find(s => s.id === 'PRJ-001/').depth, 0);
  assert.ok(list.some(s => s.id === 'PRJ-006/'), 'a project with no breakdown is a scope too');
});
