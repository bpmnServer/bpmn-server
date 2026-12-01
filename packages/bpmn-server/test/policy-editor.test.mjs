// @features: policies
// The policy editor's help (docs/design/policy-language.md §9): what may come next at a place of a policy, from its grammar
// and vocabulary (complete.ts); the vocabulary as a tree, with the case's data and actors; a designer's own terms.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { completionsAt, partialAt, compileRules, vocabularyOf, vocabularyTree, modelActors, requestTerm, testRules } from './with-addons.mjs';

const MODEL = `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="d">
  <bpmn:process id="Leave" isExecutable="true" owf:policy="Watch">
    <bpmn:startEvent id="Start" name="Leave requested" owf:actor="requestor">
      <bpmn:extensionElements><camunda:formData><camunda:formField id="days" label="Days" type="long" /></camunda:formData></bpmn:extensionElements>
    </bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Approve" owf:policy="Approval" owf:actor="approver" />
  </bpmn:process>
</bpmn:definitions>`;

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-editor-'));
fs.writeFileSync(path.join(folder, 'Leave.bpmn'), MODEL);
const vocabulary = vocabularyOf(folder, 'Approval');
const head = "Policy: Approval\nScope: task\n\nDefinitions:\n  - 'long leave' : when ${data.days} > 10\n\nRule: Who approves\n";
/** The labels offered at the end of `text`. */
const at = text => completionsAt(text, text.length, vocabulary, compileRules(text, 'Approval', null, folder)).options.map(o => o.label);

test('the actors of a case: OWF\'s, and those the models that attach a policy designate, with the step', () => {
    assert.deepEqual([...modelActors(MODEL)], [['requestor', ['who started the case at "Leave requested"']], ['approver', ['who completed "Approve"']]]);
    assert.equal(modelActors('<bpmn:serviceTask id="S" name="Send" owf:actor="sender" />').size, 0, 'only a user task or a start event designates one');
    assert.deepEqual([...vocabulary.actors.keys()], ['initiator', 'assignee', 'candidate', 'requestor', 'approver']);
    assert.equal(vocabulary.actors.get('requestor').owner, 'designated by Leave');
    assert.match(vocabulary.actors.get('requestor').help, /who started the case at "Leave requested"/);
    assert.match(vocabulary.actors.get('candidate').help, /candidateUsers and candidateGroups/);
    assert.equal(vocabularyOf(folder, 'Nobody attaches this').actors.size, 3, 'no model: OWF\'s only');
});

test('the vocabulary as a tree: Case data holds the fields and the actors, by who gives them', () => {
    const tree = vocabularyTree(vocabulary);
    assert.deepEqual(tree.map(n => n.label), ['Events', 'Times', 'Actions', 'Choosing one', 'Resources', 'Case data']);
    const data = tree.find(n => n.label === 'Case data');
    const actors = data.children.find(n => n.label === 'Actors');
    assert.deepEqual(actors.children.map(g => [g.label, g.children.map(a => a.insert)]), [
        ['OWF core', ['${actors.initiator}', '${actors.assignee}', '${actors.candidate}']],
        ['designated by Leave', ['${actors.requestor}', '${actors.approver}']]]);
    assert.ok(data.children.some(g => g.label === 'the model Leave' && g.children.some(f => f.insert === '${data.days}')));
    const typed = tree.find(n => n.label === 'Resources').children.find(n => n.label === 'Typed');
    assert.ok(!typed.children.some(x => /actors/.test(x.label)), 'actors are case data, not typed');
});

test('what may come next: only what the grammar allows at the place', () => {
    assert.deepEqual(at(''), ['Policy: …']);
    assert.deepEqual(at('Policy: X\n'), ['Scope: task', 'Scope: case']);
    const afterWhen = at(head + '  When ');
    assert.ok(afterWhen.includes('task created') && afterWhen.includes('completion requested') && afterWhen.includes('every monday'));
    assert.ok(!afterWhen.includes('assign'), 'no action after When');
    assert.deepEqual(at(head + '  When 2 days '), ['after', 'before']);
    assert.deepEqual(at(head + '  When <task created>\n  '), ['And … (a condition)', 'if …', 'Then …', 'Rule: …']);
    assert.deepEqual(at(head + '  When 2 days after <task created>\n  ')[0], 'until …');
    // conditions: the case's data, the resource terms, the concepts, the actors; then a comparison; then a value
    const condition = at(head + '  When <task created>\n  if ');
    for (const x of ['${data.days}', '@manager-of …', "'long leave'", '${actors.requestor}', 'not']) assert.ok(condition.includes(x), x);
    assert.ok(at(head + '  When <task created>\n  And ${data.days} ').includes('>'));
    assert.ok(at(head + '  When <task created>\n  And ${data.days} > ').includes('a number'));
    assert.deepEqual(at(head + "  When <task created>\n  if 'long leave' "), ['and', 'or']);
    // actions: not allow or deny outside a request; to whom; how one is chosen
    const actions = at(head + '  When <task created>\n  Then ');
    assert.ok(actions.includes('assign') && !actions.includes('allow'));
    assert.ok(at(head + '  When <completion requested>\n  Then ').includes('deny'));
    assert.deepEqual(at(head + '  When <task created>\n  Then <assign> '), ['to']);
    const to = at(head + '  When <task created>\n  Then <assign> to ');
    for (const x of ['role "…"', '${actors.approver}', '@manager-of …']) assert.ok(to.includes(x), x);
    assert.ok(!to.includes('${user}'), '${user}: a request\'s only');
    assert.deepEqual(at(head + '  When <task created>\n  Then <assign> to role "HR" '), ['prefer previous handler', 'fewest open tasks', 'nearest to', 'or to … if there is none']);
    // a definition: after its colon, the resource terms
    // a definition: after its colon, what it is; then, by that, what its meaning may hold
    assert.deepEqual(at("Policy: A\nScope: task\nDefinitions:\n  - 'x' : "), ['when … (a condition)', 'the … (a resource)', 'a resource whose … (a qualifier)']);
    assert.ok(at("Policy: A\nScope: task\nDefinitions:\n  - 'x' : a resource whose ").includes('@skills includes …'));
    assert.ok(at("Policy: A\nScope: task\nDefinitions:\n  - 'x' : when ").includes('${data.days}'));
    assert.ok(!at("Policy: A\nScope: task\nDefinitions:\n  - 'x' : when ").includes('@skills includes …'), 'a condition is of the case');
    assert.ok(at("Policy: A\nScope: task\nDefinitions:\n  - 'x' : the ").includes('@manager-of …'));
});

test('the + of a line follows the rule: a branch has its own Then; an assignment goes on on the next line', () => {
    const branch = head + "  When <task created>\n    if 'long leave'\n";
    assert.deepEqual(at(branch), ['Then …', 'Rule: …']);
    assert.deepEqual(at(branch + '      Then <assign> to role "HR"\n'),
        ['prefer previous handler', 'fewest open tasks', 'nearest to', 'or to … if there is none', 'And … (an action)', 'else if …', 'else', 'Rule: …']);
    assert.deepEqual(at(branch + '      Then <notify> role "HR" with "x"\n    else\n      Then <record> "y"\n'), ['And … (an action)', 'Rule: …']);
});

test('the element being typed is replaced by the choice; a closed one is not', () => {
    assert.equal(partialAt('  When <task cr'), '<task cr');
    assert.equal(partialAt('  if ${data.da'), '${data.da');
    assert.equal(partialAt("  if 'long le"), "'long le");
    assert.equal(partialAt("  if 'long leave' "), '');
    assert.equal(partialAt('  Then <assign> to role "HR" '), '');
    assert.equal(partialAt('  Then <assign> to @mana'), '@mana');
    assert.equal(partialAt('  Then ass'), 'ass');
    assert.equal(completionsAt(head + '  When <task cr', (head + '  When <task cr').length, vocabulary, null).partial, '<task cr');
});

test('a lookup is one element, @manager-of; the spaced form of before reads the same', () => {
    const lookup = "Policy: P\nScope: task\n\nDefinitions:\n  - 'approver' : the @manager-of ${actors.requestor}\n\nRule: R\n  When <task created>\n  Then <assign> to @manager-of the 'approver'\n";
    const spaced = lookup.replace(/-of /g, ' of ');
    const a = compileRules(lookup, 'P'), b = compileRules(spaced, 'P');
    assert.deepEqual(a.problems, []);
    assert.deepEqual(a.definitions.get('approver').who, b.definitions.get('approver').who);
    assert.deepEqual(a.rules[0].actions.map(x => x.who), b.rules[0].actions.map(x => x.who));
    assert.deepEqual(a.definitions.get('approver').who, [{ kind: 'of', rel: 'manager', of: { kind: 'actor', name: 'requestor' } }]);
    assert.equal(partialAt('  Then <assign> to @manager-'), '@manager-');
    assert.ok(at(head + '  When <task created>\n  Then <assign> to @manager-of ').includes('${actors.requestor}'), 'after a lookup: a resource');
});

test("a designer's term: policies/vocabulary.json; a resource term the application is to implement, a case field", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-terms-'));
    requestTerm(dir, { kind: 'property', name: 'clearances', takes: 'Clearance', help: 'the clearances a resource holds' });
    requestTerm(dir, { kind: 'data', name: 'site', type: 'string' });
    assert.throws(() => requestTerm(dir, { kind: 'property', name: 'two words' }), /letters and digits/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'policies', 'vocabulary.json'), 'utf8')),
        { properties: { clearances: { takes: 'Clearance', help: 'the clearances a resource holds' } }, data: { site: { type: 'string' } } });
    const v = vocabularyOf(dir);
    assert.equal(v.properties.get('clearances').source, 'requested');
    const requested = vocabularyTree(v).find(n => n.label === 'Resources').children.find(n => n.label === 'Requested');
    assert.equal(requested.children[0].status, 'requested');
    assert.equal(vocabularyTree(v, ['clearances']).find(n => n.label === 'Resources').children.find(n => n.label === 'Requested').children[0].status, 'implemented',
        'once the application has the service');
});

test("a test's steps, for a reader: each by its rule's number and name; a timer says what its time is counted from", async () => {
    const rules = `Policy: Watch
Scope: case

Rule: A cancelled case
  When <case cancelled>
  Then <record> "cancelled"

Rule: A case open too long
  When 5 days after <case started>
  Then <record> "still open"
`;
    const feature = `Feature: Watch
  Scenario: Cancelled before it is late
    Given it is Monday 9:00
    When the case starts
    And the case is cancelled
`;
    const result = await testRules({ rules, feature, file: 'Watch' });
    const steps = result.scenarios[0].steps;
    const set = steps.find(s => /^timer set/.test(s.did));
    assert.equal(set.rule, 'A case open too long');
    assert.equal(set.number, 2);
    assert.match(set.at, /^Mon \d+ \w+ 09:00$/, 'when, by the scenario\'s clock');
    assert.match(set.did, /^timer set for Sat \d+ \w+ 09:00, 5 days after the case started \(Mon \d+ \w+ 09:00\)$/);
    assert.match(set.why[0], /^cancelled if .*case cancelled.* happens first$/);
    assert.ok(!steps.some(s => /\d{4}-\d{2}-\d{2}T/.test(s.did)), 'no ISO dates for a reader');
    assert.match(result.scenarios[0].happened.find(h => /timer set/.test(h)), /5 days after the case started/, 'the plain lines say it too');
});

test('a test\'s checks: each Then step (and its And), held or not, and what was found', async () => {
    const rules = 'Policy: P\nScope: task\n\nRule: R\n  When <task created>\n  Then <assign> to role "HR"\n  And <set priority> to "high"\n';
    const feature = 'Feature: P\n  Scenario: S\n    Given a task with "days" = 3\n    When the task is created\n    Then it is assigned to "HR"\n    And it is low\n';
    const [s] = (await testRules({ rules, feature, file: 'P' })).scenarios;
    assert.deepEqual(s.checks.map(c => [c.step, c.passed]), [['Then it is assigned to "HR"', true], ['And it is low', false]]);
    assert.equal(s.checks[1].found, 'its priority is high');
    assert.equal(s.checks[1].line, 6);
    assert.equal(s.passed, false);
});

test('a definition says what it is: when (a condition), the (a resource), a resource whose (a qualifier); each use checked', () => {
    const defs = `Policy: P\nScope: task\n\nDefinitions:\n  - 'long leave' : when \${data.days} > 10\n  - 'approver' : the @manager-of \${actors.requestor}\n  - 'tech' : a resource whose @groups includes "Techs"\n  - 'limit' : 10\n\n`;
    const ok = compileRules(defs + `Rule: R\n  When <task created>\n    if 'long leave' and a 'tech' exists\n      Then <assign> to a 'tech'\n    else\n      Then <assign> to the 'approver'\n\nRule: Q\n  When <completion requested>\n    if \${user} is not a 'tech' and \${user} is not the 'approver'\n      Then <deny>`, 'P');
    assert.deepEqual(ok.problems.filter(p => p.severity === 'error'), []);
    assert.equal(ok.definitions.get('tech').criteria.length, 1);
    assert.equal(ok.definitions.get('approver').who[0].rel, 'manager');
    const errors = text => compileRules(defs + text, 'P').problems.filter(p => p.severity === 'error').map(p => p.message);
    const rule = body => `Rule: R\n  When <task created>\n${body}`;
    assert.match(errors(rule(`  Then <assign> to the 'tech'`))[0], /'tech' is a qualifier: a 'tech'/);
    assert.match(errors(rule(`  Then <assign> to a 'approver'`))[0], /'approver' is a resource: the 'approver'/);
    assert.match(errors(rule(`    if 'approver'\n      Then <assign> to role "X"`))[0], /'approver' is a resource, not a condition/);
    assert.match(errors(rule(`  Then <assign> to the 'long leave'`))[0], /'long leave' is a condition/);
    // unmarked: an error on its own line, saying how to write it; its uses not errors too
    const unmarked = compileRules(`Policy: P\nScope: task\n\nDefinitions:\n  - 'approver' : @manager-of \${actors.requestor}\n  - 'tech' : @groups includes "Techs"\n  - 'long' : \${data.days} > 10\n\nRule: R\n  When <task created>\n    if 'long'\n      Then <assign> to a 'tech'\n    else\n      Then <assign> to the 'approver'`, 'P').problems.filter(p => p.severity === 'error');
    assert.deepEqual(unmarked.map(p => [p.line, p.message]), [
        [5, "say what 'approver' is: 'approver' : the …"], [6, "say what 'tech' is: 'tech' : a resource whose …"], [7, "say what 'long' is: 'long' : when …"]]);
    // a condition is of the case: a candidate's term belongs in a qualifier
    assert.match(compileRules(`Policy: P\nScope: task\n\nDefinitions:\n  - 'skilled' : when @skills includes "x"\n\nRule: R\n  When <task created>\n    if 'skilled'\n      Then <assign> to role "X"`, 'P').problems[0].message, /@skills is a resource's: of whom .* or a qualifier/);
});

test('in [ … ]: one of a list, for case data and for who asks', () => {
    const set = compileRules(`Policy: P\nScope: task\n\nRule: R\n  When <task created>\n    if \${data.department} in ["Sales", "HR"] and \${data.days} not in [1, 2]\n      Then <assign> to role "X"\n\nRule: Q\n  When <completion requested>\n    if \${user} not in [\${actors.assignee}, \${actors.requestor}]\n      Then <deny>`, 'P');
    assert.deepEqual(set.problems, []);
    assert.deepEqual(set.rules[0].conditions[0].parts.map(c => [c.is, c.field, c.op, c.values.length]), [['field', 'department', 'is', 2], ['field', 'days', 'is not', 2]]);
    assert.deepEqual(set.rules[1].conditions[0], { is: 'askerIs', who: [{ kind: 'role', role: 'assignee' }, { kind: 'actor', name: 'requestor' }], not: true });
    assert.match(compileRules(`Policy: P\nScope: task\n\nRule: R\n  When <task created>\n    if \${data.x} in "A"\n      Then <assign> to role "X"`, 'P').problems[0].message, /in takes a list in brackets/);
    assert.ok(at(head + '  When <task created>\n  And ${data.days} ').includes('in […]'));
    assert.ok(at(head + '  When <completion requested>\n  if ${user} in [').includes('${actors.approver}'), 'in a list of who asks: resources');
    assert.deepEqual(at(head + '  When <task created>\n  if ${data.days} in [1'), [', …', ']']);
});

test('Then ?: the checks that hold there, proposed; put in place, each holds', async () => {
    const rules = `Policy: P\nScope: task\n\nRule: R\n  When <task created>\n  Then <assign> to role "HR"\n  And <set priority> to "high"\n  And <notify> role "HR" with "A new one"\n\nRule: Later\n  When 1 day after <task created>\n  Then <remind> \${actors.candidate}\n`;
    const feature = `Feature: P\n  Scenario: S\n    Given it is Monday 9:00\n    When the task is created\n    Then ?\n`;
    const [s] = (await testRules({ rules, feature, file: 'P' })).scenarios;
    assert.deepEqual(s.checks, [], 'Then ? is not a check');
    assert.deepEqual(s.proposals, [{ line: 5, keyword: 'Then', steps: [
        'it is offered to "HR"', 'it is high', '"HR" is told "A new one"', 'rule "R" decided it', '1 timer is waiting'] }]);
    const kept = feature.replace('    Then ?\n', s.proposals[0].steps.map((st, i) => `    ${i ? 'And' : 'Then'} ${st}\n`).join(''));
    const [again] = (await testRules({ rules, feature: kept, file: 'P' })).scenarios;
    assert.ok(again.passed && again.checks.length === 5 && again.checks.every(c => c.passed), JSON.stringify(again.checks));
});
