/**
 * Policies tested on their own (docs/design/work-rules-syntax.md, Testing rules on their own): a feature makes up resources
 * and a case, sets the clock, raises events, asks requests and moves time on, and checks what the policy decided and why.
 * No model runs, and nothing is done: telling, retrying, calling are recorded for the checks. `<Name>.rules.feature`
 * beside `<Name>.rules` in policies/.
 *
 *   Feature: Approval policy
 *     Background:
 *       Given the resources:
 *         | name | groups | manager |
 *         | Ann  | Staff  | Bob     |
 *     Scenario: Late approval goes up
 *       Given a task with "requester" = "Ann" and "days" = 3
 *       And it is Monday 9:00
 *       When the task is created
 *       Then it is assigned to "Bob"
 *       When 2 days pass
 *       Then it is assigned to "Carol"
 *       And the Rationale says "still not done"
 */
import fs from 'node:fs';
import path from 'node:path';
import { DocumentQuery } from 'bpmn-server';
import { addDuration, parseDuration, parseMoment, DURATION } from './time.js';
import { compileRules, type RuleSet, type Problem } from './language.js';
import { answerRequest, applyToState, describe, fire, handle, timersFor, type Outcome, type RequestAnswer, type RuleEvent, type Timer } from './runner.js';
import { choose, fill, fillAsync, listOf, toDate, valueOf, type CaseState, type Person, type Scope, type TaskState } from './evaluate.js';
import { seeQueryOfSets } from './requests.js';

/** One thing a scenario saw happen, for a reader: the rule that did it, what, and why. */
export interface RulesTestStep { /** when, by the scenario's clock: Mon 5 Jan 09:00 */ at: string; rule: string | null; /** the rule's place in its policy: 1 for its first */ number?: number; did: string; why: string[]; message?: string }
/** A check of a scenario (a Then step, and the And and But after it): whether it held, and if not what was found. */
export interface RulesTestCheck { at: string; step: string; line: number; passed: boolean; found?: string }
/** A `Then ?` step: the checks that hold there, proposed for the author to keep in its place. */
export interface RulesTestProposal { line: number; keyword: string; steps: string[] }
export interface RulesTestScenario { name: string; passed: boolean; failures: string[]; happened: string[]; steps: RulesTestStep[]; checks: RulesTestCheck[]; proposals: RulesTestProposal[] }

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A date as a reader says it, in the scenario's clock: Wed 7 Jan 09:00. */
export function readableDate(d: Date): string {
    return `${WEEKDAY[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
/** What happened, for a reader: its rule apart, its dates readable. */
function stepOf(h: { at: Date; outcome?: Outcome; text: string; why: string[]; message?: string }, numbers: Map<string, number>): RulesTestStep {
    // the rule's parenthesis ends the line (describe): what is before it may hold its own
    const named = /\s*\(rule "([^"]+)"(.*)\)$/.exec(h.text);
    const rule = h.outcome?.rule?.name ?? named?.[1] ?? null;
    const extra = named?.[2]?.replace(/^[,;]\s*/, '').trim();
    const did = (named ? h.text.replace(named[0], '') : h.text)
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, iso => readableDate(new Date(iso))) + (extra ? ` (${extra})` : '');
    const why = h.why.map(w => w.replace(/^cancelled by (.+)$/, (_, events) => `cancelled if ${events.split(/, */).map((e: string) => e.replace('.', ' ')).join(', ')} happens first`));
    const number = rule ? numbers.get(rule) : undefined;
    return { at: readableDate(h.at), rule, ...(number ? { number } : {}), did: did.trim(), why, ...(h.message ? { message: h.message } : {}) };
}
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
const REQUEST: Record<string, string> = { 'see the data of': 'data', 'see the events of': 'events', see: 'see', claim: 'claim', complete: 'complete', assign: 'assign', restart: 'restart' };

interface Happened { at: Date; outcome?: Outcome; text: string; why: string[]; message?: string }

/** One scenario's world: the case, the clock, the timers, what happened. */
class World {
    people: Person[] = [];
    now: Date = parseMoment('Monday 9:00')!;
    case: CaseState = { id: 'case-1', process: '', data: {}, startedAt: this.now, status: 'running', tasks: [] };
    task: TaskState | null = null;
    timers: Timer[] = [];
    failures = new Map<string, number>();
    happened: Happened[] = [];
    windowStart = 0;
    lastPassage: [number, number] | null = null;
    trace = new Set<string>();
    count = 0;
    /** what does not answer: the directory, a manager lookup, a term's service (by name) */
    down = new Set<string>();
    /** the terms the application's findResources applies (a test's), and what it was asked */
    finds: string[] | null = null;
    asked: any[] = [];
    answer: RequestAnswer | null = null;
    startItem = 'start-1';
    constructor(public sets: RuleSet[], public decisionsFolder: string | null) { }

    scope(task: TaskState | null = this.task, asker: Scope['asker'] = null): Scope {
        return {
            sets: this.sets, case: this.case, task, now: this.now, decisionsFolder: this.decisionsFolder, trace: this.trace, worked: new Map(),
            failures: undefined, asker,
            directory: {
                resources: () => { if (this.down.has('directory')) throw new Error('the directory does not answer'); return this.people; },
                managerOf: (name: string) => { if (this.down.has('directory')) throw new Error('the directory does not answer'); return this.people.find(p => same(p.name, name))?.manager ?? null; },
                ...(this.finds ? { findResources: (request: any) => {
                    this.asked.push(request);
                    const applied = request.terms.filter((t: any) => this.finds!.some(f => same(f, t.term)));
                    const holds = (p: any, t: any) => listOf(p[t.field ?? t.term]).some(v => same(v, t.value));
                    return { resources: this.people.filter(p => applied.every((t: any) => holds(p, t))), applied: applied.map((t: any) => t.term) };
                } } : {}),
                ...(this.down.size ? { predicate: (service: string, name: string, value: any) => {
                    if (this.down.has(service.toLowerCase()) || this.down.has('directory')) throw new Error(`${service} does not answer`);
                    return listOf((this.people.find(p => same(p.name, name)) as any)?.[service]).some(v => same(v, value));
                } } : {}),
                openTasks: name => (Number(this.people.find(p => same(p.name, name))?.openTasks) || 0)
                    + this.case.tasks.filter(t => t.status === 'wait' && same(t.assignee, name)).length,
            },
        };
    }

    note(text: string, why: string[] = []) { this.happened.push({ at: this.now, text, why }); }

    /** The task's timers that this event ends (a case's end: all of them). */
    cancel(itemIds: string[], event: string) {
        const ending = event.startsWith('case.');
        const gone = this.timers.filter(t => itemIds.includes(t.itemId) && (ending || t.cancelEvent.includes(event)));
        this.timers = this.timers.filter(t => !gone.includes(t));
        for (const t of gone) this.note(`timer cancelled (rule "${t.ruleId}", ${event})`, [`cancelled by ${event}`]);
    }

    keep(timers: Timer[]) {
        this.timers.push(...timers);
        for (const t of timers) this.note(`timer set for ${t.timeDue.toISOString()}${t.basis ? `, ${t.basis}` : ''} (rule "${t.ruleId}")`, [`cancelled by ${t.cancelEvent.join(', ')}`]);
    }

    async raise(event: RuleEvent, task: TaskState | null = this.task, failures?: number) {
        if (event.on === 'task' && task && event.what !== 'created') this.cancel([task.id], `task.${event.what}`);
        const scope = this.scope(task);
        scope.failures = failures;
        const outcomes = await handle(scope, event);
        // a due date set as the task is created is timed with its creation (timersFor 'created')
        await this.apply(scope, outcomes, task, !(event.on === 'task' && event.what === 'created'));
        if (event.on === 'task' && task) {
            if (event.what === 'created') this.keep(timersFor(scope, 'created', task));
            this.keep(timersFor(scope, `event:${event.what}`, task));
        }
    }

    async apply(scope: Scope, outcomes: Outcome[], task: TaskState | null, retimeDue = true) {
        const applied = applyToState(scope, outcomes);
        for (const o of outcomes)
            this.happened.push({ at: this.now, outcome: o, text: describe(o), why: o.why ?? [], message: o.message ? await fillAsync(o.message, scope) : undefined });
        if (task && applied.escalated) { this.cancel([task.id], 'task.escalated'); this.keep(timersFor(scope, 'escalated', task)); }
        if (task && applied.dueChanged && retimeDue) { this.cancel([task.id], 'task.dueChanged'); this.keep(timersFor(scope, 'due', task)); }
    }

    async pass(until: Date) {
        const start = this.happened.length;
        for (; ;) {
            this.timers.sort((a, b) => a.timeDue.getTime() - b.timeDue.getTime());
            const next = this.timers[0];
            if (!next || next.timeDue.getTime() > until.getTime()) break;
            this.timers.shift();
            this.now = next.timeDue;
            const task = this.case.tasks.find(t => t.id === next.itemId) ?? null;
            const scope = this.scope(task);
            const result = await fire(scope, next);
            if ('stale' in result) { this.note(`timer dropped (rule "${next.ruleId}")`, [result.stale]); continue; }
            this.note(`timer fired (rule "${next.ruleId}")`);
            await this.apply(scope, result, task);
            const rule = this.sets.flatMap(s => s.rules).find(r => r.name === next.ruleId && r.file === next.policyId);
            if (task && task.status === 'wait' && rule?.when.on === 'time' && rule.when.kind === 'schedule') this.keep(timersFor(scope, 'schedule', task, task.id, rule));
        }
        this.now = until;
        this.lastPassage = [start, this.happened.length];
    }

    taskNamed(name?: string | null): TaskState | null {
        if (!name) return this.task;
        return [...this.case.tasks].reverse().find(t => same(t.name, name) || same(t.elementId, name)) ?? null;
    }

    /** The groups of a person of the test's people. */
    groupsOf(name: string): string[] { return listOf(this.people.find(p => same(p.name, name))?.groups); }

    window() { return this.happened.slice(this.windowStart).filter(h => !h.outcome || h.outcome.applied); }
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A date as a check writes it, that parseMoment reads back: Wednesday 7 January 09:00. */
const momentText = (d: Date) => `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const quoted = (names: string[]) => names.map(n => `"${n}"`).join(' and ');

/**
 * `Then ?`: the checks that hold now, in the steps the tests know: the request's answer, who has the task, its due date and
 * priority, who was told or reminded, the rules that decided, the timers waiting. Each holds when run, by construction.
 */
function proposeChecks(world: World, task: TaskState | null): string[] {
    const out: string[] = [];
    const window = world.window();
    if (world.answer?.answer && window.some(h => /asked to|no rule answers/.test(h.text) || h.outcome?.verb === 'allow' || h.outcome?.verb === 'deny'))
        out.push(`it is ${world.answer.answer === 'deny' ? 'denied' : 'allowed'}`);
    if (task) {
        const offered = [...(task.candidateUsers ?? []), ...(task.candidateGroups ?? [])];
        if (task.assignee) out.push(`it is assigned to "${task.assignee}"`);
        else if (offered.length) out.push(`it is offered to ${quoted(offered)}`);
        if (task.dueDate) out.push(`it is due ${momentText(task.dueDate)}`);
        if (task.priority) out.push(`it is ${task.priority}`);
        if (task.escalations) out.push(`it was escalated ${task.escalations} time${task.escalations === 1 ? '' : 's'}`);
        if (task.late) out.push('it is marked late');
    }
    for (const h of window) {
        const who = h.outcome?.who ? [...h.outcome.who.users, ...h.outcome.who.groups] : [];
        if (h.outcome?.verb === 'tell' && who.length && h.message != null && !/"/.test(h.message)) out.push(`${quoted(who)} ${who.length === 1 ? 'is' : 'are'} told "${h.message}"`);
        if (h.outcome?.verb === 'remind' && who.length) out.push(`${quoted(who)} ${who.length === 1 ? 'is' : 'are'} reminded`);
    }
    for (const rule of new Set(window.filter(h => h.outcome && !['tell', 'remind'].includes(h.outcome.verb)).map(h => h.outcome!.rule.name)))
        out.push(`rule "${rule}" decided it`);
    out.push(world.timers.length ? `${world.timers.length} timer${world.timers.length === 1 ? ' is' : 's are'} waiting` : 'no timers are waiting');
    return [...new Set(out)];
}

/** A test's people table: a row each; headers in words (`certified for`, `licensed in`, `open tasks`) are attributes. */
export function peopleTable(table: string[][]): Person[] {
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

/** Whether someone may see the case by the rules' answer: a deny, no; an allow, yes; none, yes unless a see rule allows only some. */
function canSee(answer: RequestAnswer | null, sets: RuleSet[]): boolean {
    if (answer?.answer === 'deny') return false;
    if (answer?.answer === 'allow') return true;
    return !sets.some(s => s.rules.some(r => r.when.on === 'request' && r.when.action === 'see' && r.actions.some(a => a.verb === 'allow')));
}

/** Runs a scenario's steps; what failed is said in words. */
async function runScenario(world: World, steps: Step[], failures: string[], checks: RulesTestCheck[] = [], proposals: RulesTestProposal[] = []) {
    let phase = 'Given';
    for (const step of steps) {
      if (['Given', 'When', 'Then'].includes(step.keyword)) phase = step.keyword;
      const before = failures.length;
      try {
        const text = step.text;
        let m: RegExpExecArray | null;
        const fail = (message: string) => failures.push(`line ${step.line}: ${text}: ${message}`);
        try {
            // ---- Given
            if (/^the resources:?$/i.test(text)) { world.people = peopleTable(step.table ?? []); continue; }
            // a lookup that fails: the directory is down, the service "isLicensedIn" is down
            if ((m = /^the (directory|service "([^"]+)") is down$/i.exec(text))) { world.down.add((m[2] ?? 'directory').toLowerCase()); continue; }
            // the application finds resources itself, applying these terms in its query: by "groups", "licensedStates"
            if ((m = /^the application finds resources by (.+)$/i.exec(text))) { world.finds = names(m[1]); continue; }
            if (/^the working hours are /i.test(text)) continue; // the business calendar is future: working days are Monday to Friday
            if (/^an? (?:case|task):?$/i.test(text) && step.table) {
                const [header, row] = step.table;
                header.forEach((h, i) => { world.case.data[h] = literal(row?.[i] ?? ''); });
                world.case.requester = world.case.data.requester ?? world.case.requester;
                continue;
            }
            if ((m = /^an? (?:case|task) with (.+)$/i.exec(text))) {
                for (const [, field, value] of m[1].matchAll(/"([^"]+)"\s*=\s*("[^"]*"|[^\s"]+)/g)) {
                    // the case's actors: "actors.requestor" = "Ann"
                    if (/^actors\./.test(field)) (world.case.actors ??= {})[field.slice(7)] = literal(value);
                    else world.case.data[field.replace(/^data\./, '')] = literal(value);
                }
                world.case.requester = world.case.data.requester ?? world.case.requester;
                continue;
            }
            if ((m = /^it is (.+)$/i.exec(text)) && parseMoment(m[1])) {
                world.windowStart = world.happened.length;
                const at = parseMoment(m[1])!;
                // the clock moved on: what was due by then fires
                if (world.case.tasks.length && at.getTime() > world.now.getTime()) await world.pass(at);
                else world.now = at;
                if (!world.case.tasks.length) world.case.startedAt = world.now;
                continue;
            }
            if ((m = /^"([^"]+)" is away today$/i.exec(text))) {
                const person = world.people.find(p => same(p.name, m![1]));
                if (!person) { fail(`there is no ${m[1]} in the resources`); continue; }
                const from = new Date(world.now); from.setHours(0, 0, 0, 0);
                const to = new Date(world.now); to.setHours(23, 59, 59, 999);
                person.away = { from, to };
                continue;
            }
            // ---- When
            if ((m = /^(?:a|the) case starts$/i.exec(text))) {
                world.windowStart = world.happened.length;
                world.case.startedAt = world.now;
                await world.raise({ on: 'case', what: 'starts' }, null);
                world.keep(timersFor(world.scope(null), 'case', null, world.startItem));
                continue;
            }
            if ((m = /^the case (ends|completes|is cancelled|has an error|fails|is hung|is stuck)$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const what = ({ ends: 'completes', completes: 'completes', 'is cancelled': 'cancelled', 'has an error': 'fails', fails: 'fails', 'is hung': 'stuck', 'is stuck': 'stuck' } as any)[m[1].toLowerCase()];
                if (what === 'completes' || what === 'cancelled') {
                    world.cancel([world.startItem, ...world.case.tasks.map(t => t.id)], what === 'completes' ? 'case.ended' : 'case.cancelled');
                    world.case.status = what === 'completes' ? 'end' : 'cancelled';
                }
                await world.raise({ on: 'case', what }, null);
                continue;
            }
            if ((m = /^the task(?: "([^"]+)")? is created$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const name = m[1] ?? 'task';
                const task: TaskState = { id: `task-${++world.count}`, name, elementId: name, status: 'wait', createdAt: world.now, escalations: 0,
                    candidateUsers: [], candidateGroups: [] };
                if (!world.case.tasks.length) {
                    world.case.startedAt = world.case.startedAt ?? world.now;
                    world.keep(timersFor(world.scope(null), 'case', null, world.startItem));
                }
                world.case.tasks.push(task);
                world.task = task;
                await world.raise({ on: 'task', what: 'created', task }, task);
                continue;
            }
            if ((m = /^the task(?: "([^"]+)")? is completed(?: with "([^"]+)" = ("[^"]*"|\S+))?(?: by "([^"]+)")?$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const task = world.taskNamed(m[1]);
                if (!task) { fail(`there is no task ${m[1] ?? ''}`); continue; }
                if (m[2]) world.case.data[m[2]] = literal(m[3]);
                task.status = 'end';
                task.completedBy = m[4] ?? task.assignee ?? null;
                world.task = task;
                await world.raise({ on: 'task', what: 'completed', task }, task);
                continue;
            }
            if ((m = /^the task(?: "([^"]+)")? is (claimed|released|reassigned|cancelled|sent back|assigned)(?: by "([^"]+)"| to "([^"]+)")?$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const task = world.taskNamed(m[1]);
                if (!task) { fail(`there is no task ${m[1] ?? ''}`); continue; }
                const what = m[2].toLowerCase();
                if (what === 'claimed') task.assignee = m[3] ?? task.assignee;
                if (what === 'released') { task.lastAssignee = task.assignee; task.assignee = null; }
                if (what === 'reassigned' || what === 'assigned') { task.lastAssignee = task.assignee; task.assignee = m[4] ?? m[3] ?? null; }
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
            // a request: "Lee" asks to complete the task
            if ((m = /^"([^"]+)" asks to (see the data of|see the events of|see|claim|complete|assign|restart) (?:the task|the case|it)$/i.exec(text))) {
                world.windowStart = world.happened.length;
                const scope = world.scope(world.task, { name: m[1], groups: world.groupsOf(m[1]) });
                world.answer = await answerRequest(scope, REQUEST[m[2].toLowerCase()]);
                for (const o of world.answer.outcomes)
                    world.happened.push({ at: world.now, outcome: o, text: describe(o), why: o.why ?? [], message: o.message ? await fillAsync(o.message, scope) : undefined });
                if (!world.answer.answer) world.note(`${m[1]} asked to ${m[2]}: no rule answers`);
                continue;
            }
            // ---- Then
            const task = world.task;
            if (text === '?') { proposals.push({ line: step.line, keyword: step.keyword, steps: proposeChecks(world, task) }); continue; }
            if ((m = /^it is (denied|allowed)$/i.exec(text))) {
                const expected = m[1].toLowerCase() === 'denied' ? 'deny' : 'allow';
                if (world.answer?.answer !== expected) fail(`it is ${world.answer?.answer === 'deny' ? 'denied' : world.answer?.answer === 'allow' ? 'allowed' : 'not answered by any rule'}`);
                continue;
            }
            if ((m = /^"([^"]+)" (can|cannot|can not) see the case$/i.exec(text))) {
                const asker = { name: m[1], groups: world.groupsOf(m[1]) };
                const answer = await answerRequest(world.scope(world.task, asker), 'see');
                const sees = canSee(answer.answer ? answer : null, world.sets);
                const expected = m[2].toLowerCase() === 'can';
                if (sees !== expected) { fail(`${m[1]} ${sees ? 'can' : 'cannot'} see it`); continue; }
                // the case list's query says the same (a superset: it may show more, never less)
                const query = seeQueryOfSets(world.sets, { userName: asker.name, userGroups: asker.groups }, world.case.process);
                const doc = { name: world.case.process, data: world.case.data, actors: { initiator: world.case.requester, ...(world.case.actors ?? {}) },
                    items: world.case.tasks.map(t => ({ assignee: t.assignee, candidateUsers: t.candidateUsers, candidateGroups: t.candidateGroups })) };
                const listed = query === null ? true : query === false ? false : DocumentQuery.matches(doc, query);
                if (sees && !listed) fail(`the case list's query would not show it to ${m[1]} (${JSON.stringify(query)})`);
                continue;
            }
            if ((m = /^the Rationale says "([^"]*)"$/i.exec(text))) {
                const wanted = m[1].toLowerCase();
                const said = world.happened.slice(world.windowStart).map(h => [h.text, ...h.why].join(' | '));
                if (!said.some(s => s.toLowerCase().includes(wanted))) fail(`it says: ${said.join(' / ') || 'nothing'}`);
                continue;
            }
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
            if ((m = /^(\d+|no) timers? (?:is|are) waiting$/i.exec(text))) {
                const n = m[1] === 'no' ? 0 : Number(m[1]);
                if (world.timers.length !== n) fail(`${world.timers.length} are waiting: ${world.timers.map(t => `rule "${t.ruleId}" at ${t.timeDue.toISOString()}`).join('; ')}`);
                continue;
            }
            if ((m = /^(.+?) (?:is|are) told "([^"]*)"$/i.exec(text))) {
                const who = names(m[1]);
                const expected = fill(m[2], world.scope());
                const told = world.window().filter(h => h.outcome?.verb === 'tell');
                const found = told.find(h => who.every(w => [...h.outcome!.who!.users, ...h.outcome!.who!.groups].some(x => same(x, w))) && same(h.message, expected));
                if (!found) fail(told.length ? `told: ${told.map(h => `${[...h.outcome!.who!.users, ...h.outcome!.who!.groups].join(', ')} "${h.message}"`).join('; ')}` : 'no one was told anything');
                continue;
            }
            if ((m = /^(.+?) (?:is|are) reminded$/i.exec(text))) {
                const who = names(m[1]);
                const found = world.window().some(h => h.outcome?.verb === 'remind' && who.every(w => [...h.outcome!.who!.users, ...h.outcome!.who!.groups].some(x => same(x, w))));
                if (!found) fail('not reminded');
                continue;
            }
            if ((m = /^it is tried again in (.+)$/i.exec(text))) {
                const found = world.window().some(h => h.outcome?.verb === 'other' && h.outcome.name === 'try again' && same(parseDuration(h.outcome.args?.in)?.amount, parseDuration(m![1])?.amount));
                if (!found) fail(`not tried again (${world.window().map(h => h.text).join('; ') || 'nothing happened'})`);
                continue;
            }
            if ((m = /^it is sent back to (.+)$/i.exec(text))) {
                const found = world.window().some(h => h.outcome?.verb === 'other' && h.outcome.name === 'send back');
                if (!found) fail('not sent back');
                continue;
            }
            if ((m = /^rule "([^"]+)" decided it$/i.exec(text))) {
                if (!world.window().some(h => h.outcome && same(h.outcome.rule.name, m![1]))) fail(`it was decided by ${[...new Set(world.window().filter(h => h.outcome).map(h => `"${h.outcome!.rule.name}"`))].join(', ') || 'no rule'}`);
                continue;
            }
            if (/^nothing (?:else )?happened$/i.test(text)) {
                const [from, to] = world.lastPassage ?? [world.windowStart, world.happened.length];
                const happened = world.happened.slice(from, to).filter(h => h.outcome?.applied);
                if (happened.length) fail(`happened: ${happened.map(h => h.text).join('; ')}`);
                continue;
            }
            if ((m = /^"([^"]+)" is (.+)$/i.exec(text))) {
                if (!same(world.case.data[m[1]], literal(m[2]))) fail(`it is ${JSON.stringify(world.case.data[m[1]])}`);
                continue;
            }
            if ((m = /^an? (.+?) (?:is|are) (not )?(.+)$/i.exec(text)) && world.sets.some(s => s.definitions.get(m![1].toLowerCase())?.kind === 'people')) {
                const definition = world.sets.map(s => s.definitions.get(m![1].toLowerCase())).find(Boolean)!;
                const found = await choose(definition.criteria!, world.scope());
                const listed = /^no one$/i.test(m[3]) ? [] : names(m[3]);
                if (m[2]) {
                    const wrongly = listed.filter(e => found.some(f => same(f, e)));
                    if (wrongly.length) fail(`${wrongly.join(', ')} ${wrongly.length === 1 ? 'is' : 'are'} one (${found.join(', ')})`);
                }
                else if (found.length !== listed.length || !listed.every(e => found.some(f => same(f, e)))) fail(`it is ${found.join(', ') || 'no one'}`);
                continue;
            }
            if ((m = /^the (.+?) is (.+)$/i.exec(text))) {
                const actual = await valueOf(`the ${m[1]}`, world.scope());
                const moment = parseMoment(m[2]);
                const ok = moment && actual instanceof Date ? actual.getTime() === moment.getTime() : same(actual, literal(m[2]));
                if (!ok) fail(`it is ${actual instanceof Date ? actual.toString() : JSON.stringify(actual)}`);
                continue;
            }
            fail('this step is not one the policy tests know');
        }
        catch (error) {
            fail(`failed: ${error?.message ?? error}`);
        }
      }
      finally {
        // a check: whether it held; if not, what was found
        if (phase === 'Then' && step.text !== '?') {
            const found = failures.slice(before).map(f => f.slice(`line ${step.line}: ${step.text}: `.length)).join('; ');
            checks.push({ at: readableDate(world.now), step: `${step.keyword} ${step.text}`, line: step.line, passed: failures.length === before, ...(found ? { found } : {}) });
        }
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
 * A feature's scenarios run against a policy: `rules` its text (or a compiled set), `common` common.rules' text,
 * `decisionsFolder` where a rule's named decisions are; `file` the policy's name.
 */
export async function testRules({ rules, feature, common, file = 'rules', decisionsFolder = null, only = null }:
    { rules: string | RuleSet; feature: string; common?: string | null; file?: string; decisionsFolder?: string | null;
      /** one scenario, by its name (an outline's: each of its examples); else all of them */
      only?: string | null }): Promise<RulesTestResult> {
    const commonSet = common ? compileRules(common, 'common.rules', null, decisionsFolder) : null;
    const set = typeof rules === 'string' ? compileRules(rules, file, commonSet, decisionsFolder) : rules;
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
    // each rule's place in its policy, by the line it starts on (a rule's branches share its number)
    const numbers = new Map<string, number>();
    for (const s of sets) {
        const lines = [...new Set(s.rules.map(r => r.line))].sort((a, b) => a - b);
        for (const r of s.rules) if (!numbers.has(r.name)) numbers.set(r.name, lines.indexOf(r.line) + 1);
    }
    const chosen = only ? expanded.filter(s => s.name === only || s.name.startsWith(`${only} (`)) : expanded;
    for (const scenario of chosen) {
        const world = new World(sets, decisionsFolder);
        world.case.process = set.name;
        world.trace = trace;
        const failures: string[] = [];
        const checks: RulesTestCheck[] = [];
        const proposals: RulesTestProposal[] = [];
        await runScenario(world, [...read.background, ...scenario.steps], failures, checks, proposals);
        scenarios.push({ name: scenario.name, passed: !failures.length && !set.problems.some(p => p.severity === 'error'), failures,
            happened: world.happened.map(h => `${h.at.toISOString()} ${h.text}${h.why.length ? ` [${h.why.join('; ')}]` : ''}`),
            steps: world.happened.map(h => stepOf(h, numbers)), checks, proposals });
    }
    // what no scenario reached: only when all of them ran
    const notReached = only ? [] : sets.flatMap(reachable).filter(id => !trace.has(id));
    const notes = /working hours are/i.test(feature) ? ['working hours are not counted yet: the business calendar is future; working days are Monday to Friday'] : [];
    return { feature: read.name, scenarios, notReached, problems: sets.flatMap(s => s.problems), notes };
}

/**
 * Every `<name>.rules.feature` of a folder (a models folder's policies/, or the models folder itself) run against its
 * `<name>.rules`, with the models folder's common.rules.
 */
export async function testRulesFolder(folder: string): Promise<{ file: string; result: RulesTestResult }[]> {
    if (!folder || !fs.existsSync(folder)) return [];
    const models = path.basename(folder) === 'policies' ? path.dirname(folder) : folder;
    const commonFile = path.join(models, 'common.rules');
    const common = fs.existsSync(commonFile) ? fs.readFileSync(commonFile, 'utf8') : null;
    const out: { file: string; result: RulesTestResult }[] = [];
    for (const name of fs.readdirSync(folder).filter(f => /\.rules\.feature$/i.test(f)).sort()) {
        const rulesFile = path.join(folder, name.replace(/\.feature$/i, ''));
        if (!fs.existsSync(rulesFile)) continue;
        out.push({
            file: name,
            result: await testRules({ rules: fs.readFileSync(rulesFile, 'utf8'), file: path.basename(rulesFile).replace(/\.rules$/i, ''), feature: fs.readFileSync(path.join(folder, name), 'utf8'), common, decisionsFolder: models }),
        });
    }
    return out;
}
