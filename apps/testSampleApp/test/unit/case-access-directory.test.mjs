// @features: security-policies
// The people "who may" asks about (routes/caseAccess.ts, accessDirectory) on a side-by-side host: with no user manager
// listing its users, the application's resources (appServices.resources(), as the policies see them). Roadmap 3.8, fix 6.
import test from 'node:test';
import assert from 'node:assert/strict';

const { accessDirectory } = await import(new URL('../../../../packages/bpmn-web/dist/routes/caseAccess.js', import.meta.url).href);

const PEOPLE = [{ name: 'ann', groups: 'Employees', manager: 'bob' }, { name: 'bob', groups: ['Managers', 'ADMIN'] }, 'carol', { groups: 'nobody' }];
const serverWith = services => ({ configuration: { definitionsPath: '/nowhere' }, appDelegate: { getServicesProvider: async () => services } });
const reqWith = userManager => ({ app: { get: key => key === 'userManager' ? userManager : undefined } });

test('no user manager listing its users: the application\'s resources, each with its groups', async () => {
  for (const req of [reqWith(undefined), reqWith({ /* the host's, without listUsers */ })]) {
    const { users, admins } = await accessDirectory(req, serverWith({ resources: async () => PEOPLE }));
    assert.deepEqual(users, [
      { userName: 'ann', userGroups: ['Employees'] },
      { userName: 'bob', userGroups: ['Managers', 'ADMIN'] },
      { userName: 'carol', userGroups: [] },
    ]);
    assert.deepEqual(admins, ['bob']);
  }
});

test('a user manager that lists its users is still the one asked; no resources, no one', async () => {
  const manager = { listUsers: async () => [{ userName: 'dave', userGroups: ['Employees'] }] };
  const { users } = await accessDirectory(reqWith(manager), serverWith({ resources: async () => PEOPLE }));
  assert.deepEqual(users, [{ userName: 'dave', userGroups: ['Employees'] }]);
  assert.deepEqual((await accessDirectory(reqWith(undefined), serverWith({}))).users, []);
  assert.deepEqual((await accessDirectory(reqWith(undefined), serverWith({ resources: async () => { throw new Error('down'); } }))).users, []);
});
