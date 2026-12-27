/**
 * What a rule's sentences come to for one case (docs/design/work-rules.md §3, §6): values and calculations, conditions,
 * and people, found from the directory by criteria. The case, its tasks and the directory are given (the engine's, or a
 * test's made-up ones): nothing here changes anything.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DMNEngine } from 'bpmn-server';
import { evaluateCel } from './cel.js';
import { addDuration, nextWorkingDay, parseDuration, parseMoment } from './time.js';
import { peopleOfCell } from './notation.js';
import { parseCondition, parsePeopleList, type CondSpec, type Criterion, type RuleDefinition, type PeopleSpec, type RuleSet } from './language.js';

/** A person, as the directory knows them. Lists may be given as text with commas. */
export interface Person {
    name: string;
    groups?: string[] | string;
    manager?: string;
    deputy?: string;
    /** away: true, a period `{ from, to }`, or a list of them */
    away?: boolean | { from: Date | string; to: Date | string } | { from: Date | string; to: Date | string }[];
    licensedIn?: string[] | string;
    admittedTo?: string[] | string;
    certifiedFor?: string[] | string;
    knows?: string[] | string;
    speaks?: string[] | string;
    covers?: string[] | string;
    conflicts?: string[] | string;
    senior?: boolean | string;
    /** "lat,lng" */
    location?: string;
    [attribute: string]: any;
}

/** Where the rules learn about resources: the application's (appServices.resources), or a test's table. */
/**
 * A lookup that failed: the directory, a manager, a term's service did not answer. Not "no one": a rule that needs it
 * does not act (its fallback neither), and the Rationale says what failed; a request it would answer is denied.
 */
export class LookupFailed extends Error {
    constructor(what: string, cause?: any) { super(`${what} failed${cause ? `: ${cause?.message ?? cause}` : ''}`); this.name = 'LookupFailed'; }
}
const asked = async <T>(what: string, ask: () => T | Promise<T>): Promise<T> => {
    try { return await ask(); }
    catch (error) { throw error instanceof LookupFailed ? error : new LookupFailed(what, error); }
};

/** A term of a qualifier, as the application's findResources receives it: the term, how it compares, the value wanted. */
export interface TermCondition { term: string; field?: string; service?: string; op: string; value: any }
/**
 * What OWF asks the application's findResources (docs/design/policy-architecture.md): the terms a resource must hold,
 * their values filled in from the case; the preferences, for it to know; the case and the task.
 */
export interface FindResourcesRequest { terms: TermCondition[]; preferences: string[]; case: { id: string; process: string; data: Record<string, any> }; task: { id: string; name: string } | null; at: string }
/**
 * What it answers: the resources that may qualify (each with its fields, or a name), and the terms it applied in its own
 * query. OWF checks the others on each, then ranks and chooses. It must not leave out a resource that qualifies.
 */
export interface FindResourcesAnswer { resources: (Person | string)[]; applied?: string[] }

export interface Directory {
    /** The application's resources: the people (or other resources) a policy may qualify. */
    resources(): Promise<Person[]> | Person[];
    /** how many open tasks a person has (the fewest open tasks); counted by OWF when not given */
    openTasks?(name: string): Promise<number> | number;
    /** a person's manager and deputy when the resources do not say (the application's managerOf, as policies use it) */
    managerOf?(name: string): Promise<string | null> | string | null;
    deputyOf?(name: string): Promise<string | null> | string | null;
    /** the application's predicate (vocabulary.ts: a predicate's service): whether the person holds it for the value */
    predicate?(service: string, person: string, value: any): Promise<boolean> | boolean;
    /** the application finds who may qualify itself (its database, its rules); without it, resources() and each term */
    findResources?(request: FindResourcesRequest): Promise<FindResourcesAnswer> | FindResourcesAnswer;
}

export interface TaskState {
    id: string;
    /** the task's name in the model, and its element id: a rule may name either */
    name: string;
    elementId: string;
    status: 'wait' | 'end' | 'cancelled';
    assignee?: string | null;
    candidateUsers?: string[];
    candidateGroups?: string[];
    dueDate?: Date | null;
    followUpDate?: Date | null;
    priority?: string | null;
    createdAt: Date;
    escalations: number;
    escalatedAt?: Date | null;
    /** who had it before the last change of assignee */
    lastAssignee?: string | null;
    completedBy?: string | null;
    late?: boolean;
}

export interface CaseState {
    id: string;
    process: string;
    data: Record<string, any>;
    startedAt: Date;
    requester?: string | null;
    /** who did what (instance.actors): initiator, assignee, candidate, an owf:actor's name */
    actors?: Record<string, any>;
    status: 'running' | 'end' | 'cancelled';
    tasks: TaskState[];
}

/** What one evaluation sees. */
export interface Scope {
    sets: RuleSet[];
    case: CaseState;
    task?: TaskState | null;
    now: Date;
    directory: Directory;
    /** how many times the event's service has failed (a service's failure) */
    failures?: number;
    /** decision tables by name: the models folder, for `as the decision "X" says` */
    decisionsFolder?: string | null;
    /** what was used: rules, rows, definitions (the tests' coverage) */
    trace?: Set<string>;
    /** what the definitions came to (the Rationale) */
    worked?: Map<string, any>;
    /** a rule's people, for `no one qualifies` */
    firstPeople?: PeopleSpec[] | null;
    /** why, for the Rationale: who qualified, who did not and why, how one was chosen */
    reasons?: string[];
    /** a request's: the person asking (`they`), with their groups */
    asker?: { name: string; groups: string[] } | null;
}

export interface Who { users: string[]; groups: string[] }
const none = (): Who => ({ users: [], groups: [] });
export const isEmpty = (who: Who) => !who.users.length && !who.groups.length;

export const listOf = (value: any): string[] => (Array.isArray(value) ? value : value == null || value === '' ? [] : String(value).split(','))
    .map(v => String(v ?? '').trim()).filter(Boolean);
const same = (a: any, b: any) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const camel = (words: string) => words.trim().toLowerCase().replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase());

function definitionOf(scope: Scope, term: string): RuleDefinition | undefined {
    for (const set of scope.sets) {
        const found = set.definitions.get(term.toLowerCase());
        if (found) return found;
    }
    return undefined;
}

const fieldOf = (data: Record<string, any>, field: string) =>
    field.split('.').reduce((value, key) => value == null ? undefined : value[key], data as any);

/** `${name}` parts filled from the case: its data, and requester, assignee, caseName, taskName, process. */
export function fill(text: string, scope: Scope): string {
    return String(text ?? '').replace(/\$\{([^}]+)\}/g, (_, name: string) => {
        const key = name.trim().replace(/^(data|case)\./, '');
        const scoped = scopedValue(name.trim(), scope);
        if (scoped !== undefined) return scoped instanceof Date ? scoped.toISOString() : scoped == null ? '' : Array.isArray(scoped) ? scoped.join(', ') : String(scoped);
        const names: Record<string, any> = {
            requester: scope.case.requester, assignee: scope.task?.assignee, caseName: scope.case.process, process: scope.case.process, caseId: scope.case.id,
            taskName: scope.task?.name, escalation: scope.task?.escalations,
        };
        const value = fieldOf(scope.case.data ?? {}, key) ?? names[key];
        return value instanceof Date ? value.toISOString() : value == null ? '' : String(value);
    });
}

/**
 * A value of the notation's scopes (docs/design/policy-language.md §4): `actors.<name>` (the case's), `task.<field>`
 * (the task's), `user` (the person asking), `case.id`; undefined for a data field (`data.x` is the data's `x`).
 */
export function scopedValue(name: string, scope: Scope): any {
    if (name === 'user') return scope.asker?.name ?? null;
    if (name === 'case.id') return scope.case.id;
    let m: RegExpExecArray | null;
    if ((m = /^actors\.(\w+)$/.exec(name))) {
        if (m[1] === 'assignee') return scope.task?.assignee ?? scope.case.actors?.assignee ?? null;
        if (m[1] === 'candidate' || m[1] === 'candidates') return [...(scope.task?.candidateUsers ?? []), ...(scope.task?.candidateGroups ?? [])];
        if (m[1] === 'initiator') return scope.case.actors?.initiator ?? scope.case.requester ?? null;
        return scope.case.actors?.[m[1]] ?? null;
    }
    if ((m = /^task\.(\w+)$/.exec(name))) {
        const task: any = scope.task ?? {};
        if (m[1] === 'candidates') return [...(task.candidateUsers ?? []), ...(task.candidateGroups ?? [])];
        return task[m[1]] ?? null;
    }
    return undefined;
}

/** A path read directly (a context variable); anything else in ${…} is a CEL expression (cel.ts). */
const SIMPLE_PATH = /^(?:(?:data|case|actors|task)\.[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*|user)$/;

/**
 * A `${…}` expression of a policy, in CEL (cel.ts), with the case's values as plain copies: data, actors, task, user,
 * caseId; its result is the value. It changes nothing. One that fails (a field the case does not have, a type CEL
 * does not take) is a failed lookup: the rule is not decided, and the Rationale says why; never taken as false.
 */
export async function evaluateExpression(code: string, scope: Scope): Promise<any> {
    const task: any = scope.task ?? {};
    const values = {
        data: scope.case.data ?? {},
        actors: { ...(scope.case.actors ?? {}), assignee: task.assignee ?? scope.case.actors?.assignee ?? null,
            candidate: [...(task.candidateUsers ?? []), ...(task.candidateGroups ?? [])] },
        task: { name: task.name, assignee: task.assignee ?? null, candidates: [...(task.candidateUsers ?? []), ...(task.candidateGroups ?? [])],
            priority: task.priority ?? null, dueDate: task.dueDate ?? null, escalations: task.escalations ?? 0 },
        user: scope.asker?.name ?? null, caseId: scope.case.id,
    };
    try { return evaluateCel(code, values); }
    catch (error) { throw new LookupFailed(`the expression \${${code}}`, String(error?.message ?? error).split('\n')[0]); }
}

/** A text's `${…}` filled in, its expressions run (fill, for the texts that have one). */
export async function fillAsync(text: string, scope: Scope): Promise<string> {
    let out = String(text ?? '');
    for (const [all, code] of [...out.matchAll(/\$\{([^}]+)\}/g)]) {
        if (SIMPLE_PATH.test(code.trim()) || !/[^\w.$]/.test(code.trim())) continue;
        let value: any;
        try { value = await evaluateExpression(code.trim(), scope); }
        catch (error) { value = `[${error?.message ?? error}]`; }
        out = out.replace(all, value == null ? '' : Array.isArray(value) ? value.join(', ') : String(value));
    }
    return fill(out, scope);
}

export const toDate = (value: any): Date | null => {
    if (value instanceof Date) return value;
    if (value == null || value === '') return null;
    const date = parseMoment(String(value)) ?? new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * A value as rules write it: `"text"` (filled in), a number, `${field}`, a defined term (`the promised time`), a date
 * (`the date in "start"`, `the next working day at 17:00`, `4 hours after the request`), a choice (`A, if C, otherwise
 * B`; `A, or B if none was given`), a calculation (`"distanceKm" × 0.80, at least 25`).
 */
export async function valueOf(text: string, scope: Scope, depth = 0): Promise<any> {
    if (depth > 20) throw new Error(`"${text}" refers to itself`);
    const value = String(text ?? '').trim().replace(/\s+/g, ' ');
    let m: RegExpExecArray | null;
    if ((m = /^(.*?),\s*if\s+(.+?),\s*otherwise\s+(.+)$/i.exec(value))) {
        const condition = conditionFromText(m[2], scope);
        return (condition && await holds(condition, scope)) ? valueOf(m[1], scope, depth + 1) : valueOf(m[3], scope, depth + 1);
    }
    if ((m = /^(.*?),\s*or\s+(.+?)\s+if none was given$/i.exec(value))) {
        const first = await valueOf(m[1], scope, depth + 1);
        return first == null || first === '' ? valueOf(m[2], scope, depth + 1) : first;
    }
    if ((m = /^(.*?),\s*at (least|most)\s+(.+)$/i.exec(value))) {
        const a = Number(await valueOf(m[1], scope, depth + 1)), b = Number(await valueOf(m[3], scope, depth + 1));
        return m[2].toLowerCase() === 'least' ? Math.max(a, b) : Math.min(a, b);
    }
    if (/[×*/]|\s[+-]\s/.test(value) && !/^"[^"]*"$/.test(value)) return calculate(value, scope, depth);
    if ((m = /^"([^"]*)"$/.exec(value))) return fill(m[1], scope);
    if ((m = /^\$\{([^}]+)\}$/.exec(value))) {
        const code = m[1].trim();
        // an expression: CEL's (cel.ts)
        if (!SIMPLE_PATH.test(code) && /[^\w.$]/.test(code)) return evaluateExpression(code, scope);
        return fieldOf(scope.case.data ?? {}, code.replace(/^(data|case)\./, '')) ?? (fill(value, scope) || null);
    }
    if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
    if (/^(true|false)$/i.test(value)) return /^true$/i.test(value);
    if ((m = /^the date in "([^"]+)"$/i.exec(value))) return toDate(fieldOf(scope.case.data ?? {}, m[1]));
    if ((m = /^the next working day(?: at (\d{1,2}:\d{2}))?$/i.exec(value))) return nextWorkingDay(scope.now, m[1]);
    if ((m = /^now$/i.exec(value))) return scope.now;
    if ((m = /^(.+?) (after|before) (.+)$/i.exec(value)) && parseDuration(m[1])) {
        const base = /^(the request|the case started|it started)$/i.test(m[3]) ? scope.case.startedAt
            : /^(it was created|the task was created)$/i.test(m[3]) ? (scope.task?.createdAt ?? scope.now)
            : toDate(await valueOf(m[3], scope, depth + 1));
        return base ? addDuration(base, parseDuration(m[1])!, m[2].toLowerCase() === 'after' ? 1 : -1) : null;
    }
    const moment = parseMoment(value);
    if (moment) return moment;
    const term = value.replace(/^the\s+/i, '').toLowerCase();
    const definition = definitionOf(scope, term);
    if (definition && (definition.kind === 'value' || definition.kind === 'table')) {
        scope.trace?.add(`definition:${definition.term}`);
        const worked = definition.kind === 'value' ? await valueOf(definition.expr!, scope, depth + 1) : await tableValue(definition, scope);
        scope.worked?.set(definition.term, worked);
        return worked;
    }
    // a field of the case, named in words: the site → site
    const field = fieldOf(scope.case.data ?? {}, camel(term)) ?? fieldOf(scope.case.data ?? {}, term);
    if (field !== undefined) return field;
    return value;
}

async function calculate(text: string, scope: Scope, depth: number): Promise<number> {
    const tokens = text.match(/"[^"]*"|\$\{[^}]+\}|\d+(?:\.\d+)?|[×*/+()-]|[a-z][\w ]*?(?=\s*[×*/+()-]|\s*$)/gi) ?? [];
    const parts: string[] = [];
    for (const token of tokens) {
        if (/^[×*/+()-]$/.test(token)) parts.push(token === '×' ? '*' : token);
        else if (/^\d/.test(token)) parts.push(token);
        else {
            const raw = /^"([^"]*)"$/.exec(token)?.[1];
            const value = raw !== undefined ? fieldOf(scope.case.data ?? {}, raw) : await valueOf(token, scope, depth + 1);
            const number = Number(value);
            if (!Number.isFinite(number)) throw new Error(`"${token.trim()}" is not a number (${value})`);
            parts.push(String(number));
        }
    }
    const expression = parts.join(' ');
    if (!/^[\d\s.*/+()-]+$/.test(expression)) throw new Error(`"${text}" is not a calculation`);
    return Number(Function(`"use strict"; return (${expression});`)());
}

/** A definition by table: the first row whose conditions hold; its last column (or the column named as the term). */
async function tableValue(definition: RuleDefinition, scope: Scope): Promise<any> {
    const header = definition.header!;
    const output = header.indexOf(definition.term) >= 0 ? header.indexOf(definition.term) : header.length - 1;
    for (const [i, row] of definition.rows!.entries()) {
        let ok = true;
        for (const [c, column] of header.entries())
            if (c !== output && !(await cellHolds(row[c], await columnValue(column, scope), scope))) { ok = false; break; }
        if (ok) {
            scope.trace?.add(`definition:${definition.term}:row ${i + 1}`);
            return valueOf(row[output], scope);
        }
    }
    return null;
}

/** A table's condition column's value: the case's field, or the task's escalation count. */
export async function columnValue(column: string, scope: Scope): Promise<any> {
    if (/^escalations?$/i.test(column)) return scope.task?.escalations ?? 0;
    const data = scope.case.data ?? {};
    const exact = Object.keys(data).find(k => k.toLowerCase() === column.toLowerCase());
    if (exact) return data[exact];
    return fieldOf(data, camel(column));
}

/** A table cell as a test of a value: `-` any, `> 10`, `<= 5`, `between 5 and 10`, `"Sales"`, `"a", "b"`, `not "x"`. */
export async function cellHolds(cell: string, value: any, scope: Scope): Promise<boolean> {
    const text = String(cell ?? '').trim();
    if (!text || text === '-') return true;
    let m: RegExpExecArray | null;
    if ((m = /^(>=|<=|>|<|=|!=)\s*(.+)$/.exec(text))) return compare(value, m[1], await valueOf(m[2], scope));
    if ((m = /^between\s+(.+?)\s+and\s+(.+)$/i.exec(text)))
        return compare(value, '>=', await valueOf(m[1], scope)) && compare(value, '<=', await valueOf(m[2], scope));
    if ((m = /^not\s+(.+)$/i.exec(text))) return !(await cellHolds(m[1], value, scope));
    const options = text.match(/"[^"]*"|[^,]+/g)?.map(s => s.trim()).filter(Boolean) ?? [];
    for (const option of options)
        if (same(value, await valueOf(option, scope))) return true;
    return false;
}

function compare(a: any, op: string, b: any): boolean {
    const da = toDate(a), db = toDate(b);
    const numeric = Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && a !== '' && b !== '' && a != null && b != null;
    const [x, y] = numeric ? [Number(a), Number(b)] : (da && db && !numeric) ? [da.getTime(), db.getTime()] : [String(a ?? ''), String(b ?? '')];
    switch (op) {
        case '>': return x > y;
        case '<': return x < y;
        case '>=': return x >= y;
        case '<=': return x <= y;
        case '!=': return !same(a, b);
        default: return same(a, b) || (numeric && x === y);
    }
}

/** A condition written inside a value (`, if the customer is premium,`), compiled against the scope's definitions. */
function conditionFromText(text: string, scope: Scope): CondSpec | null {
    const keys = new Set<string>(), terms = new Set<string>(), values = new Set<string>();
    for (const set of scope.sets) for (const d of set.definitions.values())
        (d.kind === 'condition' ? keys : d.kind === 'people' ? terms : values).add(d.term);
    return parseCondition(text, terms, keys, values);
}

/** Whether a condition holds. */
export async function holds(spec: CondSpec, scope: Scope): Promise<boolean> {
    switch (spec.is) {
        case 'field': {
            const value = fieldOf(scope.case.data ?? {}, spec.field);
            const values = await Promise.all(spec.values.map(v => valueOf(v, scope)));
            switch (spec.op) {
                case 'given': return value !== undefined && value !== null && String(value).trim() !== '';
                case 'notGiven': return value === undefined || value === null || String(value).trim() === '';
                case 'is': return values.some(v => compare(value, '=', v));
                case 'is not': return !values.some(v => compare(value, '=', v));
                case 'more': return compare(value, '>', values[0]);
                case 'less': return compare(value, '<', values[0]);
                case 'atLeast': return compare(value, '>=', values[0]);
                case 'atMost': return compare(value, '<=', values[0]);
                case 'contains': return Array.isArray(value) ? value.some(v => same(v, values[0])) : String(value ?? '').toLowerCase().includes(String(values[0] ?? '').toLowerCase());
                case 'notContains': return !(Array.isArray(value) ? value.some(v => same(v, values[0])) : String(value ?? '').toLowerCase().includes(String(values[0] ?? '').toLowerCase()));
            }
            return false;
        }
        case 'inGroup': {
            const group = fill(spec.group, scope);
            // the person asking: their own groups (the user's), then the directory's
            if (spec.who.kind === 'role' && spec.who.role === 'asker') {
                const asker = scope.asker;
                const people = asker ? await directoryPeople(scope) : [];
                const inIt = !!asker && [...(asker.groups ?? []), ...listOf(people.find(p => same(p.name, asker.name))?.groups)].some(g => same(g, group));
                return spec.not ? !inIt : inIt;
            }
            const who = await peopleOf([spec.who], scope);
            const people = await directoryPeople(scope);
            const inIt = who.users.some(u => listOf(people.find(p => same(p.name, u))?.groups).some(g => same(g, group)));
            return spec.not ? !inIt : inIt;
        }
        case 'askerIs': {
            const asker = scope.asker;
            if (!asker) return !!spec.not;
            const who = await peopleOf(spec.who, scope);
            const is = who.users.some(u => same(u, asker.name)) || who.groups.some(g => (asker.groups ?? []).some(a => same(a, g)));
            return spec.not ? !is : is;
        }
        case 'isManager': {
            const who = await peopleOf([spec.who], scope);
            const people = await directoryPeople(scope);
            return who.users.some(u => people.some(p => same(p.manager, u)));
        }
        case 'noAssignee': return !scope.task?.assignee;
        case 'count': return spec.of === 'escalations' ? (scope.task?.escalations ?? 0) === spec.n : (scope.failures ?? 0) === spec.n;
        case 'away': {
            const who = await peopleOf([spec.who], scope);
            const people = await directoryPeople(scope);
            return who.users.some(u => isAway(people.find(p => same(p.name, u)), scope.now));
        }
        case 'noOne': {
            const specs = spec.people ? [spec.people] : scope.firstPeople;
            if (!specs) return false;
            return isEmpty(await peopleOf(specs, scope));
        }
        case 'defined': {
            const definition = definitionOf(scope, spec.key);
            if (!definition?.condition) return false;
            scope.trace?.add(`definition:${definition.term}`);
            const result = await holds(definition.condition, scope);
            scope.worked?.set(definition.term, result);
            return result;
        }
        case 'valueIs': return compare(await valueOf(spec.term, scope), '=', await valueOf(spec.value, scope));
        case 'not': return !(await holds(spec.part, scope));
        case 'compare': {
            // a resource term the application answers: asked of each resource, with the value
            if (spec.left?.service) {
                const right = spec.right == null ? null : await refValue(spec.right, scope);
                const of = await peopleOf([spec.left.of], scope);
                let holds_ = false;
                for (const name of of.users) if (await answers(spec.left.service, spec.left.prop, name, right, scope)) { holds_ = true; break; }
                return /^(is not|notContains)$/.test(spec.op) ? !holds_ : holds_;
            }
            const left = await refValue(spec.left, scope), right = spec.right == null ? null : await refValue(spec.right, scope);
            return compareOp(left, spec.op, right);
        }
        case 'all': {
            for (const part of spec.parts) if (!(await holds(part, scope))) return false;
            return true;
        }
        case 'any': {
            for (const part of spec.parts) if (await holds(part, scope)) return true;
            return false;
        }
    }
    return false;
}

/** A value of a comparison: a variable, a literal, a number, a person's property. */
async function refValue(ref: any, scope: Scope): Promise<any> {
    if (!ref) return null;
    if ('num' in ref) return ref.num;
    if ('expr' in ref) return evaluateExpression(ref.expr, scope);
    if ('lit' in ref) return fill(String(ref.lit).replace(/^"|"$/g, ''), scope);
    if ('var' in ref) {
        const scoped = scopedValue(ref.var, scope);
        return scoped !== undefined ? scoped : fieldOf(scope.case.data ?? {}, String(ref.var).replace(/^(data|case)\./, ''));
    }
    if ('prop' in ref) {
        const of = await peopleOf([ref.of], scope);
        const people = await directoryPeople(scope);
        return of.users.flatMap(u => listOf(people.find(p => same(p.name, u))?.[ref.prop]));
    }
    return null;
}

function compareOp(a: any, op: string, b: any): boolean {
    const list = (v: any) => Array.isArray(v) ? v : listOf(v);
    switch (op) {
        case 'is': return Array.isArray(a) ? a.some(x => same(x, b)) : compare(a, '=', b);
        case 'is not': return !(Array.isArray(a) ? a.some(x => same(x, b)) : compare(a, '=', b));
        case 'more': return compare(a, '>', b);
        case 'less': return compare(a, '<', b);
        case 'atLeast': return compare(a, '>=', b);
        case 'atMost': return compare(a, '<=', b);
        case 'contains': return list(a).some(x => same(x, b));
        case 'notContains': return !list(a).some(x => same(x, b));
        case 'truthy': return !!a;
        case 'given': return a != null && a !== '' && !(Array.isArray(a) && !a.length);
        case 'notGiven': return a == null || a === '' || (Array.isArray(a) && !a.length);
    }
    return false;
}

// ---- people

async function directoryPeople(scope: Scope): Promise<Person[]> {
    return (await asked('the directory (resources)', () => scope.directory.resources())) ?? [];
}

const periods = (away: Person['away']) => away === true ? [{ from: new Date(0), to: new Date(8.64e15) }]
    : !away ? [] : (Array.isArray(away) ? away : [away]).map(p => ({ from: toDate(p.from) ?? new Date(0), to: toDate(p.to) ?? new Date(8.64e15) }));
export const isAway = (person: Person | undefined, at: Date) =>
    !!person && periods(person.away).some(p => p.from.getTime() <= at.getTime() && at.getTime() <= p.to.getTime());

/** Everyone the specs name: users and groups. */
export async function peopleOf(specs: PeopleSpec[], scope: Scope): Promise<Who> {
    const found = none();
    for (const spec of specs) {
        const one = await personOf(spec, scope);
        found.users.push(...one.users);
        found.groups.push(...one.groups);
    }
    return { users: [...new Set(found.users)], groups: [...new Set(found.groups)] };
}

async function relationOf(user: string, rel: 'manager' | 'deputy', scope: Scope): Promise<string | null> {
    const people = await directoryPeople(scope);
    const person = people.find(p => same(p.name, user));
    const known = rel === 'manager' ? person?.manager : person?.deputy;
    if (known) return known;
    const ask = rel === 'manager' ? scope.directory.managerOf : scope.directory.deputyOf;
    return typeof ask === 'function' ? ((await asked(`${rel === 'manager' ? 'managerOf' : 'deputyOf'}(${user})`, () => ask.call(scope.directory, user))) ?? null) : null;
}

async function personOf(spec: PeopleSpec, scope: Scope): Promise<Who> {
    const task = scope.task;
    const user = (name: any): Who => name ? { users: [String(name)], groups: [] } : none();
    switch (spec.kind) {
        case 'role':
            switch (spec.role) {
                case 'requester': return user(scope.case.requester);
                case 'assignee': return user(task?.assignee);
                case 'candidates': return { users: [...(task?.candidateUsers ?? [])], groups: [...(task?.candidateGroups ?? [])] };
                case 'offered': return { users: [...(task?.candidateUsers ?? []), ...(task?.assignee ? [task.assignee] : [])], groups: [...(task?.candidateGroups ?? [])] };
                case 'last': return user(task?.lastAssignee ?? task?.assignee);
                case 'manager': return user(scope.case.requester ? await relationOf(scope.case.requester, 'manager', scope) : null);
                case 'senior manager': {
                    const manager = scope.case.requester ? await relationOf(scope.case.requester, 'manager', scope) : null;
                    return user(manager ? await relationOf(manager, 'manager', scope) : null);
                }
                case 'process owner': return scope.case.data?.processOwner ? user(scope.case.data.processOwner) : { users: [], groups: ['Process Owner'] };
                case 'administrator': return { users: [], groups: ['ADMIN'] };
                case 'asker': return user(scope.asker?.name);
            }
            return none();
        case 'of': {
            const of = await personOf(spec.of, scope);
            const found = none();
            for (const u of of.users) {
                const related = await relationOf(u, spec.rel, scope);
                if (related) found.users.push(related);
            }
            return found;
        }
        case 'completedBy': return user(scope.case.tasks.find(t => same(t.name, spec.task) || same(t.elementId, spec.task))?.completedBy);
        case 'name': {
            if (spec.user) return user(fill(spec.name, scope) || null);
            const people = await directoryPeople(scope);
            const name = fill(spec.name, scope);
            return people.some(p => same(p.name, name)) ? user(name) : { users: [], groups: [name] };
        }
        case 'someone': return { users: await choose(spec.criteria, scope), groups: [] };
        case 'group': return { users: [], groups: [fill(spec.name, scope)] };
        case 'expr': return { users: listOf(await evaluateExpression(spec.code, scope)), groups: [] };
        case 'actor': {
            const value = scopedValue(`actors.${spec.name}`, scope);
            return { users: listOf(value), groups: [] };
        }
        case 'prop': {
            const of = await personOf(spec.of, scope);
            const people = await directoryPeople(scope);
            return { users: of.users.flatMap(u => listOf(people.find(p => same(p.name, u))?.[spec.prop])), groups: [] };
        }
        case 'term': {
            const definition = definitionOf(scope, spec.term);
            // a concept by lookup: the approver is @manager-of user ${data.requester}
            if (definition?.who) {
                scope.trace?.add(`definition:${definition.term}`);
                const found = await peopleOf(definition.who, scope);
                if (isEmpty(found)) scope.reasons?.push(`'${definition.term}': no one (${describeLookup(definition.who)})`);
                scope.worked?.set(definition.term, found.users);
                return found;
            }
            if (!definition?.criteria) return none();
            scope.trace?.add(`definition:${definition.term}`);
            const users = await choose([...definition.criteria, ...spec.extra], scope);
            scope.worked?.set(definition.term, users);
            return { users, groups: [] };
        }
    }
    return none();
}

const LIST_ATTRIBUTE: Record<string, string> = {
    licensed: 'licensedIn', admitted: 'admittedTo', certified: 'certifiedFor', knows: 'knows', speaks: 'speaks', noConflict: 'conflicts',
};

function covers(areas: string[], value: any): boolean {
    const v = String(value ?? '').trim();
    return areas.some(area => {
        const range = /^(\w+)\s*-\s*(\w+)$/.exec(area);
        if (range && /^\d+$/.test(range[1]) && /^\d+$/.test(range[2]) && /^\d+$/.test(v))
            return Number(v) >= Number(range[1]) && Number(v) <= Number(range[2]);
        return same(area, v);
    });
}

async function meets(person: Person, criterion: Criterion, scope: Scope): Promise<boolean> {
    if (criterion.if && !(await holds(criterion.if, scope))) return true;
    switch (criterion.c) {
        case 'in': return listOf(person.groups).some(g => same(g, fill(criterion.v, scope)));
        case 'licensed': case 'admitted': case 'certified': case 'knows': case 'speaks': {
            const wanted = await valueOf(criterion.v, scope);
            return listOf(person[LIST_ATTRIBUTE[criterion.c]]).some(v => same(v, wanted));
        }
        case 'noConflict': {
            const party = await valueOf(criterion.v, scope);
            return !listOf(person.conflicts).some(v => same(v, party));
        }
        case 'covering': return covers(listOf(person.covers), await valueOf(criterion.v, scope));
        case 'valid': {
            const until = toDate(person[camel(criterion.attr) + 'Until']);
            const at = toDate(await valueOf(criterion.at, scope)) ?? scope.now;
            return !!until && until.getTime() >= at.getTime();
        }
        case 'before': case 'today': return !isAway(person, scope.now);
        case 'available': return !isAway(person, toDate(await valueOf(criterion.at, scope)) ?? scope.now);
        case 'senior': return person.senior === true || /^(yes|true)$/i.test(String(person.senior ?? ''));
        case 'not': return !(await peopleOf([criterion.who], scope)).users.some(u => same(u, person.name));
        case 'prop': {
            const wanted = criterion.op === 'given' || criterion.op === 'notGiven' ? null : await valueOf(criterion.v, scope);
            if (criterion.service) {
                const yes = await answers(criterion.service, criterion.field, person.name, wanted, scope, person, criterion.op);
                return /^(is not|notContains)$/.test(criterion.op) ? !yes : yes;
            }
            const value = person[criterion.field];
            // an area: ranges like 75001-75099
            if (criterion.field === 'covers' && /contains/i.test(criterion.op)) { const c = covers(listOf(value), wanted); return criterion.op === 'contains' ? c : !c; }
            return compareOp(Array.isArray(value) || /contains/i.test(criterion.op) ? listOf(value) : value, criterion.op, wanted);
        }
        case 'predicate': {
            const wanted = await valueOf(criterion.v, scope);
            if (criterion.service && typeof scope.directory.predicate === 'function')
                return !!(await asked(`the service ${criterion.service}`, () => scope.directory.predicate!(criterion.service, person.name, wanted)));
            return criterion.attribute ? listOf(person[criterion.attribute]).some(v => same(v, wanted)) : false;
        }
        default: return true;
    }
}

const ORDERING = new Set(['fewest', 'nearest', 'prefer', 'preferLast']);

function distance(a: string, b: string): number {
    const [la1, lo1] = String(a ?? '').split(',').map(Number), [la2, lo2] = String(b ?? '').split(',').map(Number);
    if (![la1, lo1, la2, lo2].every(Number.isFinite)) return Number.POSITIVE_INFINITY;
    const r = (d: number) => d * Math.PI / 180;
    const h = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * The people who meet the criteria, best first: every one of the hard criteria (in, licensed, certified, ...); then the
 * preferences in order; then the fewest open tasks or the nearest. A choosing criterion (fewest, nearest) gives one.
 */
/** A criterion's term, by the name findResources knows it (null: one OWF checks itself). */
function termNameOf(criterion: Criterion): string | null {
    switch (criterion.c) {
        case 'in': return 'groups';
        case 'prop': return criterion.prop;
        case 'predicate': return criterion.name;
        case 'licensed': return 'licensedStates';
        case 'knows': return 'skills';
        case 'speaks': return 'languages';
        case 'certified': return 'certifications';
        case 'admitted': return 'admissions';
        case 'covering': return 'areas';
        default: return null;
    }
}

/** A criterion as findResources receives it: its value filled in; null when OWF checks it itself (or its if does not hold). */
async function termOf(criterion: Criterion, scope: Scope): Promise<TermCondition | null> {
    const term = termNameOf(criterion);
    if (!term) return null;
    if (criterion.if && !(await holds(criterion.if, scope))) return null;
    switch (criterion.c) {
        case 'in': return { term, field: 'groups', op: 'contains', value: fill(criterion.v, scope) };
        case 'prop': return { term, field: criterion.field, ...(criterion.service ? { service: criterion.service } : {}), op: criterion.op,
            value: criterion.op === 'given' || criterion.op === 'notGiven' ? null : await valueOf(criterion.v, scope) };
        case 'predicate': return { term, ...(criterion.attribute ? { field: criterion.attribute } : {}), ...(criterion.service ? { service: criterion.service } : {}), op: 'contains', value: await valueOf(criterion.v, scope) };
        case 'covering': return { term, field: 'covers', op: 'contains', value: await valueOf((criterion as any).v, scope) };
        default: return { term, field: LIST_ATTRIBUTE[criterion.c], op: 'contains', value: await valueOf((criterion as any).v, scope) };
    }
}

/**
 * The resources a qualifier is checked against: the application's findResources when it has one (it may have applied
 * some terms in its own query: those are not checked again), else everyone resources() gives.
 */
async function candidatesOf(hard: Criterion[], ordering: Criterion[], scope: Scope): Promise<{ people: Person[]; applied: Set<string> }> {
    const find = scope.directory.findResources;
    if (typeof find !== 'function') return { people: await directoryPeople(scope), applied: new Set() };
    const terms = (await Promise.all(hard.map(c => termOf(c, scope)))).filter((t): t is TermCondition => !!t);
    const request: FindResourcesRequest = { terms, preferences: ordering.map(c => c.c), at: scope.now.toISOString(),
        case: { id: scope.case.id, process: scope.case.process, data: scope.case.data ?? {} }, task: scope.task ? { id: scope.task.id, name: scope.task.name } : null };
    const answer = await asked('the application (findResources)', () => find.call(scope.directory, request));
    const people = (answer?.resources ?? []).map(r => typeof r === 'string' ? { name: r } as Person : r);
    // only terms it was asked: one it names that was not asked is not taken as applied
    const asked_ = new Set(terms.map(t => t.term));
    const applied = new Set<string>((answer?.applied ?? []).filter((t: string) => asked_.has(t)));
    scope.reasons?.push(`found by the application: ${people.length} candidate${people.length === 1 ? '' : 's'}${applied.size ? `, by ${[...applied].join(', ')}` : ''}`);
    return { people, applied };
}

export async function choose(criteria: Criterion[], scope: Scope): Promise<string[]> {
    const { people, applied } = await candidatesOf(criteria.filter(c => !ORDERING.has(c.c)), criteria.filter(c => ORDERING.has(c.c)), scope);
    // the terms the application applied are not checked again
    const hard = criteria.filter(c => !ORDERING.has(c.c) && !(termNameOf(c) && applied.has(termNameOf(c)!)));
    const matching: Person[] = [];
    const left: string[] = [];
    for (const person of people) {
        let ok = true;
        for (const criterion of hard) if (!(await meets(person, criterion, scope))) {
            ok = false;
            left.push(criterion.c === 'prop' ? `${person.name}: ${await propFailure(criterion, scope)}` : `${person.name} is not ${await criterionText(criterion, scope)}`);
            break;
        }
        if (ok) matching.push(person);
    }
    // the Rationale: who qualified, who did not and why
    scope.reasons?.push(matching.length ? `qualified: ${matching.map(p => p.name).join(', ')}` : 'no one qualifies');
    if (left.length) scope.reasons?.push(...left);
    const keys = new Map<Person, number[]>();
    for (const person of matching) {
        const key: number[] = [];
        for (const criterion of criteria.filter(c => ORDERING.has(c.c))) {
            if (criterion.c === 'prefer') key.push((await meets(person, criterion.inner, scope)) ? 0 : 1);
            else if (criterion.c === 'preferLast') key.push(same(person.name, scope.task?.lastAssignee ?? scope.task?.assignee) ? 0 : 1);
            else if (criterion.c === 'fewest') key.push(await openTasksOf(person.name, scope));
            else if (criterion.c === 'nearest') key.push(distance(person.location, String(await valueOf(criterion.v, scope) ?? '')));
        }
        keys.set(person, key);
    }
    const ranked = matching.map((p, i) => ({ p, i })).sort((a, b) => {
        const ka = keys.get(a.p)!, kb = keys.get(b.p)!;
        for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k];
        return a.i - b.i;
    });
    const sorted = ranked.map(x => x.p.name);
    const one = criteria.some(c => c.c === 'fewest' || c.c === 'nearest');
    if (one && ranked.length > 1) {
        const ordering = criteria.filter(c => ORDERING.has(c.c));
        const fewest = ordering.findIndex(c => c.c === 'fewest');
        const how = fewest >= 0
            ? `fewest open tasks: ${ranked.map(x => `${x.p.name} (${keys.get(x.p)![fewest]})`).join(', ')}`
            : `nearest: ${ranked.map(x => x.p.name).join(', ')}`;
        scope.reasons?.push(`chosen ${sorted[0]}, ${how}`);
    }
    return one ? sorted.slice(0, 1) : sorted;
}

/** The comparisons that order (`@creditLimit >= ${data.amount}`): a resource's own attribute is compared, not matched. */
const ORDERS = new Set(['more', 'less', 'atLeast', 'atMost']);

/**
 * A resource term the application answers (appServices.<service>(resource, value)); in a test, or with no application
 * service, the resource's own attribute of that name answers (made-up resources say what they have): compared by the
 * term's comparison when it orders (`>=`), else matched.
 */
async function answers(service: string, field: string, name: string, value: any, scope: Scope, person?: Person, op?: string): Promise<boolean> {
    if (typeof scope.directory.predicate === 'function') return !!(await asked(`the service ${service}`, () => scope.directory.predicate!(service, name, value)));
    const who = person ?? (await directoryPeople(scope)).find(p => same(p.name, name));
    const own = who?.[field] ?? who?.[service];
    if (op && ORDERS.has(op)) return compareOp(own, op, value);
    return listOf(own).some(v => same(v, value));
}

/** Why a resource failed a term, for the Rationale: `licensedStates does not include TX`. */
async function propFailure(criterion: any, scope: Scope): Promise<string> {
    const value = criterion.op === 'given' || criterion.op === 'notGiven' ? '' : ` ${String(await valueOf(criterion.v, scope) ?? '')}`;
    const not: Record<string, string> = { contains: 'does not include', notContains: 'includes', is: 'is not', 'is not': 'is', more: 'is not more than', less: 'is not less than',
        atLeast: 'is less than', atMost: 'is more than', given: 'is not provided', notGiven: 'is provided' };
    return `${criterion.prop} ${not[criterion.op] ?? `fails ${criterion.op}`}${value}`;
}

/** A criterion in words, its values filled in: `licensed in "TX"`, `in "Technicians"`. */
async function criterionText(criterion: Criterion, scope: Scope): Promise<string> {
    const v = async (text: string) => String(await valueOf(text, scope) ?? '');
    switch (criterion.c) {
        case 'in': return `in ${fill(criterion.v, scope)}`;
        case 'prop': return await propFailure(criterion, scope);
        case 'licensed': return `licensed in ${await v(criterion.v)}`;
        case 'admitted': return `admitted to ${await v(criterion.v)}`;
        case 'certified': return `certified for ${await v(criterion.v)}`;
        case 'knows': return `someone who knows ${await v(criterion.v)}`;
        case 'speaks': return `someone who speaks ${await v(criterion.v)}`;
        case 'covering': return `covering ${await v(criterion.v)}`;
        case 'noConflict': return `free of a conflict with ${await v(criterion.v)}`;
        case 'valid': return `holding a valid ${criterion.attr}`;
        case 'senior': return 'senior';
        case 'available': case 'before': case 'today': return 'available';
        case 'not': return 'allowed (excluded)';
        case 'predicate': return `${criterion.name} ${await v(criterion.v)}`;
    }
    return criterion.c;
}

async function openTasksOf(name: string, scope: Scope): Promise<number> {
    if (typeof scope.directory.openTasks === 'function') return Number(await scope.directory.openTasks(name)) || 0;
    return scope.case.tasks.filter(t => t.status === 'wait' && same(t.assignee, name)).length;
}

/** People written in a table's cell: `"HR"`, `the requester's manager`, `someone in "X" ...`. */
export function peopleInCell(cell: string, scope: Scope): PeopleSpec[] | null {
    const terms = new Set<string>();
    for (const set of scope.sets) for (const d of set.definitions.values()) if (d.kind === 'people') terms.add(d.term);
    const text = String(cell ?? '').trim();
    // the notation: role "HR", user ${data.requester}, the 'approver', ${actors.assignee}, @manager-of …
    if (/^(user|role|group)\b|^\$\{|^@|^(the|a|an)\s+'|^'/.test(text)) return peopleOfCell(text, terms);
    // a bare name in a table is a group or a person: "HR" or HR
    return parsePeopleList(/^[\w .-]+$/.test(text) && !/^(the|someone|a|an)\b/i.test(text) ? `"${text}"` : text, terms);
}

// ---- decision tables named by a rule

/** A DMN decision named by a rule: in the models folder (itself, policies/, assignment/, notification/, security/), or null. */
export function decisionFile(folder: string | null | undefined, name: string): string | null {
    if (!folder || !name || /[\\/]|\.\./.test(name)) return null;
    for (const dir of ['', 'policies', 'rules', 'assignment', 'notification', 'security']) {
        const file = path.join(folder, dir, `${name}.dmn.xml`);
        if (fs.existsSync(file)) return file;
    }
    return null;
}

/** A named decision's matching rows' outputs, with the case's data, the task, and `escalation`. */
export async function decide(name: string, scope: Scope): Promise<{ rule: number; outputs: Record<string, any> }[]> {
    const file = decisionFile(scope.decisionsFolder, name);
    if (!file) throw new Error(`there is no decision "${name}" (${name}.dmn.xml) in the models folder`);
    const dmn = await new DMNEngine({ listInputs: true }).load(file);
    const context = { ...(scope.case.data ?? {}), data: scope.case.data, task: scope.task?.elementId, escalation: scope.task?.escalations ?? 0,
        requester: scope.case.requester };
    const result = await dmn.evaluateAsync(context);
    const outputs: any[] = Array.isArray(result) ? result : result ? [result] : [];
    return outputs.map((o, i) => ({ rule: dmn.matched?.[i] ?? i + 1, outputs: o ?? {} }));
}

/** A lookup in words, for the Rationale: `@manager-of user ${data.requester}`. */
function describeLookup(who: PeopleSpec[]): string {
    const one = (p: any): string => p.kind === 'of' ? `@${p.rel} of ${one(p.of)}` : p.kind === 'prop' ? `@${p.prop} of ${one(p.of)}`
        : p.kind === 'name' ? `user ${p.name}` : p.kind === 'group' ? `role "${p.name}"` : p.kind === 'actor' ? `\${actors.${p.name}}` : p.kind === 'role' ? p.role : p.kind === 'term' ? `'${p.term}'` : p.kind;
    return who.map(one).join(', ');
}
