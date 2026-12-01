// @features: policies
// The policies on the Design page (docs/docs/add-ons/policies.md): each policy (policies/<Name>.rules) with what it decides,
// its rules, problems, tests and the models that attach it; read there (View), opened in its editor, its tests run; a new
// one made; the decision tables of before 3.8 under their own heading. And the policy's own page: save, test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWebApp, why } from '../support/webApp.mjs';

const SAMPLE = fileURLToPath(new URL('../../processes/', import.meta.url));

let web, designer, staff;
test.before(async () => {
    web = await startWebApp();
    [designer, staff] = await Promise.all([web.login('designer'), web.login('staff')]);
    // testSampleApp's policies and the models that attach them
    fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
    for (const f of fs.readdirSync(path.join(SAMPLE, 'policies')))
        fs.copyFileSync(path.join(SAMPLE, 'policies', f), path.join(web.definitionsPath, 'policies', f));
    for (const f of ['Policy Leave.bpmn', 'Field Visit.bpmn', 'Leave by Department.bpmn']) fs.copyFileSync(path.join(SAMPLE, f), path.join(web.definitionsPath, f));
});
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

const rowOf = (page, name) => page.split(`<tr data-policy="${name}">`)[1]?.split('</tr>')[0] ?? '';
const viewOf = (page, name) => page.split(`data-policy-view="${name}">`)[1]?.split('</tr>')[0] ?? '';

test('the Design page lists each policy: what it decides, its rules, tests, the models that attach it; and reads it', async () => {
    const res = await designer.get('/dashboard/design');
    assert.equal(res.status, 200, why(res));
    const page = res.text;
    assert.match(page, /<h2 id="policies"[^>]*>Policies<span class="count">4<\/span>/);
    const approval = rowOf(page, 'Approval');
    assert.match(approval, /href="\/model\/rules-policy\/Approval"/, 'opens in its editor');
    assert.match(approval, /6 rules, 1 definition/);
    for (const d of ['who', 'when', 'told', 'escalation', 'times', 'access']) assert.match(approval, new RegExp(`policy-decides">${d}<`), d);
    assert.match(approval, /8 tests/, 'its scenarios: an outline once for each example');
    assert.match(approval, /used by Policy Leave \(Approve\)/);
    assert.match(rowOf(page, 'Case watch'), /used by Policy Leave \(the process\)/);
    assert.match(rowOf(page, 'Field service'), /used by Field Visit \(Visit\)/);
    assert.match(rowOf(page, 'Who approves'), /used by Leave by Department \(Approve\)/);
    // its table: the field columns model terms, the action columns the DSL's, the cells values
    const table = viewOf(page, 'Who approves');
    assert.match(table, /<span class="pv-term"> days <\/span><span class="pv-dsl">\|<\/span><span class="pv-term"> department <\/span><span class="pv-dsl">\|<\/span><span class="pv-dsl"> assign to/, 'its header');
    assert.match(table, /<span class="pv-value">&quot;Sales Managers&quot;<\/span>/, 'a cell');
    // the viewer: the policy laid out, its keywords set apart
    const view = viewOf(page, 'Approval');
    assert.match(view, /<summary>View<\/summary>/);
    assert.match(view, /<span class="pv-kw">Rule:<\/span><span class="pv-name"> Late approval goes up<\/span>/);
    // marked: the DSL's words, the model's terms (fields, defined terms), values ("HR", numbers)
    assert.match(view, /<span class="pv-kw">When<\/span><span class="pv-dsl"> the task is still not done <\/span><span class="pv-value">2<\/span><span class="pv-dsl"> days after it was created<\/span>/);
    assert.match(view, /<span class="pv-dsl"> when <\/span><span class="pv-term">&quot;days&quot;<\/span><span class="pv-dsl"> is more than <\/span><span class="pv-value">10<\/span>/, 'a field: a model term');
    assert.match(view, /<span class="pv-dsl"> the <\/span><span class="pv-term">leave is long<\/span>/, 'a defined term');
    assert.match(view, /<span class="pv-dsl"> assign it to <\/span><span class="pv-value">&quot;HR&quot;<\/span>/, 'a value');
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
    assert.deepEqual(JSON.parse(list.text).policies.map(p => p.name).sort(), ['Approval', 'Brand new', 'Case watch', 'Field service', 'Who approves']);
    // not for someone who does not design
    assert.equal((await staff.get('/model/rules-policy/Approval')).status, 403);
});
