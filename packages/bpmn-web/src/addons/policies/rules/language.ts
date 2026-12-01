/**
 * The work rules language (docs/design/work-rules.md §2, §3): a rules file read into rules and definitions, each sentence
 * matched against the vocabulary. What a sentence means is data here (an event, a condition, an action, people); what it
 * comes to for a case is evaluate.ts's. A sentence that matches nothing is a problem, never silently ignored.
 *
 *   Rules: Leave Application
 *     Definitions:
 *       A customer is premium when "contract" is "premium"
 *     Rule: Approval goes to the manager
 *       When the task "Approve" is created
 *       And "days" is at most 10
 *       Then assign it to the requester's manager
 *       And it is due in 2 working days
 */
import { DURATION, parseDuration, type Duration } from './time.js';
import { compileNotation, isNotation } from './notation.js';

export interface Problem { severity: 'error' | 'warning'; line: number; message: string; file?: string }

// ---- what the sentences mean

/** A time of the calendar a rule waits for: the last or first working day of the month, every day, every working day, a weekday. */
export interface ScheduleSpec { every: 'month-end' | 'month-start' | 'day' | 'working day' | 'weekday'; weekday?: number; at: string; text: string }

/** What a person asks to do (a request): the security add-on's actions before 3.8. */
export type RequestAction = 'see' | 'data' | 'claim' | 'complete' | 'assign' | 'restart' | 'events';

export type EventSpec =
    | { on: 'case'; what: 'starts' | 'completes' | 'cancelled' | 'fails' | 'stuck' }
    | { on: 'field'; field: string }
    | { on: 'task'; task: string | null; what: string; withField?: string; withValue?: string }
    | { on: 'time'; task: string | null; kind: 'notDone' | 'notClaimed' | 'dueIn' | 'due' | 'overdue' | 'caseOpen' | 'date' | 'after' | 'schedule'; duration?: Duration; from?: 'created' | 'escalated'; field?: string; before?: boolean;
        /** kind after: the event the time is counted from */
        after?: { on: 'task'; what: string } | { on: 'case'; what: 'starts' };
        schedule?: ScheduleSpec;
        /** `, until it is reassigned`: more events that cancel its timer */
        until?: string[] }
    | { on: 'request'; action: RequestAction }
    | { on: 'schedule'; text: string }
    | { on: 'person'; what: 'escalateAsked' | 'away' | 'left'; who?: string }
    | { on: 'message'; name: string }
    | { on: 'service'; name: string | null; what: 'fails' | 'answers'; code?: string }
    | { on: 'undeliverable'; who: string };

export type PeopleSpec =
    | { kind: 'role'; role: 'requester' | 'assignee' | 'candidates' | 'manager' | 'senior manager' | 'process owner' | 'administrator' | 'offered' | 'last' | 'asker' }
    | { kind: 'of'; rel: 'manager' | 'deputy'; of: PeopleSpec }
    | { kind: 'completedBy'; task: string }
    | { kind: 'name'; name: string; user?: boolean }
    | { kind: 'someone'; criteria: Criterion[] }
    | { kind: 'term'; term: string; extra: Criterion[] }
    /** the notation's (policy-language.md): a role or group by name; a person's property; one of the case's actors */
    | { kind: 'group'; name: string }
    | { kind: 'prop'; prop: string; of: PeopleSpec }
    | { kind: 'actor'; name: string }
    /** a ${…} expression giving names (the sandbox's) */
    | { kind: 'expr'; code: string };

export type Criterion = { if?: CondSpec } & (
    | { c: 'in'; v: string }
    | { c: 'licensed' | 'admitted' | 'certified' | 'knows' | 'speaks' | 'covering' | 'noConflict'; v: string }
    | { c: 'valid'; attr: string; at: string }
    | { c: 'before'; at: string }
    | { c: 'available'; at: string }
    | { c: 'today' }
    | { c: 'senior' }
    | { c: 'not'; who: PeopleSpec }
    | { c: 'fewest' }
    | { c: 'nearest'; v: string }
    | { c: 'prefer'; inner: Criterion }
    | { c: 'preferLast' }
    /** a predicate the application registers (vocabulary.ts): its service answers, or the person's attribute holds it */
    | { c: 'predicate'; name: string; service?: string; attribute?: string; v: string }
    /** a resource term compared (the notation's @term): the directory's field, or the application's service, answers */
    | { c: 'prop'; prop: string; field: string; service?: string; op: string; v: string });

export type CondSpec =
    | { is: 'field'; field: string; op: 'is' | 'is not' | 'more' | 'less' | 'atLeast' | 'atMost' | 'contains' | 'notContains' | 'given' | 'notGiven'; values: string[] }
    | { is: 'not'; part: CondSpec }
    /** the notation's comparison of any two values: a variable, a literal, a number, a person's property */
    | { is: 'compare'; left: any; op: string; right: any }
    | { is: 'inGroup'; who: PeopleSpec; group: string; not?: boolean }
    /** `they are the requester`, `they are not a qualified technician`: the person asking is one of them */
    | { is: 'askerIs'; who: PeopleSpec[]; not?: boolean }
    | { is: 'isManager'; who: PeopleSpec }
    | { is: 'noAssignee' }
    | { is: 'count'; of: 'escalations' | 'failures'; n: number }
    | { is: 'away'; who: PeopleSpec }
    | { is: 'noOne'; people?: PeopleSpec }
    | { is: 'defined'; key: string }
    | { is: 'valueIs'; term: string; value: string }
    | { is: 'all'; parts: CondSpec[] }
    | { is: 'any'; parts: CondSpec[] };

export type ActionSpec = { text: string; line: number; only?: { n: number; of: 'failures' | 'escalations' } } & (
    | { verb: 'assign' | 'offer' | 'give' | 'escalate'; who: PeopleSpec[]; /** `or to … if there is none` */ orElse?: PeopleSpec[] }
    | { verb: 'takeBack' }
    | { verb: 'decision'; lead: string; decision: string }
    | { verb: 'due'; in?: Duration; by?: string }
    | { verb: 'priority'; value: string }
    | { verb: 'followUp'; in: Duration }
    | { verb: 'tell'; who: PeopleSpec[]; message: string; channel?: string; every?: Duration }
    | { verb: 'remind'; who: PeopleSpec[] }
    | { verb: 'set'; field: string; value: string }
    | { verb: 'record'; message: string }
    | { verb: 'markLate' }
    | { verb: 'allow' }
    | { verb: 'deny' }
    | { verb: 'table'; first: boolean; lead: string; header: string[]; rows: string[][] }
    | { verb: 'other'; name: string; args: Record<string, any> });

/** What a decision decides, when two rules could: one of each wins (§4). */
export type RuleDecisionKind = 'who' | 'due' | 'priority' | 'followUp';
export const decisionKindOf = (action: ActionSpec): RuleDecisionKind | null =>
    ['assign', 'offer', 'give', 'escalate', 'takeBack', 'decision', 'table'].includes(action.verb)
        ? (action.verb === 'table' && !(action as any).header.some((h: string) => WHO_COLUMNS.includes(h)) ? null : 'who')
        : action.verb === 'due' ? 'due' : action.verb === 'priority' ? 'priority' : action.verb === 'followUp' ? 'followUp' : null;

export interface WorkRule {
    name: string;
    line: number;
    file: string;
    /** a rule of common.rules: less specific than a process's own (§4) */
    common: boolean;
    when: EventSpec;
    conditions: CondSpec[];
    conditionTexts: string[];
    actions: ActionSpec[];
}

export interface RuleDefinition {
    term: string;
    line: number;
    kind: 'people' | 'condition' | 'value' | 'table';
    criteria?: Criterion[];
    condition?: CondSpec;
    expr?: string;
    header?: string[];
    rows?: string[][];
    /** a people concept by lookup (the notation's `'approver' : @manager-of user ${data.requester}`) */
    who?: PeopleSpec[];
}

export interface RuleSet {
    name: string;
    file: string;
    rules: WorkRule[];
    definitions: Map<string, RuleDefinition>;
    problems: Problem[];
    /** the notation's Scope: task or case */
    scope?: string;
}

// ---- reading the file into steps

interface Step { keyword: string; text: string; line: number; table?: string[][] }
interface RawRule { name: string; line: number; steps: Step[] }
interface RawDefinition { text: string; line: number; table?: string[][] }

const KEYWORDS = ['When', 'And', 'If', 'Then', 'But'];
const tableRow = (line: string) => line.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());

function read(text: string) {
    const problems: Problem[] = [];
    const rules: RawRule[] = [];
    const definitions: RawDefinition[] = [];
    let name = '';
    let mode: 'none' | 'definitions' | 'rule' = 'none';
    let step: Step | null = null;
    let definition: RawDefinition | null = null;
    const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
    lines.forEach((raw, index) => {
        const line = index + 1;
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        if (trimmed.startsWith('|')) {
            const target = mode === 'definitions' ? definition : step;
            if (!target) { problems.push({ severity: 'error', line, message: 'a table with no sentence above it' }); return; }
            (target.table ??= []).push(tableRow(trimmed));
            return;
        }
        let m: RegExpExecArray | null;
        if ((m = /^(?:Policy|Rules):\s*(.*)$/.exec(trimmed))) { name = m[1].trim(); mode = 'none'; return; }
        if (/^Definitions:\s*$/.test(trimmed)) { mode = 'definitions'; definition = null; return; }
        if ((m = /^Rule:\s*(.+)$/.exec(trimmed))) {
            mode = 'rule'; step = null;
            rules.push({ name: m[1].trim(), line, steps: [] });
            return;
        }
        if (mode === 'definitions') {
            if (/^(A|An|The)\s/.test(trimmed)) {
                definition = { text: trimmed, line };
                definitions.push(definition);
            }
            else if (definition) definition.text += ' ' + trimmed;
            else problems.push({ severity: 'error', line, message: `a definition starts with A, An or The: "${trimmed}"` });
            return;
        }
        if (mode === 'rule') {
            const rule = rules[rules.length - 1];
            const keyword = KEYWORDS.find(k => trimmed === k || trimmed.startsWith(k + ' '));
            if (keyword) {
                step = { keyword, text: trimmed.slice(keyword.length).trim(), line };
                rule.steps.push(step);
            }
            else if (step) step.text += ' ' + trimmed;
            else problems.push({ severity: 'error', line, message: `a rule's sentence starts with When, And, If, Then or But: "${trimmed}"` });
            return;
        }
        problems.push({ severity: 'error', line, message: `not part of a rule or a definition: "${trimmed}"` });
    });
    return { name, rules, definitions, problems };
}

// ---- sentences

const Q = String.raw`"([^"]*)"`;
const clean = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/[.]$/, '');
const TASK = String.raw`(?:the task ${Q}|a user task|a task|the task|it)`;
const taskOf = (m: RegExpExecArray, i = 1): string | null => m[i] ?? null;
const durationOf = (text: string) => parseDuration(text.replace(/\bmore\s+/i, ''));

/** A list of people: `the assignee, the candidates`, `"HR" and the requester`; one `someone ...` or `a <term> ...` is one. */
export function parsePeopleList(text: string, terms: Set<string>): PeopleSpec[] | null {
    const value = clean(text);
    if (/^(someone|a|an)\s/i.test(value) && !/^an? user\b/i.test(value)) {
        const one = parsePeople(value, terms);
        return one ? [one] : null;
    }
    const parts = splitOutsideQuotes(value, /,\s*|\s+and\s+/);
    const all = parts.map(p => parsePeople(p, terms));
    return all.every(Boolean) ? all : null;
}

function splitOutsideQuotes(text: string, separator: RegExp): string[] {
    const parts: string[] = [];
    let current = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '"') quoted = !quoted;
        if (!quoted) {
            const rest = text.slice(i);
            const m = new RegExp('^(?:' + separator.source + ')').exec(rest);
            if (m && m[0].length) { parts.push(current); current = ''; i += m[0].length - 1; continue; }
        }
        current += ch;
    }
    parts.push(current);
    return parts.map(p => p.trim()).filter(Boolean);
}

const ROLES: Record<string, any> = {
    'the requester': 'requester', 'requester': 'requester', 'the assignee': 'assignee', 'assignee': 'assignee',
    'the candidates': 'candidates', 'the manager': 'manager', 'the senior manager': 'senior manager',
    'the process owner': 'process owner', 'the administrator': 'administrator',
    'everyone the task was offered to': 'offered', 'whoever handled it last': 'last',
    'they': 'asker', 'them': 'asker', 'the person asking': 'asker',
};

/** One person, or one group of people. */
export function parsePeople(text: string, terms: Set<string>): PeopleSpec | null {
    const value = clean(text);
    const lower = value.toLowerCase();
    if (ROLES[lower]) return { kind: 'role', role: ROLES[lower] };
    let m: RegExpExecArray | null;
    if ((m = /^(.+?)'s (manager|deputy)$/i.exec(value))) {
        const of = parsePeople(m[1], terms) ?? parsePeople('the ' + m[1], terms);
        return of ? { kind: 'of', rel: m[2].toLowerCase() as any, of } : null;
    }
    if ((m = new RegExp(`^whoever completed ${Q}$`, 'i').exec(value))) return { kind: 'completedBy', task: m[1] };
    if ((m = new RegExp(`^user ${Q}$`, 'i').exec(value))) return { kind: 'name', name: m[1], user: true };
    if ((m = new RegExp(`^${Q}$`).exec(value))) return { kind: 'name', name: m[1] };
    if ((m = /^someone\s+(.+)$/i.exec(value))) {
        const criteria = parseCriteria(m[1], terms);
        return criteria ? { kind: 'someone', criteria } : null;
    }
    if ((m = /^(?:a|an)\s+(.+)$/i.exec(value))) {
        // the longest defined term the phrase starts with; what follows are more criteria
        const words = m[1];
        const term = [...terms].filter(t => words.toLowerCase() === t || words.toLowerCase().startsWith(t + ' ') || words.toLowerCase().startsWith(t + ','))
            .sort((a, b) => b.length - a.length)[0];
        if (!term) return null;
        const rest = words.slice(term.length).replace(/^,?\s*/, '');
        const extra = rest ? parseCriteria(rest, terms) : [];
        return extra ? { kind: 'term', term, extra } : null;
    }
    return null;
}

// a value a criterion compares with: a quoted text (with ${...}), ${...}, or a defined term up to the next criterion
const STOPS = String.raw`(?=\s*,|\s+(?:who|with|covering|certified|licensed|admitted|preferring|nearest|in|not|senior|available|if)\b|\s*$)`;
const VALUE = String.raw`("[^"]*"|\$\{[^}]+\}|the [a-z][\w -]*?${STOPS}|[a-z][\w -]*?${STOPS})`;

const CRITERIA: [RegExp, (m: RegExpExecArray, terms: Set<string>) => Criterion | null][] = [
    [new RegExp(`^in ${Q}`, 'i'), m => ({ c: 'in', v: m[1] })],
    [new RegExp(`^licensed in ${VALUE}`, 'i'), m => ({ c: 'licensed', v: m[1] })],
    [new RegExp(`^admitted to ${VALUE}`, 'i'), m => ({ c: 'admitted', v: m[1] })],
    [new RegExp(`^certified for ${VALUE}`, 'i'), m => ({ c: 'certified', v: m[1] })],
    [new RegExp(`^who knows ${VALUE}`, 'i'), m => ({ c: 'knows', v: m[1] })],
    [new RegExp(`^who speaks ${VALUE}`, 'i'), m => ({ c: 'speaks', v: m[1] })],
    [new RegExp(`^covering ${VALUE}`, 'i'), m => ({ c: 'covering', v: m[1] })],
    [new RegExp(`^with no conflict with ${VALUE}`, 'i'), m => ({ c: 'noConflict', v: m[1] })],
    [new RegExp(`^with a valid ([a-z][a-z -]*?) on ${VALUE}`, 'i'), m => ({ c: 'valid', attr: m[1].trim(), at: m[2] })],
    [new RegExp(`^(?:who )?can come before ${VALUE}`, 'i'), m => ({ c: 'before', at: m[1] })],
    [new RegExp(`^available on ${VALUE}`, 'i'), m => ({ c: 'available', at: m[1] })],
    [/^who can start today/i, () => ({ c: 'today' })],
    [/^senior\b/i, () => ({ c: 'senior' })],
    [/^with the fewest open tasks/i, () => ({ c: 'fewest' })],
    [new RegExp(`^nearest to ${VALUE}`, 'i'), m => ({ c: 'nearest', v: m[1] })],
    [/^preferring whoever handled it last/i, () => ({ c: 'preferLast' })],
];

/** Criteria, one after another: `in "Adjusters" licensed in "${state}", preferring who knows "auto", with the fewest open tasks`. */
export function parseCriteria(text: string, terms: Set<string>): Criterion[] | null {
    const found: Criterion[] = [];
    let rest = clean(text);
    while (rest) {
        rest = rest.replace(/^(?:,\s*|and\s+)/i, '').trim();
        if (!rest) break;
        let m: RegExpExecArray | null;
        if ((m = /^preferring whoever handled it last\b/i.exec(rest))) {
            found.push({ c: 'preferLast' });
            rest = rest.slice(m[0].length);
            continue;
        }
        if ((m = /^preferring\s+(.+)$/i.exec(rest))) {
            const inner = parseCriteria(m[1], terms);
            if (!inner?.length) return null;
            found.push({ c: 'prefer', inner: inner[0] });
            found.push(...inner.slice(1));
            break;
        }
        if ((m = /^if\s+(.+?)(?=,\s*(?:who|with|covering|certified|licensed|preferring|nearest)\b|$)/i.exec(rest)) && found.length) {
            const condition = parseCondition(m[1], terms, compiling.keys, compiling.values);
            if (!condition) return null;
            found[found.length - 1].if = condition;
            rest = rest.slice(m[0].length);
            continue;
        }
        if ((m = /^not\s+(.+?)(?=,|$)/i.exec(rest))) {
            const who = parsePeople(m[1], terms);
            if (!who) return null;
            found.push({ c: 'not', who });
            rest = rest.slice(m[0].length);
            continue;
        }
        const match = CRITERIA.map(([re, make]) => [re.exec(rest), make] as const).find(([mm]) => mm);
        if (!match) return null;
        const made = match[1](match[0] as RegExpExecArray, terms);
        if (!made) return null;
        found.push(made);
        rest = rest.slice((match[0] as RegExpExecArray)[0].length);
    }
    return found;
}

/** The defined conditions and values of the policy being compiled: what a criterion's `, if ...` may name. */
const compiling: { keys: Set<string>; values: Set<string> } = { keys: new Set(), values: new Set() };

const OPS: [RegExp, CondSpec['is'] extends any ? any : never][] = [
    [/^is not\s+/i, 'is not'], [/^is more than\s+/i, 'more'], [/^is less than\s+/i, 'less'],
    [/^is at least\s+/i, 'atLeast'], [/^is at most\s+/i, 'atMost'], [/^contains\s+/i, 'contains'], [/^is\s+/i, 'is'],
];
const WHO = String.raw`(the requester|the assignee|requester|assignee|"[^"]*")`;

/**
 * A condition. `conditionKeys`: the condition definitions' keys (`customer is premium`); `terms`: every term.
 */
export function parseCondition(text: string, terms: Set<string>, conditionKeys: Set<string>, valueTerms: Set<string> = new Set()): CondSpec | null {
    const value = clean(text);
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^${Q}\\s+(.+)$`).exec(value))) {
        const field = m[1];
        // "language" is given: the case has a value for it
        const given = /^is (not )?given$/i.exec(m[2]);
        if (given) return { is: 'field', field, op: given[1] ? 'notGiven' : 'given', values: [] };
        const op = OPS.find(([re]) => re.test(m![2]));
        if (!op) return null;
        const rest = m[2].replace(op[0], '');
        const values = splitOutsideQuotes(rest, /\s+or\s+/);
        return { is: 'field', field, op: op[1], values };
    }
    // the person asking (a request): they are in "HR", they are not the requester, they are a qualified technician
    if ((m = new RegExp(`^they are (not )?in ${Q}$`, 'i').exec(value))) return { is: 'inGroup', who: { kind: 'role', role: 'asker' }, group: m[2], not: !!m[1] };
    if ((m = /^they are (not )?(.+)$/i.exec(value))) {
        const who = parsePeopleList(m[2].replace(/\s+or\s+/gi, ', '), terms);
        return who ? { is: 'askerIs', who, not: !!m[1] } : null;
    }
    if ((m = new RegExp(`^${WHO} is (not )?in ${Q}$`, 'i').exec(value))) return { is: 'inGroup', who: parsePeople(m[1], terms)!, group: m[3], not: !!m[2] };
    if ((m = new RegExp(`^${WHO} is a manager$`, 'i').exec(value))) return { is: 'isManager', who: parsePeople(m[1], terms)! };
    if ((m = new RegExp(`^${WHO} is away$`, 'i').exec(value))) return { is: 'away', who: parsePeople(m[1], terms)! };
    if (/^the task has no assignee$/i.test(value)) return { is: 'noAssignee' };
    if ((m = /^it has been escalated (\d+) times?$/i.exec(value))) return { is: 'count', of: 'escalations', n: Number(m[1]) };
    if ((m = /^it has failed (\d+) times?$/i.exec(value))) return { is: 'count', of: 'failures', n: Number(m[1]) };
    if (/^no one qualifies$/i.test(value)) return { is: 'noOne' };
    if ((m = /^no (.+)$/i.exec(value))) {
        const people = parsePeople('a ' + m[1], terms);
        if (people) return { is: 'noOne', people };
    }
    // a condition definition: the customer is premium; the equipment is gas or high-voltage
    const key = value.toLowerCase().replace(/^(the|a|an)\s+/, '');
    if (conditionKeys.has(key)) return { is: 'defined', key };
    // a value definition compared: the risk level is "high"
    if ((m = /^the (.+?) is (.+)$/i.exec(value)) && valueTerms.has(m[1].toLowerCase())) return { is: 'valueIs', term: m[1].toLowerCase(), value: m[2] };
    return null;
}

/** A condition definition's own condition: parts joined by `and` (all) or a field test with `or` values. */
function parseDefinedCondition(text: string, terms: Set<string>, keys: Set<string>, valueTerms: Set<string>): CondSpec | null {
    const parts = splitOutsideQuotes(text, /\s+and\s+/).map(p => parseCondition(p, terms, keys, valueTerms));
    if (parts.some(p => !p)) return null;
    return parts.length === 1 ? parts[0] : { is: 'all', parts };
}

const TASK_EVENTS = 'created|assigned|claimed|released|reassigned|escalated|sent back|cancelled|completed';
const REQUESTS: Record<string, RequestAction> = {
    'see the data of': 'data', 'see the events of': 'events', 'see': 'see', 'claim': 'claim', 'complete': 'complete', 'assign': 'assign', 'restart': 'restart',
};
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** A time of the calendar: `the last working day of the month at 17:00`, `every Monday at 9:00`, `every working day at 8:00`. */
export function parseSchedule(text: string): ScheduleSpec | null {
    const value = clean(text);
    let m: RegExpExecArray | null;
    const at = (t?: string) => t ?? '00:00';
    if ((m = /^(?:it is )?the (last|first) working day of the month(?: at (\d{1,2}:\d{2}))?$/i.exec(value)))
        return { every: m[1].toLowerCase() === 'last' ? 'month-end' : 'month-start', at: at(m[2]), text: value };
    if ((m = /^(?:it is )?every (working )?day(?: at (\d{1,2}:\d{2}))?$/i.exec(value)))
        return { every: m[1] ? 'working day' : 'day', at: at(m[2]), text: value };
    if ((m = /^(?:it is )?every (sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?: at (\d{1,2}:\d{2}))?$/i.exec(value)))
        return { every: 'weekday', weekday: WEEKDAYS.indexOf(m[1].toLowerCase()), at: at(m[2]), text: value };
    return null;
}

/** An event, and `, until it is reassigned` at its end: more events that cancel the timer of a time. */
function parseEvent(text: string): EventSpec | null {
    let value = clean(text);
    let until: string[] | undefined;
    let u: RegExpExecArray | null;
    if ((u = new RegExp(`^(.+?),?\\s+until (?:it|the task) is (${TASK_EVENTS})$`, 'i').exec(value))) { value = u[1]; until = [`task.${u[2].toLowerCase()}`]; }
    else if ((u = /^(.+?),?\s+until the case (ends|is cancelled)$/i.exec(value))) { value = u[1]; until = [u[2].toLowerCase() === 'ends' ? 'case.ended' : 'case.cancelled']; }
    const event = parseOneEvent(value);
    if (until) {
        if (!event || event.on !== 'time') return null;
        event.until = until;
    }
    return event;
}

function parseOneEvent(value: string): EventSpec | null {
    let m: RegExpExecArray | null;
    if (/^(?:a|the) case starts$/i.test(value)) return { on: 'case', what: 'starts' };
    if ((m = /^the case (completes|ends|is cancelled|fails|has an error|is stuck|is hung)$/i.exec(value))) {
        const what = { completes: 'completes', ends: 'completes', 'is cancelled': 'cancelled', fails: 'fails', 'has an error': 'fails', 'is stuck': 'stuck', 'is hung': 'stuck' }[m[1].toLowerCase()];
        return { on: 'case', what: what as any };
    }
    // a request: someone asks to complete the task, to see the case
    if ((m = /^someone asks to (see the data of|see the events of|see|claim|complete|assign|restart) (?:the task|the case|it)$/i.exec(value)))
        return { on: 'request', action: REQUESTS[m[1].toLowerCase()] };
    // a time after any event: 2 days after the task is assigned; 1 hour after the case starts
    if ((m = new RegExp(`^(${DURATION}) after (?:the task|it) is (${TASK_EVENTS})$`, 'i').exec(value)))
        return { on: 'time', task: null, kind: 'after', duration: durationOf(m[1])!, after: { on: 'task', what: m[2].toLowerCase() } };
    if ((m = new RegExp(`^(${DURATION}) after the case starts$`, 'i').exec(value)))
        return { on: 'time', task: null, kind: 'after', duration: durationOf(m[1])!, after: { on: 'case', what: 'starts' } };
    // before due: 1 day before the task is due
    if ((m = new RegExp(`^(${DURATION}) before (?:the task|it) is due$`, 'i').exec(value))) return { on: 'time', task: null, kind: 'dueIn', duration: durationOf(m[1])! };
    // a time of the calendar
    const schedule = parseSchedule(value);
    if (schedule) return { on: 'time', task: null, kind: 'schedule', schedule };
    if ((m = new RegExp(`^${Q} changes$`).exec(value))) return { on: 'field', field: m[1] };
    if ((m = new RegExp(`^${TASK} is (created|assigned|claimed|released|reassigned|escalated|sent back|cancelled|completed)(?: with ${Q} = (.+))?$`, 'i').exec(value)))
        return { on: 'task', task: taskOf(m), what: m[2].toLowerCase(), withField: m[3], withValue: m[4] };
    if ((m = new RegExp(`^${TASK} fails$`, 'i').exec(value))) return { on: 'task', task: taskOf(m), what: 'fails' };
    if ((m = new RegExp(`^${TASK} is still not (done|claimed) (${DURATION}) after it was (created|escalated)$`, 'i').exec(value)))
        return { on: 'time', task: taskOf(m), kind: m[2].toLowerCase() === 'done' ? 'notDone' : 'notClaimed', duration: durationOf(m[3])!, from: m[4].toLowerCase() as any };
    if ((m = new RegExp(`^${TASK} is due in (${DURATION})$`, 'i').exec(value))) return { on: 'time', task: taskOf(m), kind: 'dueIn', duration: durationOf(m[2])! };
    if ((m = new RegExp(`^${TASK} is due$`, 'i').exec(value))) return { on: 'time', task: taskOf(m), kind: 'due' };
    if ((m = new RegExp(`^${TASK} is (${DURATION}) overdue$`, 'i').exec(value))) return { on: 'time', task: taskOf(m), kind: 'overdue', duration: durationOf(m[2])! };
    if ((m = new RegExp(`^the case is still open (${DURATION}) after it started$`, 'i').exec(value))) return { on: 'time', task: null, kind: 'caseOpen', duration: durationOf(m[1])! };
    if ((m = new RegExp(`^it is (${DURATION}) (before|after) the date in ${Q}$`, 'i').exec(value)))
        return { on: 'time', task: null, kind: 'date', duration: durationOf(m[1])!, before: m[2].toLowerCase() === 'before', field: m[3] };
    if ((m = /^it is ((?:every|the) .+)$/i.exec(value))) return { on: 'schedule', text: m[1] };
    if (/^the assignee asks to escalate$/i.test(value)) return { on: 'person', what: 'escalateAsked' };
    if ((m = /^(.+) is away$/i.exec(value))) return { on: 'person', what: 'away', who: m[1] };
    if ((m = /^(.+) leaves the organisation$/i.exec(value))) return { on: 'person', what: 'left', who: m[1] };
    if ((m = new RegExp(`^a message ${Q} arrives$`, 'i').exec(value))) return { on: 'message', name: m[1] };
    if ((m = new RegExp(`^(?:the service ${Q}|a service) fails(?: (\\d+) more times?)?$`, 'i').exec(value))) return { on: 'service', name: m[1] ?? null, what: 'fails' };
    if ((m = new RegExp(`^the service ${Q} answers ${Q}$`, 'i').exec(value))) return { on: 'service', name: m[1], what: 'answers', code: m[2] };
    if ((m = /^a message to (.+) cannot be delivered$/i.exec(value))) return { on: 'undeliverable', who: m[1] };
    return null;
}

/** The output columns of a table, and the action words they stand for. */
export const WHO_COLUMNS = ['assign to', 'offer to', 'give to', 'escalate to', 'assignee', 'candidategroups', 'candidateusers'];
export const ACTION_COLUMNS = [...WHO_COLUMNS, 'due in', 'due by', 'priority', 'follow up in', 'tell', 'message', 'channel', 'set'];

function parseAction(text: string, line: number, terms: Set<string>, table?: string[][]): ActionSpec | null {
    const value = clean(text);
    let m: RegExpExecArray | null;
    const base = { text: value, line };
    if (table && (m = /^(.*?),?\s*(by the first row that matches|for every row that matches):?$/i.exec(value))) {
        const [header, ...rows] = table;
        return { ...base, verb: 'table', lead: m[1].trim(), first: /first/i.test(m[2]), header: header.map(h => h.toLowerCase()), rows };
    }
    if ((m = new RegExp(`^(.+?) as the decision ${Q} says$`, 'i').exec(value))) return { ...base, verb: 'decision', lead: m[1], decision: m[2] };
    if ((m = /^(assign|offer|give|escalate) it to (.+)$/i.exec(value))) {
        const who = parsePeopleList(m[2], terms);
        return who ? { ...base, verb: m[1].toLowerCase() as any, who } : null;
    }
    if (/^take it back$/i.test(value)) return { ...base, verb: 'takeBack' };
    if ((m = new RegExp(`^it is due in (${DURATION})$`, 'i').exec(value))) return { ...base, verb: 'due', in: durationOf(m[1])! };
    if ((m = /^it is due by (.+)$/i.exec(value))) return { ...base, verb: 'due', by: m[1] };
    if ((m = /^it is (urgent|high|normal|low)(?: priority)?$/i.exec(value))) return { ...base, verb: 'priority', value: m[1].toLowerCase() };
    if ((m = new RegExp(`^follow up in (${DURATION})$`, 'i').exec(value))) return { ...base, verb: 'followUp', in: durationOf(m[1])! };
    if ((m = new RegExp(`^tell (.+?) ${Q} every (${DURATION}) until it is done$`, 'i').exec(value))) {
        const who = parsePeopleList(m[1], terms);
        return who ? { ...base, verb: 'tell', who, message: m[2], every: durationOf(m[3])! } : null;
    }
    if ((m = new RegExp(`^tell (.+?) ${Q}(?: by ${Q})?$`, 'i').exec(value))) {
        const who = parsePeopleList(m[1], terms);
        return who ? { ...base, verb: 'tell', who, message: m[2], channel: m[3] } : null;
    }
    if ((m = /^remind (.+)$/i.exec(value))) {
        const who = parsePeopleList(m[1], terms);
        return who ? { ...base, verb: 'remind', who } : null;
    }
    if (/^allow$/i.test(value)) return { ...base, verb: 'allow' };
    if (/^deny$/i.test(value)) return { ...base, verb: 'deny' };
    // the task's own fields: set dueDate to 2 working days (or a time), set priority to "high"
    if ((m = new RegExp(`^set "?due ?date"? to (${DURATION})$`, 'i').exec(value))) return { ...base, verb: 'due', in: durationOf(m[1])! };
    if ((m = /^set "?due ?date"? to (.+)$/i.exec(value))) return { ...base, verb: 'due', by: m[1] };
    if ((m = /^set "?priority"? to "?(urgent|high|normal|low)"?$/i.exec(value))) return { ...base, verb: 'priority', value: m[1].toLowerCase() };
    if ((m = new RegExp(`^set ${Q} to (.+)$`, 'i').exec(value))) return { ...base, verb: 'set', field: m[1], value: m[2] };
    if ((m = new RegExp(`^record ${Q}$`, 'i').exec(value))) return { ...base, verb: 'record', message: m[1] };
    if (/^mark it late$/i.test(value)) return { ...base, verb: 'markLate' };
    // understood, carried out by what is not built yet: kept, said in the Rationale, checked by the tests
    const others: [RegExp, string, string[]][] = [
        [new RegExp(`^send it back to (.+?) ${Q}$`, 'i'), 'send back', ['to', 'reason']],
        [new RegExp(`^try again in (${DURATION})$`, 'i'), 'try again', ['in']],
        [/^cancel the (task|case)$/i, 'cancel', ['what']],
        [/^undo what was done$/i, 'undo', []],
        [/^hold it until (.+)$/i, 'hold', ['until']],
        [/^stop the clock$/i, 'stop the clock', []],
        [new RegExp(`^move the due dates with ${Q}$`, 'i'), 'move the due dates', ['field']],
        [new RegExp(`^start ${Q}(?: with (.+))?$`, 'i'), 'start', ['process', 'with']],
        [new RegExp(`^send the message ${Q}$`, 'i'), 'send the message', ['name']],
        [new RegExp(`^call ${Q}$`, 'i'), 'call', ['service']],
        [/^also needs (.+?) after (.+)$/i, 'also needs', ['who', 'after']],
    ];
    for (const [re, name, keys] of others)
        if ((m = re.exec(value))) return { ...base, verb: 'other', name, args: Object.fromEntries(keys.map((k, i) => [k, m![i + 1]])) };
    return null;
}

// ---- definitions

function parseDefinition(raw: RawDefinition, terms: Set<string>, keys: Set<string>, valueTerms: Set<string>): RuleDefinition | { error: string } {
    const text = clean(raw.text);
    let m: RegExpExecArray | null;
    if ((m = /^an? (.+?) is someone (.+)$/i.exec(text))) {
        const criteria = parseCriteria(m[2], terms);
        return criteria ? { term: m[1].toLowerCase(), line: raw.line, kind: 'people', criteria } : { error: `who "${m[1]}" is: not understood ("${m[2]}")` };
    }
    if ((m = /^(?:an?|the) (.+?) is (.+?) when (.+)$/i.exec(text))) {
        const condition = parseDefinedCondition(m[3], terms, keys, valueTerms);
        return condition ? { term: `${m[1].toLowerCase()} is ${m[2].toLowerCase()}`, line: raw.line, kind: 'condition', condition }
            : { error: `when "${m[1]} is ${m[2]}": not understood ("${m[3]}")` };
    }
    if ((m = /^the (.+?) is,? (?:by )?the first row that matches:?$/i.exec(text)) && raw.table?.length) {
        const [header, ...rows] = raw.table;
        return { term: m[1].toLowerCase(), line: raw.line, kind: 'table', header: header.map(h => h.toLowerCase()), rows };
    }
    if ((m = /^the (.+?) is (.+)$/i.exec(text))) return { term: m[1].toLowerCase(), line: raw.line, kind: 'value', expr: m[2] };
    return { error: `a definition is "A <term> is someone ...", "A <thing> is <word> when ...", or "The <term> is ...": "${text}"` };
}

/** The terms a raw definition names, before any is compiled, so that definitions may use each other in any order. */
function termOf(text: string): { term: string; kind: 'people' | 'condition' | 'value' } | null {
    let m: RegExpExecArray | null;
    if ((m = /^an? (.+?) is someone /i.exec(text))) return { term: m[1].toLowerCase(), kind: 'people' };
    if ((m = /^(?:an?|the) (.+?) is (.+?) when /i.exec(text))) return { term: `${m[1].toLowerCase()} is ${m[2].toLowerCase()}`, kind: 'condition' };
    if ((m = /^the (.+?) is\b/i.exec(text))) return { term: m[1].toLowerCase(), kind: 'value' };
    return null;
}

/**
 * A rules file compiled: its rules and definitions, and its problems. `common`: common.rules, compiled, whose
 * definitions this file may use (its own of the same term win, with a warning).
 */
export function compileRules(text: string, file = 'rules', common?: RuleSet | null, folder?: string | null): RuleSet {
    // the policy language (docs/design/policy-language.md): every element marked
    if (isNotation(text)) return compileNotation(text, file, common, folder);
    const raw = read(text);
    const problems: Problem[] = raw.problems.map(p => ({ ...p, file }));
    const say = (line: number, message: string, severity: Problem['severity'] = 'error') => problems.push({ severity, line, message, file });
    const isCommon = /(^|[\\/])common\.rules$/i.test(file);

    // every term first (they may refer to each other), then each compiled
    const named = raw.definitions.map(d => ({ d, t: termOf(clean(d.text)) }));
    const peopleTerms = new Set<string>([...(common ? [...common.definitions.values()].filter(d => d.kind === 'people').map(d => d.term) : []),
        ...named.filter(n => n.t?.kind === 'people').map(n => n.t!.term)]);
    const conditionKeys = new Set<string>([...(common ? [...common.definitions.values()].filter(d => d.kind === 'condition').map(d => d.term) : []),
        ...named.filter(n => n.t?.kind === 'condition').map(n => n.t!.term)]);
    const valueTerms = new Set<string>([...(common ? [...common.definitions.values()].filter(d => d.kind === 'value' || d.kind === 'table').map(d => d.term) : []),
        ...named.filter(n => n.t?.kind === 'value').map(n => n.t!.term)]);

    const definitions = new Map<string, RuleDefinition>(common ? [...common.definitions] : []);
    const own = new Set<string>();
    compiling.keys = conditionKeys;
    compiling.values = valueTerms;
    for (const { d } of named) {
        const made = parseDefinition(d, peopleTerms, conditionKeys, valueTerms);
        if ('error' in made) { say(d.line, made.error); continue; }
        if (own.has(made.term)) say(d.line, `"${made.term}" is defined twice`);
        else if (definitions.has(made.term)) say(d.line, `"${made.term}" is defined in common.rules too: this one is used here`, 'warning');
        own.add(made.term);
        definitions.set(made.term, made);
    }
    for (const cycle of definitionCycles(definitions)) say(definitions.get(cycle[0])!.line, `a definition that refers to itself: ${cycle.join(' → ')}`);

    const rules: WorkRule[] = [];
    for (const r of raw.rules) {
        const [first, ...rest] = r.steps;
        if (!first || first.keyword !== 'When') { say(r.line, `rule "${r.name}": it starts with When`); continue; }
        const when = parseEvent(first.text);
        if (!when) { say(first.line, `rule "${r.name}": "When ${clean(first.text)}" is not an event the rules know`); continue; }
        if (when.on === 'schedule') say(first.line, `rule "${r.name}": a schedule ("${when.text}") is understood but not carried out yet`, 'warning');
        const conditions: CondSpec[] = [], conditionTexts: string[] = [], actions: ActionSpec[] = [];
        let then = false, ok = true;
        for (const step of rest) {
            if (step.keyword === 'When') { say(step.line, `rule "${r.name}": one When per rule`); ok = false; continue; }
            if (step.keyword === 'Then') then = true;
            if (!then && (step.keyword === 'And' || step.keyword === 'If')) {
                if (/working hours/i.test(step.text)) { say(step.line, 'working hours need the business calendar, which is future'); ok = false; continue; }
                const condition = parseCondition(step.text, peopleTerms, conditionKeys, valueTerms);
                if (!condition) { say(step.line, `rule "${r.name}": "${clean(step.text)}" is not a condition the rules know`); ok = false; continue; }
                conditions.push(condition);
                conditionTexts.push(clean(step.text));
                continue;
            }
            if (!then) { say(step.line, `rule "${r.name}": "${step.keyword}" before Then`); ok = false; continue; }
            let text = step.text, only: ActionSpec['only'];
            let m: RegExpExecArray | null;
            if (step.keyword === 'But' && (m = /^after (\d+) (failures?|escalations?)\s+(.+)$/i.exec(clean(text)))) {
                only = { n: Number(m[1]), of: /fail/i.test(m[2]) ? 'failures' : 'escalations' };
                text = m[3];
            }
            const action = parseAction(text, step.line, peopleTerms, step.table);
            if (!action) { say(step.line, `rule "${r.name}": "${clean(text)}" is not an action the rules know`); ok = false; continue; }
            if (action.verb === 'table') {
                const unknown = action.header.filter(h => !ACTION_COLUMNS.includes(h) && !/^[\w.]+$/.test(h));
                if (unknown.length) say(step.line, `rule "${r.name}": the table's columns ${unknown.join(', ')} are neither the case's fields nor actions`);
                if (!action.header.some(h => ACTION_COLUMNS.includes(h))) say(step.line, `rule "${r.name}": the table has no action column (${ACTION_COLUMNS.join(', ')})`);
                for (const [i, row] of action.rows.entries())
                    if (row.length !== action.header.length) say(step.line + 1 + i, `rule "${r.name}": row ${i + 1} has ${row.length} cells, its header ${action.header.length}`);
            }
            if (only) action.only = only;
            actions.push(action);
        }
        if (!actions.length) { say(r.line, `rule "${r.name}": it does nothing (no Then)`); ok = false; }
        // allow and deny answer a request; a request is answered only by them (and may tell someone)
        const answers = actions.filter(a => a.verb === 'allow' || a.verb === 'deny');
        if (when.on === 'request') {
            if (!answers.length) { say(r.line, `rule "${r.name}": a request ("someone asks to ...") is answered with allow or deny`); ok = false; }
            const other = actions.find(a => !['allow', 'deny', 'tell', 'remind', 'record'].includes(a.verb));
            if (other) { say(other.line, `rule "${r.name}": "${other.text}" does not answer a request (allow, deny, tell, remind, record)`); ok = false; }
        }
        else if (answers.length) { say(answers[0].line, `rule "${r.name}": allow and deny answer a request (When someone asks to ...)`); ok = false; }
        if (ok) rules.push({ name: r.name, line: r.line, file, common: isCommon, when, conditions, conditionTexts, actions });
    }
    const names = new Map<string, number>();
    for (const rule of rules) {
        if (names.has(rule.name)) say(rule.line, `two rules are named "${rule.name}"`);
        names.set(rule.name, rule.line);
    }
    // a definition no rule uses (its own, not common's)
    const used = JSON.stringify(rules) + JSON.stringify([...definitions.values()]);
    for (const term of own)
        if (!new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(used.replace(new RegExp(`"term":"${term}"`, 'g'), '')))
            say(definitions.get(term)!.line, `"${term}" is defined and not used`, 'warning');
    // the first plain sentences: still read, to be written in the notation
    if (raw.rules.length) problems.push({ severity: 'warning', line: 1, file,
        message: "written in the first plain sentences: write it in the policy language (Scope:, <constructs>, ${data.…}, 'concepts', docs/design/policy-language.md)" });
    return { name: raw.name || file, file, rules, definitions, problems };
}

/** The definitions that refer to themselves, directly or through others. */
function definitionCycles(definitions: Map<string, RuleDefinition>): string[][] {
    const refs = (d: RuleDefinition): string[] => {
        const text = JSON.stringify(d.criteria ?? d.condition ?? d.expr ?? d.rows ?? '');
        return [...definitions.keys()].filter(t => t !== d.term && new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text))
            .concat(new RegExp(`\\b${d.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text.replace(`"term":"${d.term}"`, '')) && d.kind !== 'condition' ? [d.term] : []);
    };
    const cycles: string[][] = [];
    for (const start of definitions.keys()) {
        const walk = (term: string, path: string[]) => {
            const d = definitions.get(term);
            if (!d) return;
            for (const next of refs(d)) {
                if (next === start) { cycles.push([...path, next]); return; }
                if (!path.includes(next) && path.length < 20) walk(next, [...path, next]);
            }
        };
        walk(start, [start]);
    }
    const seen = new Set<string>();
    return cycles.filter(c => { const key = [...c].sort().join('|'); if (seen.has(key)) return false; seen.add(key); return true; });
}
