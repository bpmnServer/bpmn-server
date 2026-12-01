/**
 * Rules tested on their own (docs/design/work-rules.md §7.1): a feature makes up people and a case, sets the clock, raises
 * events and moves time on, and checks what the rules decided. No model runs, and nothing is done: telling, retrying,
 * calling are recorded for the checks. `<Model name>.rules.feature` beside `<Model name>.rules`.
 *
 *   Feature: Leave rules
 *     Background:
 *       Given the people:
 *         | name | groups | manager |
 *         | Ann  | Staff  | Bob     |
 *     Scenario: Late approval goes up
 *       Given a case with "requester" = "Ann" and "days" = 3
 *       And it is Monday 9:00
 *       When the task "Approve" is created
 *       Then it is assigned to "Bob"
 *       When 2 days pass
 *       Then it is assigned to "Carol"
 */
import fs from 'node:fs';
import path from 'node:path';
import { addDuration, parseDuration, parseMoment, DURATION } from './time.js';
import { compileRules, type RuleSet, type Problem } from './language.js';
import { applyToState, describe, fire, handle, timersFor, type Outcome, type RuleEvent, type Timer } from './runner.js';
import { choose, fill, listOf, toDate, valueOf, type CaseState, type Person, type Scope, type TaskState } from './evaluate.js';

export interface RulesTestScenario { name: string; passed: boolean; failures: string[]; happened: string[] }
export interface RulesTestResult {
    feature: string;
    scenarios: RulesTestScenario[];
    /** what no scenario reached: rules, table rows, definitions */
    notReached: string[];
    problems: Problem[];
    notes: string[];
}

interface Step { keyword: string; text: string; line: number; table?: string[][] }
interface ScenarioDef { name: string; steps: Step[]; examples?: string[][] }

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

function readFeature(text: string): { name: string; background: Step[]; scenarios: ScenarioDef[] } {
    let name = '';
    const background: Step[] = [];
    const scenarios: ScenarioDef[] = [];
    let target: Step[] | null = null;
    let current: ScenarioDef | null = null;
    let inExamples = false;
    String(text ?? '').replace(/\r\n/g, '\n').split('\n').forEach((raw, i) => {
        const line = raw.trim();
        if (!line || line.startsWith('#')) return;
        let m: RegExpExecArray | null;
        if ((m = /^Feature:\s*(.*)$/.exec(line))) { name = m[1].trim(); return; }
        if (/^Background:/.test(line)) { target = background; current = null; inExamples = false; return; }
        if ((m = /^Scenario(?: Outline)?:\s*(.*)$/.exec(line))) {
            current = { name: m[1].trim(), steps: [] };
            scenarios.push(current);
            target = current.steps;
            inExamples = false;
            return;
        }
        if (/^Examples:/.test(line)) { inExamples = true; if (current) current.examples = []; return; }
        if (line.startsWith('|')) {
            if (inExamples && current) { current.examples!.push(cells(line)); return; }
            const last = target?.[target.length - 1];
            if (last) (last.table ??= []).push(cells(line));
            return;
        }
        if ((m = /^(Given|When|Then|And|But)\s+(.*)$/.exec(line)) && target) target.push({ keyword: m[1], text: m[2].trim(), line: i + 1 });
    });
    return { name, background, scenarios };
}

const unquote = (v: string) => { const t = String(v ?? '').trim(); return /^"[^"]*"$/.test(t) ? t.slice(1, -1) : t; };
const literal = (v: string): any => {
    const t = String(v ?? '').trim();
    if (/^"[^"]*"$/.test(t)) return t.slice(1, -1);
    if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
    if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
    return t;
};
const camel = (words: string) => words.trim().toLowerCase().replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase());
const names = (text: string) => (text.match(/"[^"]*"/g) ?? [text]).map(unquote).map(s => s.trim()).filter(Boolean);
const same = (a: any, b: any) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/** One scenario's world: the case, the clock, the timers, what happened. */
class World {
    people: Person[] = [];
    now: Date = parseMoment('Monday 9:00')!;
    case: CaseState = { id: 'case-1', process: '', data: {}, startedAt: this.now, status: 'running', tasks: [] };
    task: TaskState | null = null;
    timers: Timer[] = [];
    failures = new Map<string, number>();
    happened: { at: Date; outcome: Outcome; text: string; message?: string }[] = [];
    windowStart = 0;
    lastPassage: [number, number] | null = null;
    trace = new Set<string>();
    count = 0;
    constructor(public sets: RuleSet[], public decisionsFolder: string | null) { }

    scope(task: TaskState | null = this.task): Scope {
        return {
            sets: this.sets, case: this.case, task, now: this.now, decisionsFolder: this.decisionsFolder, trace: this.trace, worked: new Map(),
            failures: undefined,
            directory: {
                people: () => this.people,
                openTasks: name => (Number(this.people.find(p => same(p.name, name))?.openTasks) || 0)
                    + this.case.tasks.filter(t => t.status === 'wait' && same(t.assignee, name)).length,
            },
        };
    }

    async raise(event: RuleEvent, task: TaskState | null = this.task, failures?: number) {
        const scope = this.scope(task);
        scope.failures = failures;
        const outcomes = await handle(scope, event);
        this.apply(scope, outcomes, task);
    }

    apply(scope: Scope, outcomes: Outcome[], task: TaskState | null) {
        const applied = applyToState(scope, outcomes);
        for (const o of outcomes)
            this.happened.push({ at: this.now, outcome: o, text: describe(o), message: o.message ? fill(o.message, scope) : undefined });
        if (task && applied.escalated) this.timers.push(...timersFor(scope, 'escalated', task));
        if (task && applied.dueChanged) {
            this.timers = this.timers.filter(t => !(t.taskId === task.id && t.dueAt != null));
            this.timers.push(...timersFor(scope, 'due', task));
        }
    }

    async pass(until: Date) {
        const start = this.happened.length;
        for (; ;) {
            this.timers.sort((a, b) => a.at.getTime() - b.at.getTime());
            const next = this.timers[0];
            if (!next || next.at.getTime() > until.getTime()) break;
            this.timers.shift();
            this.now = next.at;
            const task = next.taskId ? this.case.tasks.find(t => t.id === next.taskId) ?? null : this.task;
            const scope = this.scope(task);
            this.apply(scope, await fire(scope, next), task);
        }
        this.now = until;
        this.lastPassage = [start, this.happened.length];
    }

    taskNamed(name: string): TaskState | null {
        return [...this.case.tasks].reverse().find(t => same(t.name, name) || same(t.elementId, name)) ?? null;
    }

    window() { return this.happened.slice(this.windowStart).filter(h => h.outcome.applied); }
}

/** A test's people table: a row each; headers in words (`certified for`, `safety license until`) are attributes. */
function peopleOf(table: string[][]): Person[] {
    const [header, ...rows] = table;
    return rows.map(row => Object.fromEntries(header.map((h, i) => {
        const key = camel(h);
        const value = row[i] ?? '';
        if (key === 'away') return [key, /^(yes|true)$/i.test(value)];
        if (key === 'senior') return [key, /^(yes|true)$/i.test(value)];
        if (key === 'openTasks') return [key, Number(value) || 0];
        return [key, value];
    })) as Person);
}

/** Runs a scenario's steps; what failed is said in words. */
async function runScenario(world: World, steps: Step[], failures: string[]) {
    for (const step of steps) {
        const text = step.text;
        let m: RegExpExecArray | null;
        const fail = (message: string) => failures.push(`line ${step.line}: ${text}: ${message}`);
        try {
            // ---- Given
            if (/^the people:?$/i.test(text)) { world.people = peopleOf(step.table ?? []); continue; }
            if (/^the working hours are /i.test(text)) continue; // the business calendar is future: working days are Monday to Friday
            if (/^a case:?$/i.test(text) && step.table) {
                const [header, row] = step.table;
                header.forEach((h, i) => { world.case.data[h] = literal(row?.[i] ?? ''); });
                world.case.requester = world.case.data.requester ?? world.case.requester;
                continue;
            }
            if ((m = /^a case with (.+)$/i.exec(text))) {
                for (const [, field, value] of m[1].matchAll(/"([^"]+)"\s*=\s*("[^"]*"|[^\s"]+)/g)) world.case.data[field] = literal(value);
                world.case.requester = world.case.data.requester ?? world.case.requester;
                continue;
            }
            if ((m = /^it is (.+)$/i.exec(text)) && parseMoment(m[1])) {
                world.now = parseMoment(m[1])!;
                if (!world.case.tasks.length) world.case.startedAt = world.now;
                continue;
            }
            if ((m = /^"([^"]+)" is away today$/i.exec(text))) {
                const person = world.people.find(p => same(p.name, m![1]));
                if (!person) { fail(`there is no ${m[1]} in the people`); continue; }
                const from = new Date(world.now); from.setHours(0, 0, 0, 0);
                const to = new Date(world.now); to.setHours(23, 59, 59, 999);
                person.away = { from, to };
                continue;
            }
            // ---- When
            if ((m = /^a case starts$/i.exec(text))) {
                world.windowStart = world.happened.length;
                world.case.startedAt = world.now;
                await world.raise({ on: 'case', what: 'starts' }, null);
                world.timers.push(...timersFor(world.scope(null), 'case', null));
                continue;
            }
            if ((m = /^the task "([^"]+)" is created$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const task: TaskState = { id: `task-${++world.count}`, name: m[1], elementId: m[1], status: 'wait', createdAt: world.now, escalations: 0,
                    candidateUsers: [], candidateGroups: [] };
                world.case.tasks.push(task);
                world.task = task;
                if (world.case.tasks.length === 1) {
                    world.case.startedAt = world.case.startedAt ?? world.now;
                    world.timers.push(...timersFor(world.scope(null), 'case', null));
                }
                await world.raise({ on: 'task', what: 'created', task }, task);
                world.timers.push(...timersFor(world.scope(task), 'created', task));
                continue;
            }
            if ((m = /^the task "([^"]+)" is completed(?: with "([^"]+)" = ("[^"]*"|\S+))?(?: by "([^"]+)")?$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const task = world.taskNamed(m[1]);
                if (!task) { fail(`there is no task ${m[1]}`); continue; }
                if (m[2]) world.case.data[m[2]] = literal(m[3]);
                task.status = 'end';
                task.completedBy = m[4] ?? task.assignee ?? null;
                world.task = task;
                await world.raise({ on: 'task', what: 'completed', task }, task);
                continue;
            }
            if ((m = /^the task "([^"]+)" is (claimed|released|reassigned|cancelled|sent back)(?: by "([^"]+)"| to "([^"]+)")?$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const task = world.taskNamed(m[1]);
                if (!task) { fail(`there is no task ${m[1]}`); continue; }
                const what = m[2].toLowerCase();
                if (what === 'claimed') task.assignee = m[3] ?? task.assignee;
                if (what === 'released') { task.lastAssignee = task.assignee; task.assignee = null; }
                if (what === 'reassigned') { task.lastAssignee = task.assignee; task.assignee = m[4] ?? m[3] ?? null; }
                if (what === 'cancelled') task.status = 'cancelled';
                world.task = task;
                await world.raise({ on: 'task', what, task }, task);
                continue;
            }
            if ((m = new RegExp(`^(${DURATION}) pass(?:es)?$`, 'i').exec(text))) {
                world.windowStart = world.happened.length;
                const duration = parseDuration(m[1].replace(/\bmore\s+/i, ''));
                await world.pass(addDuration(world.now, duration!));
                continue;
            }
            if ((m = /^the service "([^"]+)" fails(?: (\d+) more times?)?$/i.exec(text))) {
                world.windowStart = world.happened.length;
                for (let n = 0; n < Number(m[2] ?? 1); n++) {
                    const count = (world.failures.get(m[1]) ?? 0) + 1;
                    world.failures.set(m[1], count);
                    await world.raise({ on: 'service', name: m[1], what: 'fails' }, world.task, count);
                }
                continue;
            }
            if ((m = /^the service "([^"]+)" answers "([^"]+)"$/i.exec(text))) {
                world.windowStart = world.happened.length;
                await world.raise({ on: 'service', name: m[1], what: 'answers', code: m[2] }, world.task, world.failures.get(m[1]));
                continue;
            }
            if ((m = /^a message "([^"]+)" arrives$/i.exec(text))) {
                world.windowStart = world.happened.length;
                await world.raise({ on: 'message', name: m[1] });
                continue;
            }
            // ---- Then
            const task = world.task;
            if ((m = /^it is (assigned|offered|given|escalated) to (.+)$/i.exec(text))) {
                if (!task) { fail('no task yet'); continue; }
                const expected = names(m[2]);
                const actual = task.assignee ? [task.assignee] : [...(task.candidateUsers ?? []), ...(task.candidateGroups ?? [])];
                const ok = expected.length === actual.length && expected.every(e => actual.some(a => same(a, e)));
                if (!ok) fail(`it is ${task.assignee ? `assigned to ${task.assignee}` : `offered to ${actual.join(', ') || 'no one'}`}`);
                continue;
            }
            if ((m = /^it is due in (.+)$/i.exec(text))) {
                const duration = parseDuration(m[1]);
                const expected = task && duration ? addDuration(task.createdAt, duration) : null;
                if (!task?.dueDate || !expected || task.dueDate.getTime() !== expected.getTime()) fail(`it is due ${task?.dueDate?.toString() ?? 'never'}, not ${expected?.toString()}`);
                continue;
            }
            if ((m = /^it is due (.+)$/i.exec(text))) {
                const expected = parseMoment(m[1]) ?? toDate(m[1]);
                if (!task?.dueDate || !expected || task.dueDate.getTime() !== expected.getTime()) fail(`it is due ${task?.dueDate?.toString() ?? 'never'}`);
                continue;
            }
            if ((m = /^it is (urgent|high|normal|low)(?: priority)?$/i.exec(text))) {
                if (!same(task?.priority, m[1])) fail(`its priority is ${task?.priority ?? 'none'}`);
                continue;
            }
            if ((m = /^it is marked late$/i.exec(text))) { if (!task?.late) fail('it is not marked late'); continue; }
            if ((m = /^it was escalated (\d+) times?$/i.exec(text))) {
                if ((task?.escalations ?? 0) !== Number(m[1])) fail(`it was escalated ${task?.escalations ?? 0} times`);
                continue;
            }
            if ((m = /^(.+?) (?:is|are) told "([^"]*)"$/i.exec(text))) {
                const who = names(m[1]);
                const expected = fill(m[2], world.scope());
                const told = world.window().filter(h => h.outcome.verb === 'tell');
                const found = told.find(h => who.every(w => [...h.outcome.who!.users, ...h.outcome.who!.groups].some(x => same(x, w))) && same(h.message, expected));
                if (!found) fail(told.length ? `told: ${told.map(h => `${[...h.outcome.who!.users, ...h.outcome.who!.groups].join(', ')} "${h.message}"`).join('; ')}` : 'no one was told anything');
                continue;
            }
            if ((m = /^(.+?) (?:is|are) reminded$/i.exec(text))) {
                const who = names(m[1]);
                const found = world.window().some(h => h.outcome.verb === 'remind' && who.every(w => [...h.outcome.who!.users, ...h.outcome.who!.groups].some(x => same(x, w))));
                if (!found) fail('not reminded');
                continue;
            }
            if ((m = /^it is tried again in (.+)$/i.exec(text))) {
                const found = world.window().some(h => h.outcome.verb === 'other' && h.outcome.name === 'try again' && same(parseDuration(h.outcome.args?.in)?.amount, parseDuration(m![1])?.amount));
                if (!found) fail(`not tried again (${world.window().map(h => h.text).join('; ') || 'nothing happened'})`);
                continue;
            }
            if ((m = /^it is sent back to (.+)$/i.exec(text))) {
                const found = world.window().some(h => h.outcome.verb === 'other' && h.outcome.name === 'send back');
                if (!found) fail('not sent back');
                continue;
            }
            if ((m = /^rule "([^"]+)" decided it$/i.exec(text))) {
                if (!world.window().some(h => same(h.outcome.rule.name, m![1]))) fail(`it was decided by ${[...new Set(world.window().map(h => `"${h.outcome.rule.name}"`))].join(', ') || 'no rule'}`);
                continue;
            }
            if (/^nothing (?:else )?happened$/i.test(text)) {
                const [from, to] = world.lastPassage ?? [world.windowStart, world.happened.length];
                const happened = world.happened.slice(from, to).filter(h => h.outcome.applied);
                if (happened.length) fail(`happened: ${happened.map(h => h.text).join('; ')}`);
                continue;
            }
            if ((m = /^"([^"]+)" is (.+)$/i.exec(text))) {
                if (!same(world.case.data[m[1]], literal(m[2]))) fail(`it is ${JSON.stringify(world.case.data[m[1]])}`);
                continue;
            }
            if ((m = /^an? (.+?) (?:is|are) (.+)$/i.exec(text)) && world.sets.some(s => s.definitions.get(m![1].toLowerCase())?.kind === 'people')) {
                const definition = world.sets.map(s => s.definitions.get(m![1].toLowerCase())).find(Boolean)!;
                const found = await choose(definition.criteria!, world.scope());
                const expected = /^no one$/i.test(m[2]) ? [] : names(m[2]);
                if (found.length !== expected.length || !expected.every(e => found.some(f => same(f, e)))) fail(`it is ${found.join(', ') || 'no one'}`);
                continue;
            }
            if ((m = /^the (.+?) is (.+)$/i.exec(text))) {
                const actual = await valueOf(`the ${m[1]}`, world.scope());
                const moment = parseMoment(m[2]);
                const ok = moment && actual instanceof Date ? actual.getTime() === moment.getTime() : same(actual, literal(m[2]));
                if (!ok) fail(`it is ${actual instanceof Date ? actual.toString() : JSON.stringify(actual)}`);
                continue;
            }
            fail('this step is not one the rules tests know');
        }
        catch (error) {
            fail(`failed: ${error?.message ?? error}`);
        }
    }
}

/** Every rule, table row and definition of a set, for the coverage. */
function reachable(set: RuleSet): string[] {
    const all: string[] = [];
    for (const rule of set.rules) {
        all.push(`rule:${rule.name}`);
        for (const action of rule.actions)
            if (action.verb === 'table') action.rows.forEach((_, i) => all.push(`rule:${rule.name}:row ${i + 1}`));
    }
    for (const definition of set.definitions.values())
        if (!set.file || !/common\.rules$/i.test(set.file)) all.push(`definition:${definition.term}`);
    return all;
}

/**
 * A feature's scenarios run against rules: `rules` a file's text (or a compiled set), `common` common.rules' text,
 * `decisionsFolder` where a rule's named decisions are.
 */
export async function testRules({ rules, feature, common, file = 'rules', decisionsFolder = null }:
    { rules: string | RuleSet; feature: string; common?: string | null; file?: string; decisionsFolder?: string | null }): Promise<RulesTestResult> {
    const commonSet = common ? compileRules(common, 'common.rules') : null;
    const set = typeof rules === 'string' ? compileRules(rules, file, commonSet) : rules;
    const sets = [set, ...(commonSet ? [commonSet] : [])];
    const read = readFeature(feature);
    const scenarios: RulesTestScenario[] = [];
    const trace = new Set<string>();
    const expanded: ScenarioDef[] = read.scenarios.flatMap(s => {
        if (!s.examples?.length) return [s];
        const [header, ...rows] = s.examples;
        return rows.map((row, r) => ({
            name: `${s.name} (${r + 1})`,
            steps: s.steps.map(step => ({
                ...step,
                text: step.text.replace(/<([^>]+)>/g, (all, key) => header.includes(key) ? row[header.indexOf(key)] : all),
                table: step.table?.map(line => line.map(cell => cell.replace(/<([^>]+)>/g, (all, key) => header.includes(key) ? row[header.indexOf(key)] : all))),
            })),
        }));
    });
    for (const scenario of expanded) {
        const world = new World(sets, decisionsFolder);
        world.case.process = set.name;
        world.trace = trace;
        const failures: string[] = [];
        await runScenario(world, [...read.background, ...scenario.steps], failures);
        scenarios.push({ name: scenario.name, passed: !failures.length && !set.problems.some(p => p.severity === 'error'), failures, happened: world.happened.map(h => `${h.at.toISOString()} ${h.text}`) });
    }
    const notReached = sets.flatMap(reachable).filter(id => !trace.has(id));
    const notes = /working hours are/i.test(feature) ? ['working hours are not counted yet: the business calendar is future; working days are Monday to Friday'] : [];
    return { feature: read.name, scenarios, notReached, problems: sets.flatMap(s => s.problems), notes };
}

/** Every `<name>.rules.feature` of a models folder, run against its `<name>.rules` (and common.rules). */
export async function testRulesFolder(folder: string): Promise<{ file: string; result: RulesTestResult }[]> {
    if (!folder || !fs.existsSync(folder)) return [];
    const common = fs.existsSync(path.join(folder, 'common.rules')) ? fs.readFileSync(path.join(folder, 'common.rules'), 'utf8') : null;
    const out: { file: string; result: RulesTestResult }[] = [];
    for (const name of fs.readdirSync(folder).filter(f => /\.rules\.feature$/i.test(f)).sort()) {
        const rulesFile = path.join(folder, name.replace(/\.feature$/i, ''));
        if (!fs.existsSync(rulesFile)) continue;
        out.push({
            file: name,
            result: await testRules({ rules: fs.readFileSync(rulesFile, 'utf8'), file: path.basename(rulesFile), feature: fs.readFileSync(path.join(folder, name), 'utf8'), common, decisionsFolder: folder }),
        });
    }
    return out;
}
