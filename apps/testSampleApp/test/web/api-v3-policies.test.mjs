// @features: api-v3
// The API's policies (routes/api/policies.ts; docs/docs/api-v3.md, Policies): the .rules ones (since 3.8) and the decision
// tables before them (assignment, security, notification), listed together; read and checked by anyone the door lets in;
// saved with their tests, tested and deleted by a designer's token or the service key; one a model uses is not deleted
// unless forced; with base, a save over someone else's change is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';

const SAMPLE = fileURLToPath(new URL('../../processes/', import.meta.url));

/** A decision table: an assignment policy, three days or fewer to Bob, else HR. */
const DMN = (name = 'Short leave') => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d_${name.replace(/\W/g, '_')}" name="${name}" namespace="urn:test">
  <decision id="short_leave" name="${name}">
    <decisionTable id="t" hitPolicy="FIRST">
      <input id="i1" label="Days"><inputExpression id="e1" typeRef="number"><text>days</text></inputExpression></input>
      <output id="o1" label="Assignee" name="assignee" typeRef="string" />
      <rule id="r1"><inputEntry id="r1i"><text>&lt;= 3</text></inputEntry><outputEntry id="r1o"><text>"Bob"</text></outputEntry></rule>
      <rule id="r2"><inputEntry id="r2i"><text>-</text></inputEntry><outputEntry id="r2o"><text>"HR"</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
const DMN_TESTS = [
  { name: 'three days: Bob', data: { days: 3 }, checks: [{ kind: 'output', path: 'assignee', op: '=', value: 'Bob' }] },
  { name: 'ten days: HR', data: { days: 10 }, checks: [{ kind: 'output', path: 'assignee', op: '=', value: 'HR' }] },
];
const RULES = name => `Policy: ${name}

Rule: Who does it
  on <task created>
  then <assign> to role "Managers"
`;
const RULES_FEATURE = name => `Feature: ${name}
  Scenario: It goes to the managers
    Given a task
    When the task is created
    Then it is offered to "Managers"
`;

let web, designer, staff;
const v3 = (method, url, credential, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: credential === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${credential}` },
});
const enc = encodeURIComponent;

test.before(async () => {
  web = await startWebApp({ isolated: true, env: { APP_ENV: 'development', API_TRACE: '' } });
  // testSampleApp's policies, and a model that attaches Approval (a task's) and Case watch (its process's)
  fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
  for (const f of fs.readdirSync(path.join(SAMPLE, 'policies')))
    fs.copyFileSync(path.join(SAMPLE, 'policies', f), path.join(web.definitionsPath, 'policies', f));
  fs.copyFileSync(path.join(SAMPLE, 'Policy Leave.bpmn'), path.join(web.definitionsPath, 'Policy Leave.bpmn'));
  const { Tokens } = await import('../../../../packages/bpmn-web/dist/routes/api/tokens.js');
  designer = (await new Tokens(web.bpmnServer).issue({ userName: 'dee', groups: ['DESIGNER'] }, 'dee', { own: true })).token;
  staff = (await v3('POST', '/tokens', 'service', { userName: 'sam', groups: ['staff'] })).body.token;
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the list: the .rules policies and the decision tables together, each with its kind and the models using it', async () => {
  assert.equal((await v3('PUT', `/policies/${enc('Short leave')}?kind=assignment`, designer, { xml: DMN() })).status, 201);
  const all = await v3('GET', '/policies', staff);
  assert.equal(all.status, 200, why(all));
  const approval = all.body.items.find(p => p.name === 'Approval');
  assert.deepEqual([approval?.kind, approval?.models], ['rules', ['Policy Leave']]);
  assert.ok(all.body.items.some(p => p.name === 'Short leave' && p.kind === 'assignment'), 'a decision table too');
  const dmnOnly = await v3('GET', '/policies?kind=assignment', staff);
  assert.deepEqual(dmnOnly.body.items.map(p => p.kind), dmnOnly.body.items.map(() => 'assignment'));
  assert.ok(dmnOnly.body.items.some(p => p.name === 'Short leave'));
  const rulesOnly = await v3('GET', '/policies?kind=rules', staff);
  assert.ok(rulesOnly.body.items.every(p => p.kind === 'rules') && rulesOnly.body.items.some(p => p.name === 'Approval'));
  const bad = await v3('GET', '/policies?kind=other', staff);
  assert.deepEqual([bad.status, bad.body.error.code], [400, 'BAD_KIND']);
});

test('a .rules policy read: its text, its tests, the models using it and where, its problems', async () => {
  const res = await v3('GET', '/policies/Approval', staff);
  assert.equal(res.status, 200, why(res));
  assert.equal(res.body.kind, 'rules');
  assert.equal(res.body.file, 'policies/Approval.rules');
  assert.equal(res.body.text, fs.readFileSync(path.join(SAMPLE, 'policies', 'Approval.rules'), 'utf8'));
  assert.equal(res.body.feature, fs.readFileSync(path.join(SAMPLE, 'policies', 'Approval.rules.feature'), 'utf8'));
  assert.deepEqual(res.body.models, [{ model: 'Policy Leave', where: ['Approve'] }]);
  assert.ok(Array.isArray(res.body.problems));
  const missing = await v3('GET', '/policies/Nothing', staff);
  assert.deepEqual([missing.status, missing.body.error.code], [404, 'POLICY_NOT_FOUND']);
});

test('a designer saves a .rules policy with its tests: 201, then 200; with base, a change since is refused; staff may not', async () => {
  const name = 'Api made';
  const refused = await v3('PUT', `/policies/${enc(name)}`, staff, { text: RULES(name) });
  assert.equal(refused.status, 403, why(refused));
  const created = await v3('PUT', `/policies/${enc(name)}`, designer, { text: RULES(name), feature: RULES_FEATURE(name) });
  assert.equal(created.status, 201, why(created));
  assert.deepEqual([created.body.created, created.body.file], [true, `policies/${name}.rules`]);
  assert.equal(fs.readFileSync(path.join(web.definitionsPath, 'policies', `${name}.rules`), 'utf8'), RULES(name));
  assert.equal(fs.readFileSync(path.join(web.definitionsPath, 'policies', `${name}.rules.feature`), 'utf8'), RULES_FEATURE(name));

  const read = (await v3('GET', `/policies/${enc(name)}`, designer)).body;
  const changed = read.text + '  and <set due date> to 2 working days\n';
  const again = await v3('PUT', `/policies/${enc(name)}`, designer, { text: changed, base: read.text });
  assert.equal(again.status, 200, why(again));
  assert.equal(again.body.created, false);
  // someone else's change since it was read: refused, and the file as it was
  const stale = await v3('PUT', `/policies/${enc(name)}`, designer, { text: RULES(name), base: read.text });
  assert.deepEqual([stale.status, stale.body.error.code], [409, 'POLICY_CHANGED']);
  assert.equal(fs.readFileSync(path.join(web.definitionsPath, 'policies', `${name}.rules`), 'utf8'), changed);
  // with the service key too
  assert.equal((await v3('PUT', `/policies/${enc(name)}`, 'service', { text: changed })).status, 200);
  const noText = await v3('PUT', `/policies/${enc(name)}`, designer, {});
  assert.deepEqual([noText.status, noText.body.error.code], [400, 'BAD_SOURCE']);
});

test('check: a policy given or saved, its problems; nothing saved', async () => {
  const ok = await v3('POST', '/policies/Approval/check', staff, {});
  assert.equal(ok.status, 200, why(ok));
  assert.ok(ok.body.rules.length > 0, 'its rules by name');
  const broken = await v3('POST', '/policies/Approval/check', staff, { text: 'Policy: Approval\n\nRule: X\n  on <nothing like this>\n  then\n' });
  assert.equal(broken.body.valid, false);
  assert.ok(broken.body.problems.some(p => p.severity === 'error' && typeof p.message === 'string'));
  assert.equal(fs.readFileSync(path.join(web.definitionsPath, 'policies', 'Approval.rules'), 'utf8'), fs.readFileSync(path.join(SAMPLE, 'policies', 'Approval.rules'), 'utf8'), 'unchanged');
});

test('test: a .rules policy\'s scenarios, saved or given; one scenario by name; staff may not', async () => {
  assert.equal((await v3('POST', '/policies/Approval/test', staff, {})).status, 403);
  const res = await v3('POST', '/policies/Approval/test', designer, {});
  assert.equal(res.status, 200, why(res));
  assert.ok(res.body.scenarios.length > 0);
  const first = res.body.scenarios[0].name;
  const one = await v3('POST', '/policies/Approval/test', designer, { scenario: first });
  assert.ok(one.body.scenarios.every(s => s.name.startsWith(first)), 'that one only');
  const none = await v3('POST', '/policies/Approval/test', designer, { scenario: 'no such scenario' });
  assert.deepEqual([none.status, none.body.error.code], [404, 'SCENARIO_NOT_FOUND']);
});

test('a decision table: saved with its tests, read back, checked, its tests run; one that is not DMN is refused', async () => {
  const name = 'Leave route';
  const bad = await v3('PUT', `/policies/${enc(name)}?kind=assignment`, designer, { xml: '<nothing/>' });
  assert.deepEqual([bad.status, bad.body.error.code], [400, 'BAD_DMN']);
  const badTests = await v3('PUT', `/policies/${enc(name)}?kind=assignment`, designer, { xml: DMN(name), tests: [{}] });
  assert.deepEqual([badTests.status, badTests.body.error.code], [400, 'BAD_TESTS']);
  const saved = await v3('PUT', `/policies/${enc(name)}?kind=assignment`, designer, { xml: DMN(name), tests: DMN_TESTS });
  assert.equal(saved.status, 201, why(saved));
  assert.equal(saved.body.file, `assignment/${name}.dmn.xml`);
  assert.ok(fs.existsSync(path.join(web.definitionsPath, 'assignment', `${name}.dmn.xml`)));

  const read = await v3('GET', `/policies/${enc(name)}?kind=assignment`, staff);
  assert.equal(read.status, 200, why(read));
  assert.equal(read.body.xml, DMN(name));
  assert.deepEqual(read.body.tests.map(t => t.name), DMN_TESTS.map(t => t.name));
  assert.deepEqual(read.body.problems, []);
  // a .rules of that name is not this one
  assert.equal((await v3('GET', `/policies/${enc(name)}`, staff)).status, 404);

  const checked = await v3('POST', `/policies/${enc(name)}/check?kind=assignment`, staff, {});
  assert.equal(checked.body.valid, true, why(checked));
  const run = await v3('POST', `/policies/${enc(name)}/test?kind=assignment`, designer, {});
  assert.equal(run.status, 200, why(run));
  assert.deepEqual([run.body.passed, run.body.failed], [2, 0], JSON.stringify(run.body.results));
  // tests given, not saved: one that fails says so
  const given = await v3('POST', `/policies/${enc(name)}/test?kind=assignment`, designer, { tests: [{ name: 'wrong', data: { days: 1 }, checks: [{ kind: 'output', path: 'assignee', op: '=', value: 'HR' }] }] });
  assert.deepEqual([given.body.passed, given.body.failed], [0, 1]);
});

test('delete: refused while a model uses it, naming the models; with force=true, or unused, it goes with its tests', async () => {
  const inUse = await v3('DELETE', '/policies/Approval', designer);
  assert.deepEqual([inUse.status, inUse.body.error.code], [409, 'POLICY_IN_USE']);
  assert.deepEqual(inUse.body.error.details.models.map(m => m.model), ['Policy Leave']);
  assert.ok(fs.existsSync(path.join(web.definitionsPath, 'policies', 'Approval.rules')), 'still there');
  assert.equal((await v3('DELETE', '/policies/Approval', staff)).status, 403);

  const forced = await v3('DELETE', '/policies/Approval?force=true', designer);
  assert.equal(forced.status, 200, why(forced));
  assert.deepEqual(forced.body.usedBy, ['Policy Leave']);
  assert.ok(!fs.existsSync(path.join(web.definitionsPath, 'policies', 'Approval.rules')));
  assert.ok(!fs.existsSync(path.join(web.definitionsPath, 'policies', 'Approval.rules.feature')), 'its tests too');

  // a decision table a model attaches (owf:assignmentPolicy): the same
  const name = 'Attached';
  await v3('PUT', `/policies/${name}?kind=assignment`, designer, { xml: DMN(name), tests: DMN_TESTS });
  const model = fs.readFileSync(path.join(SAMPLE, 'Policy Leave.bpmn'), 'utf8').replace('owf:policy="Approval"', `owf:assignmentPolicy="${name}"`).replace(/id="PolicyLeave"/, 'id="AttachedLeave"');
  fs.writeFileSync(path.join(web.definitionsPath, 'Attached Leave.bpmn'), model);
  const refused = await v3('DELETE', `/policies/${name}?kind=assignment`, designer);
  assert.deepEqual([refused.status, refused.body.error.details?.models?.map(m => m.model)], [409, ['Attached Leave']]);
  fs.rmSync(path.join(web.definitionsPath, 'Attached Leave.bpmn'));
  const gone = await v3('DELETE', `/policies/${name}?kind=assignment`, designer);
  assert.equal(gone.status, 200, why(gone));
  assert.ok(!fs.existsSync(path.join(web.definitionsPath, 'assignment', `${name}.dmn.xml`)));
  assert.deepEqual((await v3('GET', `/policies/${name}?kind=assignment`, designer)).status, 404);
});

test('the OpenAPI document has the policies', async () => {
  const doc = (await new WebClient(web.base).get('/api/v3/openapi.json')).body;
  for (const [p, m] of [['/policies', 'get'], ['/policies/{name}', 'get'], ['/policies/{name}', 'put'], ['/policies/{name}', 'delete'], ['/policies/{name}/check', 'post'], ['/policies/{name}/test', 'post']])
    assert.ok(doc.paths[p]?.[m], `${m} ${p}`);
});
