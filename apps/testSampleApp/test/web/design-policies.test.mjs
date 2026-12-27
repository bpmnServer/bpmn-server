// @features: policies
// The policies on the Design page (docs/docs/add-ons/policies.md): each policy (policies/<Name>.rules) with what it decides,
// its rules, problems, tests and the models that attach it; read there (View), opened in its editor, its tests run; a new
// one made; the decision tables of before 3.8 under their own heading. And the policy's own page: save, test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

const SAMPLE = fileURLToPath(new URL('../../processes/', import.meta.url));

let web, designer, staff;
test.before(async () => {
    web = await startWebApp({ isolated: true });
    [designer, staff] = await Promise.all([web.login('designer'), web.login('staff')]);
    // testSampleApp's policies and the models that attach them
    fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
    for (const f of fs.readdirSync(path.join(SAMPLE, 'policies')))
        fs.copyFileSync(path.join(SAMPLE, 'policies', f), path.join(web.definitionsPath, 'policies', f));
    for (const f of ['Policy Leave.bpmn', 'Field Visit.bpmn', 'Leave by Department.bpmn']) fs.copyFileSync(path.join(SAMPLE, f), path.join(web.definitionsPath, f));
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

const rowOf = (page, name) => page.split(`<tr data-policy="${name}">`)[1]?.split('</tr>')[0] ?? '';
const viewOf = (page, name) => page.split(`data-policy-view="${name}">`)[1]?.split('</tr>')[0] ?? '';

test('the Design page lists each policy: what it decides, its rules, tests, the models that attach it; and reads it', async () => {
    const res = await designer.get('/dashboard/design');
    assert.equal(res.status, 200, why(res));
    const page = res.text;
    assert.match(page, /data-tab="policies" role="tab">Policies <span class="count">6<\/span>/);
    const approval = rowOf(page, 'Approval');
    assert.match(approval, /href="\/model\/rules-policy\/Approval"/, 'opens in its editor');
    assert.match(approval, /6 rules, 4 definitions/);
    for (const d of ['who', 'when', 'told', 'escalation', 'times', 'access']) assert.match(approval, new RegExp(`policy-decides">${d}<`), d);
    assert.match(approval, /9 tests/, 'its scenarios: an outline once for each example');
    assert.match(approval, /used by Policy Leave \(Approve\)/);
    assert.match(rowOf(page, 'Case watch'), /used by Policy Leave \(the process\)/);
    assert.match(rowOf(page, 'Field service'), /used by Field Visit \(Visit\)/);
    assert.match(rowOf(page, 'Who approves'), /used by Leave by Department \(Approve\)/);
    // the reader's view: each element without its mark, styled by its category; its hover the stored form and owner
    const view = viewOf(page, 'Approval');
    assert.match(view, /<summary>View<\/summary>/);
    assert.match(view, /<span class="pv-kw">Rule:<\/span><span class="pv-name"> Late approval goes up<\/span>/);
    assert.match(view, /<span class="pv-kw">on<\/span><span class="pv-dsl"> <\/span><span class="pv-value" title="2 days: a value">2 days<\/span><span class="pv-dsl"> after <\/span><span class="pv-construct" title="&lt;task created&gt;: event, OWF core[^"]*">task created<\/span>/, 'a construct: its name, its kind and owner on hover');
    assert.match(view, /<span class="pv-var" title="\$\{data.days\}: a context variable">data.days<\/span><span class="pv-dsl"> &gt; <\/span><span class="pv-value"[^>]*>10<\/span>/, 'a variable, a value');
    assert.match(view, /<span class="pv-prop" title="@manager-of: [^"]*">manager of<\/span><span class="pv-dsl"> <\/span><span class="pv-var"[^>]*>actors.requestor<\/span>/, 'a lookup of an actor: one piece');
    assert.match(view, /<span class="pv-concept"[^>]*>long leave<\/span>/, 'a concept');
    assert.match(view, /<span class="pv-construct"[^>]*>assign<\/span><span class="pv-dsl"> to role <\/span><span class="pv-value" title="&quot;HR&quot;: a value">HR<\/span>/, 'a value, its quotes hidden');
    // its table, in the same marks
    const table = viewOf(page, 'Who approves');
    assert.match(table, /<span class="pv-var"[^>]*>data.days<\/span>/, 'its header: a variable');
    assert.match(table, /<span class="pv-value"[^>]*>Sales Managers<\/span>/, 'a cell');
    assert.match(page, /class="policy-legend"/);
    assert.match(view, /<span class="pv-comment">#/);
    // a new one: its editor, with a starting point
    assert.match(page, /id="policy-new"/);
    // no decision tables of before here: no heading for them
    assert.doesNotMatch(page, /Decision tables of before 3\.8/);
});

test('Run: a policy\'s tests, from the Design page; its problems said on its row', async () => {
    const res = await designer.post('/dashboard/design/tests', { policy: 'Field service' });
    assert.equal(res.status, 302, why(res));
    assert.match(decodeURIComponent(res.location), /Field service: 8 passed, 0 failed\./);
    const page = (await designer.get('/dashboard/design')).text;
    assert.match(rowOf(page, 'Field service'), /<span class="dash-badge is-ok">8 passed<\/span>/);
    // a broken policy: its errors on its row, its lines in its view
    fs.writeFileSync(path.join(web.definitionsPath, 'policies', 'Broken.rules'), 'Policy: Broken\n  Rule: Paint\n    When the task is created\n    Then paint it blue\n');
    const after = (await designer.get('/dashboard/design')).text;
    assert.match(rowOf(after, 'Broken'), /2 errors/);
    assert.match(rowOf(after, 'Broken'), /no tests/);
    assert.match(rowOf(after, 'Broken'), /not attached/);
    assert.match(viewOf(after, 'Broken'), /line 4: rule &quot;Paint&quot;: &quot;paint it blue&quot; is not an action the rules know/);
    fs.rmSync(path.join(web.definitionsPath, 'policies', 'Broken.rules'));
});

test('a policy\'s editor: its text and tests, the models that attach it; Save says its problems, Test runs it', async () => {
    const page = await designer.get('/model/rules-policy/Approval');
    assert.equal(page.status, 200, why(page));
    assert.match(page.text, /Attached to: Policy Leave \(Approve\)/);
    assert.match(page.text, /href="\/dashboard\/design#policies"/);
    const fresh = await designer.get('/model/rules-policy/Brand%20new');
    assert.match(fresh.text, /Not saved yet/);
    assert.match(fresh.text, /Policy: Brand new/);
    const saved = await designer.request('POST', '/model/rules-policy/Brand%20new', { json: { text: 'Policy: Brand new\n  Rule: X\n    When the task is created\n    Then paint it\n', feature: 'Feature: x\n' } });
    assert.equal(saved.status, 200, why(saved));
    assert.equal(saved.body.saved, 'policies/Brand new.rules');
    assert.ok(saved.body.problems.some(p => p.line === 4 && /paint it/.test(p.message)));
    const tested = await designer.request('POST', '/model/rules-policy/Approval/test', { json: {} });
    assert.equal(tested.status, 200, why(tested));
    assert.ok(tested.body.scenarios.length >= 8 && tested.body.scenarios.every(s => s.passed), JSON.stringify(tested.body.scenarios.filter(s => !s.passed)));
    // listed for the editor's Policies entry
    const list = await designer.get('/model/policies?kind=rules');
    assert.deepEqual(JSON.parse(list.text).policies.map(p => p.name).sort(), ['Approval', 'Brand new', 'Case watch', 'Claim handling', 'Field service', 'Purchase approval', 'Who approves']);
    // not for someone who does not design
    assert.equal((await staff.get('/model/rules-policy/Approval')).status, 403);
});

test("the policy's editor helps: the vocabulary to insert from; the policy checked as it is typed, its problems by line, how a reader sees it", async () => {
    const vocabulary = JSON.parse((await designer.get('/model/rules-policy-vocabulary')).text);
    for (const [name, kind] of [['task created', 'event'], ['assign', 'action'], ['fewest open tasks', 'criterion'], ['due date', 'date']])
        assert.ok(vocabulary.constructs.some(c => c.name === name && c.kind === kind), `${name}: ${kind}`);
    assert.ok(vocabulary.properties.some(p => p.name === 'manager') && vocabulary.properties.some(p => p.name === 'licensedStates'), 'resource terms, predicates of before among them');
    assert.ok(vocabulary.variables.includes('${actors.<name>}'));
    const checked = await designer.request('POST', '/model/rules-policy/Draft/check', { json: { text: 'Policy: Draft\n\nRule: R\n  on <task created>\n  Then asign to role "HR"\n' } });
    assert.equal(checked.status, 200, why(checked));
    assert.ok(checked.body.problems.some(p => p.line === 5 && /"asign" .* did you mean <assign>\?/.test(p.message)), JSON.stringify(checked.body.problems));
    const fine = await designer.request('POST', '/model/rules-policy/Draft/check', { json: { text: 'Policy: Draft\n\nRule: R\n  on <task created>\n  then <assign> to role "HR"\n' } });
    assert.deepEqual(fine.body.problems, []);
    assert.deepEqual(fine.body.rules, ['R']);
    const line = fine.body.lines.find(l => l.pieces.some(x => x.cls === 'construct' && x.text === 'assign'));
    assert.deepEqual(line.pieces.map(x => [x.cls, x.text]), [['kw', 'then'], ['dsl', ' '], ['construct', 'assign'], ['dsl', ' to role '], ['value', 'HR']]);
    assert.ok(!fs.existsSync(path.join(web.definitionsPath, 'policies', 'Draft.rules')), 'checking saves nothing');
    // a lookup: one piece, read "manager of"
    const lookup = await designer.request('POST', '/model/rules-policy/Draft/check', { json: { text: 'Policy: Draft\n\nRule: R\n  on <task created>\n  then <assign> to @manager-of ${actors.initiator}\n' } });
    assert.deepEqual(lookup.body.problems, []);
    const pieces = lookup.body.lines.find(l => l.pieces.some(x => x.cls === 'prop')).pieces;
    assert.deepEqual(pieces.find(x => x.cls === 'prop'), { cls: 'prop', text: 'manager of', title: pieces.find(x => x.cls === 'prop').title });
    assert.match(pieces.find(x => x.cls === 'prop').title, /^@manager-of: /);
});

test("the editor's menus: what may come next at a place, the vocabulary tree with the case's actors, a designer's new term", async () => {
    const text = 'Policy: Approval\n\nRule: R\n  on <task created>\n  then <assign> to ';
    const next = await designer.request('POST', '/model/rules-policy/Approval/complete', { json: { text, offset: text.length } });
    assert.equal(next.status, 200, why(next));
    const labels = next.body.options.map(o => o.label);
    assert.ok(labels.includes('role "…"') && labels.includes('${actors.requestor}'), labels.join(' | '));
    assert.equal(next.body.options.find(o => o.label === '${actors.requestor}').group, 'Actors');

    const vocabulary = JSON.parse((await designer.get('/model/rules-policy-vocabulary?policy=Approval')).text);
    assert.ok(vocabulary.actors.some(a => a.name === 'requestor' && a.owner === 'designated by Policy Leave'));
    const actors = vocabulary.tree.find(n => n.label === 'Case data').children.find(n => n.label === 'Actors');
    assert.deepEqual(actors.children.map(g => g.label), ['OWF core', 'designated by Policy Leave']);

    const term = await designer.request('POST', '/model/rules-policy-vocabulary/term', { json: { kind: 'property', name: 'clearances', takes: 'Clearance' } });
    assert.equal(term.status, 200, why(term));
    assert.equal(term.body.implement, 'appServices.clearances(resource, value): boolean');
    const after = JSON.parse((await designer.get('/model/rules-policy-vocabulary?policy=Approval')).text);
    const requested = after.tree.find(n => n.label === 'Resources').children.find(n => n.label === 'Requested');
    assert.ok(requested.children.some(x => x.label === '@clearances' && x.status === 'requested'));
    assert.equal((await designer.request('POST', '/model/rules-policy-vocabulary/term', { json: { kind: 'property', name: 'two words' } })).status, 400);
    fs.rmSync(path.join(web.definitionsPath, 'policies', 'vocabulary.json'));
    assert.equal((await staff.request('POST', '/model/rules-policy/Approval/complete', { json: { text, offset: 1 } })).status, 403);
});

test('a policy compiled, as versioned JSON: GET /model/rules-policy/<Name>/compiled', async () => {
    const res = await designer.get('/model/rules-policy/Approval/compiled');
    assert.equal(res.status, 200, why(res));
    const json = JSON.parse(res.text);
    assert.equal(json.schema, 'owf.policy/1');
    assert.equal(json.ok, true);
    assert.ok(json.rules.some(r => r.kind === 'access' && r.rule === 'Who may complete it'));
    assert.ok(json.definitions.some(d => d.term === 'hr officer' && d.form === 'qualifier'));
    assert.equal((await designer.get('/model/rules-policy/Nothing%20here/compiled')).status, 404);
    assert.equal((await staff.get('/model/rules-policy/Approval/compiled')).status, 403);
});

test("a policy's tests: one scenario by its name (an outline's: each of its examples), or all", async () => {
    const one = await designer.request('POST', '/model/rules-policy/Approval/test', { json: { scenario: 'A long leave goes to HR, high priority' } });
    assert.equal(one.status, 200, why(one));
    assert.deepEqual(one.body.scenarios.map(s => [s.name, s.passed]), [['A long leave goes to HR, high priority', true]]);
    assert.deepEqual(one.body.notReached, [], 'what no scenario reached: only when all of them ran');
    const outline = await designer.request('POST', '/model/rules-policy/Field%20service/test', { json: { scenario: 'Who gets the visit' } });
    assert.equal(outline.status, 200, why(outline));
    assert.ok(outline.body.scenarios.length > 1 && outline.body.scenarios.every(s => /^Who gets the visit \(\d+\)$/.test(s.name) && s.passed), JSON.stringify(outline.body.scenarios.map(s => s.name)));
    assert.equal((await designer.request('POST', '/model/rules-policy/Approval/test', { json: { scenario: 'No such scenario' } })).status, 404);
});
