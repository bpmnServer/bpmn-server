// @features: ui-shell
// The 3.9 Tasklist (/ui/tasks/, from the Tasklist prototype): the person's tasks in the sample's shape, with their form,
// instructions and case; what is done there (claim, complete, start) done on the server, as the person.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/bpmn-web/ui');
const MODEL = 'leave-request';
let web, staff;

test.before(async () => {
  web = await startWebApp({ isolated: true });
  staff = await web.login('staff');
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

const data = async () => JSON.parse((await staff.get('/ui/tasks/data/tasklist.json')).text);
const post = (to, json) => staff.request('POST', '/ui/tasks/data/' + to, { json });

test('its page, and the sample beside it', async () => {
  const page = await staff.get('/ui/tasks/');
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /tasklist\.js/);
  assert.equal((await staff.get('/ui/tasks/fixtures/tasklist.json')).status, 200);
});

test('the data has the sample\'s shape; Start lists what the person may start', async () => {
  const live = await data();
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'tasks/fixtures/tasklist.json'), 'utf8'));
  for (const key of Object.keys(sample).filter(k => k !== 'about')) assert.ok(key in live, key);
  assert.equal(live.user.userName, 'staff');
  assert.ok(live.starts.some(s => s.processName === MODEL && s.owf));
});

test('start, then its first task: its form; claimed and completed on the server', async () => {
  const started = await post('start', { processName: MODEL, startNodeId: 'Requested' });
  assert.equal(started.status, 200, why(started));
  const instanceId = JSON.parse(started.text).instance?.id;
  assert.ok(instanceId, 'the case started');
  let task = (await data()).tasks.find(t => t.instanceId === instanceId && t.status === 'wait');
  assert.ok(task, 'its first task is the person\'s to do');
  assert.ok(Array.isArray(task.form.fields), 'with its form');
  // offered to the model's camunda:candidateGroups="staff": a list, as the Tasklist reads it (a text broke its page)
  assert.deepEqual(task.candidateGroups, ['staff']);
  assert.ok(Array.isArray(task.candidateUsers));
  assert.ok((await data()).cases[instanceId], 'and its case');

  const claimed = await post(`tasks/${task.id}/assign`, { assignee: 'staff' });
  assert.equal(claimed.status, 200, why(claimed));
  assert.equal((await data()).tasks.find(t => t.id === task.id).assignee, 'staff');

  const values = Object.fromEntries(task.form.fields.map(f => [f.id, f.values?.[0]?.id ?? (f.type === 'long' ? 2 : 'x')]));
  const done = await post(`tasks/${task.id}/complete`, { data: values });
  assert.equal(done.status, 200, why(done));
  const after = (await data()).tasks.find(t => t.id === task.id);
  assert.ok(!after || after.status === 'end', 'no longer waiting');
  const instance = await web.bpmnServer.dataStore.findInstance({ id: instanceId }, 'full');
  assert.equal(instance.items.find(i => i.id === task.id).status, 'end', 'completed on the server');
});

test('refused: a task that is not there, a process that is not', async () => {
  assert.ok((await post('tasks/no-such-task/complete', { data: {} })).status >= 400);
  assert.ok((await post('start', { processName: 'no-such-process' })).status >= 400);
});

test('Cases: the ones the person may see, newest first, by status; the sample has the shape', async () => {
  const all = JSON.parse((await staff.get('/ui/data/cases')).text);
  assert.ok(Array.isArray(all.cases) && all.cases.length > 0, 'the case started above');
  for (const c of all.cases) assert.ok(c.id && c.name && c.status, JSON.stringify(c));
  const running = JSON.parse((await staff.get('/ui/data/cases?status=running')).text);
  assert.ok(running.cases.every(c => c.status === 'running'));
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'fixtures/cases.json'), 'utf8'));
  assert.deepEqual(Object.keys(sample.cases[0]).sort(), Object.keys(all.cases[0]).sort());
  assert.equal((await staff.get('/ui/pages/cases.js')).status, 200);
});

test('Cases\' filters on the server: the process, mine; the processes to choose from', async () => {
  const byProcess = JSON.parse((await staff.get('/ui/data/cases?process=' + MODEL)).text);
  assert.ok(byProcess.cases.length > 0 && byProcess.cases.every(c => c.name === MODEL));
  assert.ok(byProcess.processes.includes(MODEL), 'the process list');
  assert.equal(JSON.parse((await staff.get('/ui/data/cases?process=no-such-process')).text).cases.length, 0);
  const mine = JSON.parse((await staff.get('/ui/data/cases?mine=1')).text);
  assert.ok(mine.cases.length > 0, 'the case whose task staff claimed above');
});

test('a case\'s timeline: the data the case page draws, for any page (the Tasklist\'s Case tab)', async () => {
  const { cases } = JSON.parse((await staff.get('/ui/data/cases?process=' + MODEL)).text);
  const res = await staff.get(`/ui/data/cases/${cases[0].id}/timeline`);
  assert.equal(res.status, 200, why(res));
  const data = JSON.parse(res.text);
  assert.ok(data.start && Array.isArray(data.lanes) && data.lanes.length > 0, 'its lanes');
  assert.ok((await staff.get('/ui/data/cases/no-such-case/timeline')).status >= 400);
  assert.equal((await staff.get('/modeler/timeline.js')).status, 200, 'the timeline any page draws');
});

test('whom a task may be given to (the assignment\'s pop-up on any page); offered to people, no one holding it (T25)', async () => {
  const dir = JSON.parse((await staff.get('/ui/tasks/data/directory')).text);
  assert.equal(dir.me.userName, 'staff');
  assert.ok(Array.isArray(dir.people) && Array.isArray(dir.groups) && Array.isArray(dir.teams));
  const started = await post('start', { processName: MODEL, startNodeId: 'Requested' });
  const task = (await data()).tasks.find(t => t.instanceId === JSON.parse(started.text).instance?.id && t.status === 'wait');
  const offered = await post(`tasks/${task.id}/assign`, { assignee: null, candidateUsers: ['staff', 'sam'] });
  assert.equal(offered.status, 200, why(offered));
  const item = (await web.bpmnServer.dataStore.findItems({ 'items.id': task.id }))[0];
  assert.equal(item.assignee ?? null, null, 'no one holds it');
  assert.deepEqual([].concat(item.candidateUsers), ['staff', 'sam'], 'offered to them');
});

test('To do and Start…, the small panels any page may have: mine, offered to me, recently done; what I may start (B33)', async () => {
  const mine = async () => JSON.parse((await staff.get('/ui/tasks/data/mine')).text);
  const before = await mine();
  assert.equal(before.me, 'staff');
  for (const k of ['mine', 'offered', 'done', 'starts']) assert.ok(Array.isArray(before[k]), k);
  assert.ok(before.starts.some(s => s.processName === MODEL), 'what the person may start');
  const started = await post('start', { processName: MODEL, startNodeId: 'Requested' });
  const instanceId = JSON.parse(started.text).instance?.id;
  let now = await mine();
  const task = now.offered.find(t => t.instanceId === instanceId);
  assert.ok(task, 'offered to the person\'s group, no one has it');
  assert.ok(!now.mine.some(t => t.id === task.id));
  await post(`tasks/${task.id}/assign`, { assignee: 'staff' });
  now = await mine();
  assert.ok(now.mine.some(t => t.id === task.id), 'taken: theirs');
  assert.ok(!now.offered.some(t => t.id === task.id));
  const page = JSON.parse((await staff.get(`/ui/tasks/data/tasks/${task.id}`)).text);
  const values = Object.fromEntries(page.fields.map(f => [f.id, f.values?.[0]?.id ?? (f.type === 'long' ? 2 : 'x')]));
  assert.equal((await post(`tasks/${task.id}/complete`, { data: values })).status, 200);
  now = await mine();
  assert.ok(!now.mine.some(t => t.id === task.id), 'done: not to do');
  assert.ok(now.done.some(t => t.id === task.id), 'recently done');
});
