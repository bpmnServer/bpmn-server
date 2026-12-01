/**
 * The rule runner (docs/design/work-rules.md §4, §5): an event (or a time a rule waited for) given, the rules that answer
 * it, their conditions, what their actions come to, and which wins where two decide the same thing. The outcomes are
 * applied to the case's state here (who, when, priority); what goes outside (telling people, the engine's operations)
 * is the caller's: the engine's at run time (index.ts), recorded in a test (testing.ts).
 */
import { addDuration, durationText, parseDuration, type Duration } from './time.js';
import { ACTION_COLUMNS, decisionKindOf, type ActionSpec, type WorkRule, type RuleSet } from './language.js';
import { cellHolds, columnValue, decide, fill, holds, isEmpty, listOf, peopleInCell, peopleOf, toDate, valueOf, type Scope, type TaskState, type Who } from './evaluate.js';

export type RuleEvent =
    | { on: 'task'; what: string; task: TaskState }
    | { on: 'case'; what: string }
    | { on: 'field'; field: string }
    | { on: 'service'; name: string; what: 'fails' | 'answers'; code?: string }
    | { on: 'message'; name: string }
    | { on: 'person'; what: string; who: string }
    | { on: 'undeliverable'; who: string };

/** What one action of one rule came to. */
export interface Outcome {
    rule: WorkRule;
    /** the row of a table (in the rule, or a named decision) that gave it */
    row?: number;
    decision?: string;
    verb: 'assign' | 'offer' | 'give' | 'escalate' | 'takeBack' | 'due' | 'priority' | 'followUp' | 'tell' | 'remind' | 'set' | 'record' | 'markLate' | 'other';
    who?: Who;
    at?: Date;
    value?: any;
    field?: string;
    message?: string;
    channel?: string;
    every?: Duration;
    name?: string;
    args?: Record<string, any>;
    /** whether it is carried out: false when another rule's decision won, or it could not be worked out */
    applied: boolean;
    beatenBy?: string;
    error?: string;
}

/** A time a rule waits for (`still not done 2 days after it was created`), kept until then. */
export interface Timer {
    rule: string;
    file: string;
    taskId?: string | null;
    at: Date;
    /** for a rule on the due date: the due date it was set for (one moved since makes it stale) */
    dueAt?: number | null;
}

const taskMatches = (name: string | null, task?: TaskState | null) =>
    !name || (!!task && [task.name, task.elementId].some(n => String(n ?? '').toLowerCase() === name.toLowerCase()));

/** Every rule of the scope's sets, in order: the process's first, then common.rules. */
const allRules = (scope: Scope): WorkRule[] => scope.sets.flatMap(set => set.rules);

/** How specific a rule is (§4): a process's over common.rules, one that names its task, more conditions. */
const specificity = (rule: WorkRule) => (rule.common ? 0 : 100_000) + (('task' in rule.when && rule.when.task) ? 1_000 : 0) + rule.conditions.length * 10;

async function eventMatches(rule: WorkRule, event: RuleEvent, scope: Scope): Promise<boolean> {
    const when = rule.when;
    switch (event.on) {
        case 'task':
            if (when.on !== 'task' || when.what !== event.what || !taskMatches(when.task, event.task)) return false;
            if (when.withField) return String(scope.case.data?.[when.withField] ?? '').toLowerCase() === String(await valueOf(when.withValue!, scope) ?? '').toLowerCase();
            return true;
        case 'case': return when.on === 'case' && when.what === event.what;
        case 'field': return when.on === 'field' && when.field === event.field;
        case 'service': return when.on === 'service' && when.what === event.what && (!when.name || when.name === event.name) && (!when.code || when.code === event.code);
        case 'message': return when.on === 'message' && when.name === event.name;
        case 'person': return when.on === 'person' && when.what === event.what;
        case 'undeliverable': return when.on === 'undeliverable';
    }
    return false;
}

const firstPeopleOf = (rule: WorkRule) => {
    const action = rule.actions.find(a => ['assign', 'offer', 'give', 'escalate'].includes(a.verb)) as any;
    return action?.who ?? null;
};

async function conditionsHold(rule: WorkRule, scope: Scope): Promise<boolean> {
    scope.firstPeople = firstPeopleOf(rule);
    for (const condition of rule.conditions) if (!(await holds(condition, scope))) return false;
    return true;
}

const WHO_VERB: Record<string, Outcome['verb']> = { 'assign to': 'assign', 'offer to': 'offer', 'give to': 'give', 'escalate to': 'escalate' };

/** What a row's (a table's, or a decision's) outputs come to, as outcomes of the rule. */
async function outcomesOfOutputs(rule: WorkRule, outputs: Record<string, any>, scope: Scope, extra: Partial<Outcome>, lead = ''): Promise<Outcome[]> {
    const out: Outcome[] = [];
    const get = (key: string) => { const k = Object.keys(outputs).find(o => o.toLowerCase() === key); return k === undefined ? undefined : outputs[k]; };
    const present = (v: any) => v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-';
    const leadVerb = (/^(assign|offer|give|escalate)/i.exec(lead)?.[1]?.toLowerCase() ?? 'assign') as Outcome['verb'];
    for (const [column, verb] of Object.entries(WHO_VERB)) {
        const cell = get(column);
        if (!present(cell)) continue;
        const specs = peopleInCell(String(cell), scope);
        if (!specs) { out.push({ rule, ...extra, verb, applied: false, error: `"${cell}" is not people the rules know` }); continue; }
        const who = await peopleOf(specs, scope);
        out.push({ rule, ...extra, verb, who, applied: !isEmpty(who), error: isEmpty(who) ? 'no one qualifies' : undefined });
    }
    // a decision's assignment outputs (assignee, candidateUsers, candidateGroups)
    const assignee = get('assignee'), users = get('candidateusers'), groups = get('candidategroups');
    if (present(assignee) || present(users) || present(groups)) {
        const who: Who = { users: [...listOf(present(assignee) ? fill(String(assignee), scope) : ''), ...listOf(present(users) ? users : '')],
            groups: listOf(present(groups) ? (Array.isArray(groups) ? groups : String(groups).replace(/"/g, '')) : '') };
        out.push({ rule, ...extra, verb: present(assignee) && !present(groups) && !present(users) ? leadVerb : leadVerb === 'assign' ? 'offer' : leadVerb, who, applied: !isEmpty(who) });
    }
    const dueIn = get('due in'), dueBy = get('due by') ?? get('duedate');
    if (present(dueIn) || present(dueBy)) {
        const duration = present(dueIn) ? parseDurationCell(dueIn) : parseDurationCell(dueBy);
        const at = duration ? addDuration(scope.now, duration) : toDate(await valueOf(String(dueBy), scope));
        out.push({ rule, ...extra, verb: 'due', at, applied: !!at, error: at ? undefined : `"${dueIn ?? dueBy}" is not a time` });
    }
    const priority = get('priority');
    if (present(priority)) out.push({ rule, ...extra, verb: 'priority', value: String(priority).replace(/"/g, '').trim().toLowerCase(), applied: true });
    const followUp = get('follow up in') ?? get('followupdate');
    if (present(followUp)) {
        const duration = parseDurationCell(followUp);
        const at = duration ? addDuration(scope.now, duration) : toDate(await valueOf(String(followUp), scope));
        out.push({ rule, ...extra, verb: 'followUp', at, applied: !!at });
    }
    const tell = get('tell') ?? get('notify'), message = get('message') ?? get('template');
    if (present(tell)) {
        const specs = peopleInCell(String(tell), scope);
        const who = specs ? await peopleOf(specs, scope) : { users: [], groups: [] };
        out.push({ rule, ...extra, verb: 'tell', who, message: String(message ?? '').replace(/^"|"$/g, ''), channel: get('channel') ? String(get('channel')) : undefined,
            applied: !isEmpty(who), error: isEmpty(who) ? 'tells no one' : undefined });
    }
    return out;
}

const parseDurationCell = (cell: any) => {
    const text = String(cell ?? '').replace(/^"|"$/g, '').trim();
    const iso = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/i.exec(text);
    if (iso && (iso[1] || iso[2] || iso[3]))
        return iso[1] ? { amount: Number(iso[1]), unit: 'day' as const, working: false } : iso[2] ? { amount: Number(iso[2]), unit: 'hour' as const, working: false } : { amount: Number(iso[3]), unit: 'minute' as const, working: false };
    return text ? parseDuration(text) : null;
};

/** What one action comes to. */
async function outcomesOf(rule: WorkRule, action: ActionSpec, scope: Scope): Promise<Outcome[]> {
    const one = (o: Omit<Outcome, 'rule'>): Outcome[] => [{ rule, ...o }];
    switch (action.verb) {
        case 'assign': case 'offer': case 'give': case 'escalate': {
            const who = await peopleOf(action.who, scope);
            return one({ verb: action.verb, who, applied: !isEmpty(who), error: isEmpty(who) ? 'no one qualifies' : undefined });
        }
        case 'takeBack': return one({ verb: 'takeBack', applied: true });
        case 'due': {
            const at = action.in ? addDuration(scope.now, action.in) : toDate(await valueOf(action.by!, scope));
            return one({ verb: 'due', at, applied: !!at, error: at ? undefined : `"${action.by}" is not a time` });
        }
        case 'priority': return one({ verb: 'priority', value: action.value, applied: true });
        case 'followUp': return one({ verb: 'followUp', at: addDuration(scope.now, action.in), applied: true });
        case 'tell': case 'remind': {
            const who = await peopleOf(action.who, scope);
            const message = action.verb === 'tell' ? action.message : 'A task waits for you: ${taskName}';
            return one({ verb: action.verb, who, message, channel: (action as any).channel, every: (action as any).every, applied: !isEmpty(who), error: isEmpty(who) ? 'tells no one' : undefined });
        }
        case 'set': return one({ verb: 'set', field: action.field, value: await valueOf(action.value, scope), applied: true });
        case 'record': return one({ verb: 'record', message: action.message, applied: true });
        case 'markLate': return one({ verb: 'markLate', applied: true });
        case 'other': {
            const args = Object.fromEntries(Object.entries(action.args).map(([k, v]) => [k, typeof v === 'string' ? fill(v, scope) : v]));
            return one({ verb: 'other', name: action.name, args, applied: true });
        }
        case 'table': {
            const out: Outcome[] = [];
            const conditions = action.header.map((h, i) => [h, i] as const).filter(([h]) => !ACTION_COLUMNS.includes(h));
            for (const [r, row] of action.rows.entries()) {
                let ok = true;
                for (const [column, i] of conditions)
                    if (!(await cellHolds(row[i], await columnValue(column, scope), scope))) { ok = false; break; }
                if (!ok) continue;
                scope.trace?.add(`rule:${rule.name}:row ${r + 1}`);
                const outputs = Object.fromEntries(action.header.map((h, i) => [h, row[i]]).filter(([h]) => ACTION_COLUMNS.includes(h)));
                out.push(...await outcomesOfOutputs(rule, outputs, scope, { row: r + 1 }, action.lead));
                if (action.first) break;
            }
            return out;
        }
        case 'decision': {
            try {
                const rows = await decide(action.decision, scope);
                const many = /^tell\b/i.test(action.lead);
                const out: Outcome[] = [];
                for (const { rule: row, outputs } of many ? rows : rows.slice(0, 1))
                    out.push(...await outcomesOfOutputs(rule, outputs, scope, { row, decision: action.decision }, action.lead));
                return out;
            }
            catch (error) {
                return one({ verb: 'record', message: `the decision "${action.decision}" failed: ${error?.message ?? error}`, applied: false, error: error?.message ?? String(error), decision: action.decision });
            }
        }
    }
    return [];
}

/** A rule's actions: a `But after N failures` action, when its count is reached, instead of the others. */
async function actionsOf(rule: WorkRule, scope: Scope): Promise<Outcome[]> {
    const count = (of: 'failures' | 'escalations') => of === 'failures' ? (scope.failures ?? 0) : (scope.task?.escalations ?? 0);
    const reached = rule.actions.filter(a => a.only && count(a.only.of) >= a.only.n);
    const actions = reached.length ? reached : rule.actions.filter(a => !a.only);
    const out: Outcome[] = [];
    for (const action of actions) {
        try { out.push(...await outcomesOf(rule, action, scope)); }
        catch (error) { out.push({ rule, verb: 'record', message: action.text, applied: false, error: error?.message ?? String(error) }); }
    }
    return out;
}

/** One decision of each kind wins (§4): the most specific rule's that could be worked out; equal, the one first. */
function settle(outcomes: Outcome[]): Outcome[] {
    const order = new Map<WorkRule, number>();
    outcomes.forEach(o => { if (!order.has(o.rule)) order.set(o.rule, order.size); });
    const kindOf = (o: Outcome) => decisionKindOf({ verb: o.verb === 'remind' ? 'remind' : o.verb } as any);
    for (const kind of ['who', 'due', 'priority', 'followUp']) {
        const contenders = outcomes.filter(o => kindOf(o) === kind);
        const rules = [...new Set(contenders.map(o => o.rule))];
        if (rules.length < 2) continue;
        const ranked = rules.sort((a, b) => specificity(b) - specificity(a) || order.get(a)! - order.get(b)!);
        const winner = ranked.find(r => contenders.some(o => o.rule === r && o.applied)) ?? ranked[0];
        for (const o of contenders)
            if (o.rule !== winner && o.applied) { o.applied = false; o.beatenBy = winner.name; }
    }
    return outcomes;
}

/** The rules that answer an event, and what they come to. */
export async function handle(scope: Scope, event: RuleEvent): Promise<Outcome[]> {
    const matched: WorkRule[] = [];
    for (const rule of allRules(scope)) {
        if (!(await eventMatches(rule, event, scope))) continue;
        if (await conditionsHold(rule, scope)) matched.push(rule);
    }
    const outcomes: Outcome[] = [];
    for (const rule of matched) {
        scope.trace?.add(`rule:${rule.name}`);
        outcomes.push(...await actionsOf(rule, scope));
    }
    return settle(outcomes);
}

/**
 * A time a rule waited for has come: whether it still applies (the task still waits, not claimed, its due date not
 * moved, the case still running), its conditions, and what its actions come to.
 */
export async function fire(scope: Scope, timer: Timer): Promise<Outcome[]> {
    const rule = allRules(scope).find(r => r.name === timer.rule && r.file === timer.file) ?? allRules(scope).find(r => r.name === timer.rule);
    if (!rule || rule.when.on !== 'time') return [];
    const task = scope.task;
    const when = rule.when;
    if (scope.case.status !== 'running') return [];
    if (when.task !== null || ['notDone', 'notClaimed', 'dueIn', 'due', 'overdue'].includes(when.kind)) {
        if (!task || task.status !== 'wait') return [];
        if (when.kind === 'notClaimed' && task.assignee) return [];
        if (['dueIn', 'due', 'overdue'].includes(when.kind) && (task.dueDate?.getTime() ?? null) !== (timer.dueAt ?? null)) return [];
    }
    if (!(await conditionsHold(rule, scope))) return [];
    scope.trace?.add(`rule:${rule.name}`);
    return settle(await actionsOf(rule, scope));
}

/**
 * The times the rules wait for, from a moment of a task or the case: `created` (a task starts), `escalated`, `due` (its
 * due date set or moved), `case` (the case starts).
 */
export function timersFor(scope: Scope, from: 'created' | 'escalated' | 'due' | 'case', task?: TaskState | null): Timer[] {
    const timers: Timer[] = [];
    for (const rule of allRules(scope)) {
        const when = rule.when;
        if (when.on !== 'time') continue;
        const at = (() => {
            if ((when.kind === 'notDone' || when.kind === 'notClaimed') && task && taskMatches(when.task, task)) {
                if (when.from === 'created' && from === 'created') return addDuration(task.createdAt, when.duration!);
                if (when.from === 'escalated' && from === 'escalated' && task.escalatedAt) return addDuration(task.escalatedAt, when.duration!);
            }
            if ((when.kind === 'dueIn' || when.kind === 'due' || when.kind === 'overdue') && task?.dueDate && taskMatches(when.task, task) && (from === 'due' || from === 'created' || from === 'escalated')) {
                if (when.kind === 'dueIn') return addDuration(task.dueDate, when.duration!, -1);
                if (when.kind === 'due') return task.dueDate;
                return addDuration(task.dueDate, when.duration!);
            }
            if (when.kind === 'caseOpen' && from === 'case') return addDuration(scope.case.startedAt, when.duration!);
            if (when.kind === 'date' && from === 'case') {
                const date = toDate(scope.case.data?.[when.field!]);
                return date ? addDuration(date, when.duration!, when.before ? -1 : 1) : null;
            }
            return null;
        })();
        if (at) timers.push({ rule: rule.name, file: rule.file, taskId: task?.id ?? null, at, dueAt: ['dueIn', 'due', 'overdue'].includes((when as any).kind) ? (task?.dueDate?.getTime() ?? null) : null });
    }
    return timers;
}

/** What applying changed of the task, for the caller to carry out and to re-time the rules. */
export interface Applied {
    task?: TaskState | null;
    assignment?: { assignee?: string | null; candidateUsers?: string[]; candidateGroups?: string[] };
    escalated: boolean;
    dueChanged: boolean;
    data: Record<string, any>;
    outside: Outcome[];
}

/**
 * The outcomes carried out on the case's state, in order: who, when and priority first (so a message says who has it
 * now), then the rest, which go outside (`outside`: telling, recording, what is not built yet) for the caller.
 */
export function applyToState(scope: Scope, outcomes: Outcome[]): Applied {
    const task = scope.task;
    const result: Applied = { task, escalated: false, dueChanged: false, data: {}, outside: [] };
    const first = ['assign', 'offer', 'give', 'escalate', 'takeBack', 'due', 'priority', 'followUp', 'set', 'markLate'];
    const ordered = [...outcomes.filter(o => first.includes(o.verb)), ...outcomes.filter(o => !first.includes(o.verb))];
    for (const o of ordered) {
        if (!o.applied) continue;
        switch (o.verb) {
            case 'assign': case 'offer': case 'give': case 'escalate': {
                if (!task) break;
                const who = o.who!;
                const previous = task.assignee ?? null;
                const single = o.verb !== 'offer' && who.users.length === 1 && !who.groups.length;
                result.assignment = single
                    ? { assignee: who.users[0] }
                    : { assignee: null, candidateUsers: who.users, candidateGroups: who.groups };
                Object.assign(task, single ? { assignee: who.users[0] } : { assignee: null, candidateUsers: who.users, candidateGroups: who.groups });
                if (previous && previous !== task.assignee) task.lastAssignee = previous;
                if (o.verb === 'escalate') {
                    task.escalations = (task.escalations ?? 0) + 1;
                    task.escalatedAt = scope.now;
                    result.escalated = true;
                }
                break;
            }
            case 'takeBack':
                if (task) { if (task.assignee) task.lastAssignee = task.assignee; task.assignee = null; result.assignment = { assignee: null }; }
                break;
            case 'due': if (task) { task.dueDate = o.at!; result.dueChanged = true; } break;
            case 'priority': if (task) task.priority = o.value; break;
            case 'followUp': if (task) task.followUpDate = o.at!; break;
            case 'markLate': if (task) task.late = true; break;
            case 'set': scope.case.data[o.field!] = o.value; result.data[o.field!] = o.value; break;
            default: result.outside.push(o);
        }
    }
    return result;
}

/** An outcome in words, for the Rationale and the tests' messages. */
export function describe(o: Outcome): string {
    const who = o.who ? [...o.who.users, ...o.who.groups].join(', ') || 'no one' : '';
    const why = `rule "${o.rule.name}"${o.row ? `, row ${o.row}` : ''}${o.decision ? ` of decision ${o.decision}` : ''}`;
    const what = (() => {
        switch (o.verb) {
            case 'assign': return `assigned to ${who}`;
            case 'offer': return `offered to ${who}`;
            case 'give': return `given to ${who}`;
            case 'escalate': return `escalated to ${who}`;
            case 'takeBack': return 'taken back';
            case 'due': return `due ${o.at?.toISOString()}`;
            case 'priority': return `priority ${o.value}`;
            case 'followUp': return `follow up ${o.at?.toISOString()}`;
            case 'tell': return `told ${who}${o.every ? ` every ${durationText(o.every)}` : ''}`;
            case 'remind': return `reminded ${who}`;
            case 'set': return `set ${o.field} to ${JSON.stringify(o.value)}`;
            case 'record': return `recorded "${o.message}"`;
            case 'markLate': return 'marked late';
            case 'other': return `${o.name} ${JSON.stringify(o.args)}`;
        }
        return o.verb;
    })();
    return `${what} (${why}${o.beatenBy ? `; rule "${o.beatenBy}" won` : ''}${o.error ? `; ${o.error}` : ''})`;
}

