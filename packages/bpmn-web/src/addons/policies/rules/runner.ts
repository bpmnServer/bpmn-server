/**
 * The rule runner (docs/design/work-rules.md §4, §5): an event (or a time a rule waited for) given, the rules that answer
 * it, their conditions, what their actions come to, and which wins where two decide the same thing. The outcomes are
 * applied to the case's state here (who, when, priority); what goes outside (telling people, the engine's operations)
 * is the caller's: the engine's at run time (index.ts), recorded in a test (testing.ts).
 */
import { addDuration, durationText, nextOccurrence, parseDuration, type Duration } from './time.js';
import { ACTION_COLUMNS, decisionKindOf, type ActionSpec, type WorkRule, type RuleSet } from './language.js';
import { LookupFailed, cellHolds, columnValue, decide, fill, holds, isEmpty, listOf, peopleInCell, peopleOf, toDate, valueOf, type Scope, type TaskState, type Who } from './evaluate.js';

export type RuleEvent =
    | { on: 'task'; what: string; task: TaskState }
    | { on: 'case'; what: string }
    | { on: 'request'; action: string }
    | { on: 'field'; field: string }
    | { on: 'service'; name: string; what: 'fails' | 'answers'; code?: string }
    | { on: 'message'; name: string }
    | { on: 'person'; what: string; who: string }
    | { on: 'undeliverable'; who: string };

/** What one action of one rule came to. */
export interface Outcome {
    rule: WorkRule;
    /** a lookup failed (the directory, a manager, a term's service): not done, and why */
    failed?: string;
    /** the row of a table (in the rule, or a named decision) that gave it */
    row?: number;
    decision?: string;
    verb: 'assign' | 'offer' | 'give' | 'escalate' | 'takeBack' | 'due' | 'priority' | 'followUp' | 'tell' | 'remind' | 'set' | 'record' | 'markLate' | 'allow' | 'deny' | 'other';
    /** why, for the Rationale: the conditions that held, who qualified and who not, how one was chosen */
    why?: string[];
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

/**
 * A time a rule waits for (`still not done 2 days after it was created`), kept until then (wf_rule_timers): always for an
 * item, the one the rule applied to (a case's rule, its start item); the policy and rule; the events that cancel it; and
 * the actions it will carry out, as the rule said them when it was set (a rule changed since cancels it).
 */
export interface Timer {
    itemId: string;
    timeDue: Date;
    policyId: string;
    ruleId: string;
    cancelEvent: string[];
    action: string[];
    /** what its time was counted from, said: `5 days after the case started (2026-01-05T09:00:00.000Z)` */
    basis?: string;
}

/** The events that end every timer of a case. */
export const CASE_ENDS = ['case.ended', 'case.cancelled', 'case.deleted'];

const taskMatches = (name: string | null, task?: TaskState | null) =>
    !name || (!!task && [task.name, task.elementId].some(n => String(n ?? '').toLowerCase() === name.toLowerCase()));

/** Every rule of the scope's sets, in order: the task's policies (as it lists them), the process's, then common.rules. */
const allRules = (scope: Scope): WorkRule[] => scope.sets.flatMap(set => set.rules);

/**
 * How specific a rule is: a policy attached to the task over one attached to the process over common.rules, and between
 * two attached to the same, the one listed first (the scope's sets are in that order); then more conditions.
 */
const specificity = (rule: WorkRule, scope: Scope) => {
    const index = scope.sets.findIndex(set => set.rules.includes(rule));
    return (rule.common ? 0 : (scope.sets.length - Math.max(0, index)) * 10_000) + (('task' in rule.when && rule.when.task) ? 1_000 : 0) + rule.conditions.length * 10;
};

/** A rule's actions, as it says them: what a timer keeps, to know the rule is still the same when it fires. */
export const actionTexts = (rule: WorkRule) => rule.actions.map(a => a.text);

async function eventMatches(rule: WorkRule, event: RuleEvent, scope: Scope): Promise<boolean> {
    const when = rule.when;
    switch (event.on) {
        case 'task':
            if (when.on !== 'task' || when.what !== event.what || !taskMatches(when.task, event.task)) return false;
            if (when.withField) return String(scope.case.data?.[when.withField] ?? '').toLowerCase() === String(await valueOf(when.withValue!, scope) ?? '').toLowerCase();
            return true;
        case 'case': return when.on === 'case' && when.what === event.what;
        case 'request': return when.on === 'request' && when.action === event.action;
        case 'field': return when.on === 'field' && when.field === event.field;
        case 'service': return when.on === 'service' && when.what === event.what && (!when.name || when.name === event.name) && (!when.code || when.code === event.code);
        case 'message': return when.on === 'message' && when.name === event.name;
        case 'person': return when.on === 'person' && when.what === event.what;
        case 'undeliverable': return when.on === 'undeliverable';
    }
    return false;
}

const chosen = (who: any[] | undefined) => !!who?.some((p: any) => p.kind === 'someone' || p.kind === 'term');
const peopleOfAction = (rule: WorkRule) => rule.actions.filter(a => ['assign', 'offer', 'give', 'escalate'].includes(a.verb)).map(a => (a as any).who);

/**
 * The people `no one qualifies` asks about: the rule's own when it chooses them by criteria (`a qualified technician`,
 * `someone in ...`); else those another rule of its policies chooses by criteria (the rule that falls back to "Dispatch").
 */
const firstPeopleOf = (rule: WorkRule, scope: Scope) =>
    peopleOfAction(rule).find(chosen) ?? allRules(scope).flatMap(peopleOfAction).find(chosen) ?? peopleOfAction(rule)[0] ?? null;

async function conditionsHold(rule: WorkRule, scope: Scope): Promise<boolean> {
    scope.firstPeople = firstPeopleOf(rule, scope);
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
        if (!specs) { out.push({ rule, ...extra, verb, applied: false, error: `"${cell}" is not a resource the rules know` }); continue; }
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
            let who = await peopleOf(action.who, scope);
            // `or to … if there is none`: the lookup gave no one
            if (isEmpty(who) && action.orElse?.length) {
                scope.reasons?.push('no one: the fallback (or to … if there is none)');
                who = await peopleOf(action.orElse, scope);
            }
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
        case 'allow': case 'deny': return one({ verb: action.verb, applied: true });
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
    // why each comes to what it does: the conditions that held (with the case's values), who qualified, how one was chosen
    const held = await conditionsWithValues(rule, scope);
    for (const action of actions) {
        scope.reasons = [];
        try {
            for (const o of await outcomesOf(rule, action, scope)) out.push({ ...o, why: [...held, ...scope.reasons] });
        }
        catch (error) {
            // a failed lookup is not "no one": the action is not done, its fallback neither
            const failed = error instanceof LookupFailed ? error.message : undefined;
            out.push({ rule, verb: 'record', message: action.text, applied: false, ...(failed ? { failed } : {}), error: failed ? `not done: ${failed}` : error?.message ?? String(error), why: held });
        }
    }
    scope.reasons = undefined;
    return out;
}

/** The rule's event and conditions said with the values they read: `"skill" = "gas boiler"`. */
async function conditionsWithValues(rule: WorkRule, scope: Scope): Promise<string[]> {
    const out: string[] = [];
    rule.conditions.forEach((condition, i) => {
        const text = rule.conditionTexts[i];
        if (condition.is === 'field') out.push(`${text} ("${condition.field}" = ${JSON.stringify(scope.case.data?.[condition.field] ?? null)})`);
        else out.push(text);
    });
    // the fields the rule's sentences fill in (${skill}): their values
    const used = new Set<string>();
    for (const text of [...rule.actions.map(a => a.text), ...rule.conditionTexts]) for (const [, f] of text.matchAll(/\$\{([^}]+)\}/g)) used.add(f.trim());
    for (const set of scope.sets) for (const d of set.definitions.values())
        for (const [, f] of JSON.stringify(d).matchAll(/\$\{([^}]+)\}/g)) used.add(f.trim());
    const values = [...used].filter(f => scope.case.data?.[f] !== undefined).map(f => `"${f}" = ${JSON.stringify(scope.case.data[f])}`);
    if (values.length) out.push(values.join(', '));
    return out;
}

/** One decision of each kind wins (§4): the most specific rule's that could be worked out; equal, the one first. */
function settle(outcomes: Outcome[], scope: Scope): Outcome[] {
    const order = new Map<WorkRule, number>();
    outcomes.forEach(o => { if (!order.has(o.rule)) order.set(o.rule, order.size); });
    const kindOf = (o: Outcome) => decisionKindOf({ verb: o.verb === 'remind' ? 'remind' : o.verb } as any);
    for (const kind of ['who', 'due', 'priority', 'followUp']) {
        const contenders = outcomes.filter(o => kindOf(o) === kind);
        const rules = [...new Set(contenders.map(o => o.rule))];
        if (rules.length < 2) continue;
        const ranked = rules.sort((a, b) => specificity(b, scope) - specificity(a, scope) || order.get(a)! - order.get(b)!);
        const winner = ranked.find(r => contenders.some(o => o.rule === r && o.applied)) ?? ranked[0];
        for (const o of contenders)
            if (o.rule !== winner && o.applied) { o.applied = false; o.beatenBy = winner.name; }
    }
    return outcomes;
}

/** The rules that answer an event, and what they come to. */
export async function handle(scope: Scope, event: RuleEvent): Promise<Outcome[]> {
    const matched: WorkRule[] = [];
    const outcomes: Outcome[] = [];
    for (const rule of allRules(scope)) {
        if (!(await eventMatches(rule, event, scope))) continue;
        try { if (await conditionsHold(rule, scope)) matched.push(rule); }
        catch (error) {
            if (!(error instanceof LookupFailed)) throw error;
            // it could not be decided: said, and not acted on
            outcomes.push({ rule, verb: 'record', applied: false, failed: error.message, error: `not decided: ${error.message}`, why: [] });
        }
    }
    for (const rule of matched) {
        scope.trace?.add(`rule:${rule.name}`);
        outcomes.push(...await actionsOf(rule, scope));
    }
    return settle(outcomes, scope);
}

/** A request's answer: deny when any rule that answers it denies; allow when one allows; else null (the rules say nothing). */
export interface RequestAnswer { answer: 'allow' | 'deny' | null; outcomes: Outcome[]; by?: Outcome }

/** The person asking (scope.asker) asks to do `action`: what the rules answer (deny wins over allow). */
export async function answerRequest(scope: Scope, action: string): Promise<RequestAnswer> {
    const outcomes = await handle(scope, { on: 'request', action });
    // a rule that could not decide (a lookup failed): denied, never granted by a failure
    const failed = outcomes.find(o => o.failed);
    if (failed) {
        const by: Outcome = { ...failed, verb: 'deny', applied: true, why: [...(failed.why ?? []), `could not decide: ${failed.failed}`] };
        return { answer: 'deny', outcomes: [by], by };
    }
    const deny = outcomes.find(o => o.verb === 'deny' && o.applied);
    const allow = outcomes.find(o => o.verb === 'allow' && o.applied);
    // telling someone is part of a denial's answer only
    const told = deny ? outcomes.filter(o => o.verb !== 'allow' && o.verb !== 'deny' && o.rule === deny.rule) : [];
    return { answer: deny ? 'deny' : allow ? 'allow' : null, outcomes: [...(deny ? [deny] : allow ? [allow] : []), ...told], by: deny ?? allow };
}

/** Why a timer did not fire: its rule is gone or changed (it is cancelled), or what it waited for is over. */
export type Stale = { stale: string };

/**
 * A time a rule waited for has come: its rule, as the timer was set (gone or changed: it is cancelled), the task still
 * waiting and the case running, its conditions; and what its actions come to.
 */
export async function fire(scope: Scope, timer: Timer): Promise<Outcome[] | Stale> {
    const rule = allRules(scope).find(r => r.name === timer.ruleId && r.file === timer.policyId) ?? allRules(scope).find(r => r.name === timer.ruleId);
    if (!rule || rule.when.on !== 'time') return { stale: `the rule "${timer.ruleId}" is no longer in ${timer.policyId}` };
    if (JSON.stringify(actionTexts(rule)) !== JSON.stringify(timer.action)) return { stale: `the rule "${timer.ruleId}" of ${timer.policyId} changed since the timer was set` };
    if (scope.case.status !== 'running') return { stale: 'the case is over' };
    const when = rule.when;
    const caseLevel = when.kind === 'caseOpen' || when.kind === 'date' || (when.kind === 'after' && (when.after?.on === 'case' || ['completed', 'cancelled'].includes((when.after as any)?.what)));
    if (!caseLevel && scope.task && scope.task.status !== 'wait') return { stale: 'the task is over' };
    if (!(await conditionsHold(rule, scope))) return [];
    scope.trace?.add(`rule:${rule.name}`);
    return settle(await actionsOf(rule, scope), scope);
}

/**
 * The times the rules wait for, from a moment of a task or the case: `created` (a task starts, and the times of the
 * calendar), `escalated`, `due` (its due date set or moved), `case` (the case starts: its start item), `event:<what>` (any
 * task event, for `2 days after the task is assigned`), `schedule` (after a time of the calendar fired: the next one).
 * `itemId`: the item the timer is for (the task's, or the case's start item); `only`: one rule's.
 */
export function timersFor(scope: Scope, from: string, task?: TaskState | null, itemId?: string | null, only?: WorkRule): Timer[] {
    const timers: Timer[] = [];
    const id = itemId ?? task?.id;
    if (!id) return timers;
    for (const rule of only ? [only] : allRules(scope)) {
        const when = rule.when;
        if (when.on !== 'time') continue;
        let cancel: string[] = [];
        // what the time is counted from, for the Rationale and a test's reader
        let basis = '';
        const counted = (duration: Duration | undefined, way: 'after' | 'before', what: string, base: Date | string | null | undefined) =>
            basis = `${duration ? `${durationText(duration)} ${way} ` : 'at '}${what}${base ? ` (${new Date(base as any).toISOString()})` : ''}`;
        const onTask = ['task.completed', 'task.cancelled'];
        const at = (() => {
            if ((when.kind === 'notDone' || when.kind === 'notClaimed') && task && taskMatches(when.task, task)) {
                const base = when.kind === 'notClaimed' ? [...onTask, 'task.claimed'] : onTask;
                if (when.from === 'created' && from === 'created') { cancel = base; counted(when.duration, 'after', 'the task was created', task.createdAt); return addDuration(task.createdAt, when.duration!); }
                if (when.from === 'escalated' && from === 'escalated' && task.escalatedAt) { cancel = [...base, 'task.escalated']; counted(when.duration, 'after', 'the task was escalated', task.escalatedAt); return addDuration(task.escalatedAt, when.duration!); }
            }
            if ((when.kind === 'dueIn' || when.kind === 'due' || when.kind === 'overdue') && task?.dueDate && taskMatches(when.task, task) && ['due', 'created', 'escalated'].includes(from)) {
                cancel = [...onTask, 'task.dueChanged'];
                if (when.kind === 'dueIn') { counted(when.duration, 'before', 'the due date', task.dueDate); return addDuration(task.dueDate, when.duration!, -1); }
                if (when.kind === 'due') { counted(undefined, 'after', 'the due date', task.dueDate); return task.dueDate; }
                counted(when.duration, 'after', 'the due date', task.dueDate);
                return addDuration(task.dueDate, when.duration!);
            }
            if (when.kind === 'caseOpen' && from === 'case') { counted(when.duration, 'after', 'the case started', scope.case.startedAt); return addDuration(scope.case.startedAt, when.duration!); }
            if (when.kind === 'date' && from === 'case') {
                const date = toDate(scope.case.data?.[when.field!]);
                if (date) counted(when.duration, when.before ? 'before' : 'after', `\${data.${when.field}}`, date);
                return date ? addDuration(date, when.duration!, when.before ? -1 : 1) : null;
            }
            if (when.kind === 'after' && when.after?.on === 'case' && from === 'case') { counted(when.duration, 'after', `the case ${(when.after as any).what === 'starts' ? 'started' : (when.after as any).what}`, scope.now); return addDuration(scope.now, when.duration!); }
            if (when.kind === 'after' && when.after?.on === 'task' && task && from === `event:${when.after.what}`) {
                // after it is completed or cancelled: the task's own end does not cancel it, the case's does
                cancel = ['completed', 'cancelled'].includes(when.after.what) ? [] : onTask;
                counted(when.duration, 'after', `the task was ${when.after.what}`, scope.now);
                return addDuration(scope.now, when.duration!);
            }
            if (when.kind === 'schedule' && task && (from === 'created' || from === 'schedule')) {
                cancel = onTask;
                basis = `the next ${String(when.schedule?.text ?? 'time of its calendar').replace(/[<>]/g, '')}, counted from (${scope.now.toISOString()})`;
                return nextOccurrence(when.schedule!, scope.now);
            }
            return null;
        })();
        if (at) timers.push({ itemId: id, timeDue: at, policyId: rule.file, ruleId: rule.name, cancelEvent: [...new Set([...cancel, ...(when.until ?? []), ...CASE_ENDS])], action: actionTexts(rule), ...(basis ? { basis } : {}) });
    }
    return timers;
}

/** The rule a timer was set by, in the scope's sets (or undefined). */
export const ruleOf = (scope: Scope, timer: Timer) => allRules(scope).find(r => r.name === timer.ruleId && r.file === timer.policyId);

/** A timer's rule, said: `policy Approval, rule "Late approval goes up"`. */
export const timerText = (timer: { policyId: string; ruleId: string }) => `policy ${String(timer.policyId).replace(/\.rules$/i, '')}, rule "${timer.ruleId}"`;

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
            case 'allow': case 'deny': break;
            case 'set': scope.case.data[o.field!] = o.value; result.data[o.field!] = o.value; break;
            default: result.outside.push(o);
        }
    }
    return result;
}

/** An outcome in words, for the Rationale and the tests' messages. */
/** An outcome as a line of the case's history: its verb, then what (docs/design/case-timeline.md). */
export function actionOf(o: Outcome): string {
    const users = o.who?.users ?? [], groups = o.who?.groups ?? [];
    const who = [...users, ...groups].join(', ') || 'no one';
    switch (o.verb) {
        case 'assign': case 'give': return users.length ? `assigned: ${who}` : `offered: ${who}`;
        case 'offer': return `offered: ${who}`;
        case 'escalate': return `escalated: ${who}`;
        case 'takeBack': return 'taken back';
        case 'due': return `due: ${o.at ? whenText(o.at) : '?'}`;
        case 'priority': return `priority: ${o.value}`;
        case 'followUp': return `follow-up: ${o.at ? whenText(o.at) : '?'}`;
        case 'tell': return `notified: ${who}`;
        case 'remind': return `reminded: ${who}`;
        case 'set': return `set: ${o.field} = ${JSON.stringify(o.value)}`;
        case 'record': return o.failed ? `${/^not decided/.test(o.error ?? '') ? 'not decided' : 'failed'}: ${o.failed}` : `noted: ${o.message}`;
        case 'markLate': return 'late';
        case 'allow': return 'allowed';
        case 'deny': return 'denied';
        case 'other': return `noted: ${o.name} ${JSON.stringify(o.args)}`;
    }
    return `noted: ${o.verb}`;
}

/** A time as the history says it: Wed 7 Jan 2026 09:00 (the server's time). */
export function whenText(d: Date | string): string {
    const t = new Date(d);
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getDay()];
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getMonth()];
    return `${day} ${t.getDate()} ${month} ${t.getFullYear()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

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
            case 'record': return o.failed ? (o.error ?? `not done: ${o.failed}`) : `recorded "${o.message}"`;
            case 'markLate': return 'marked late';
            case 'allow': return 'allowed';
            case 'deny': return 'denied';
            case 'other': return `${o.name} ${JSON.stringify(o.args)}`;
        }
        return o.verb;
    })();
    return `${what} (${why}${o.beatenBy ? `; rule "${o.beatenBy}" won` : ''}${o.error && !o.failed ? `; ${o.error}` : ''})`;
}
