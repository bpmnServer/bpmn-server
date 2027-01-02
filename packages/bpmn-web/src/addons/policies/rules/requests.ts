/**
 * Requests (docs/design/work-rules-syntax.md, Security: allow and deny): a person asks to see a case, to see its data, to
 * claim, complete or assign a task, to restart a case or fire its events; the policies the task and its process attach
 * answer before it happens: `When someone asks to complete the task / And they are not the requester's manager / Then deny`.
 * Deny wins over allow; with no rule that answers, the security policies of before (security/) and the built-in default
 * decide. A denial (not a see) is written to the case's Rationale.
 *
 * See is a query: a case list cannot ask every case, so the see rules of each model's processes become the store's
 * condition (seeQueryOfRules); a condition it cannot say as a query leaves the list wider (the one-case answer still
 * decides each case read).
 */
import fs from 'node:fs';
import { answerRequest, type RequestAnswer } from './runner.js';
import { type Scope } from './evaluate.js';
import type { CondSpec, PeopleSpec, RuleSet, WorkRule } from './language.js';
import { appendRationale, attachedOfInstance, caseOf, directoryOf, elementText, rulePolicyNames, policySet, setsFor, commonRules } from './policies.js';

/** Who asks: their name and groups; an administrator and the system are not asked. */
export interface Asker { userName?: string; userGroups?: string[]; unrestricted?: boolean }

const hasRequests = (set: RuleSet | null | undefined) => !!set?.rules.some(r => r.when.on === 'request');

/** Whether any policy of the models folder answers requests (allow, deny): with none, requests are not asked. */
export function anyRequestRules(folder: string | null | undefined): boolean {
    if (!folder) return false;
    return rulePolicyNames(folder).some(name => hasRequests(policySet(folder, name))) || hasRequests(commonRules(folder));
}

/**
 * What the rules answer when `asker` asks to do `action` with a case (and one of its tasks, `item`): allow, deny, or
 * null (no rule answers). A denial of anything but see is written to the case's Rationale.
 */
export async function requestAnswer(server: any, asker: Asker, instance: any, action: string, item?: any): Promise<RequestAnswer | null> {
    if (!asker || asker.unrestricted || !instance) return null;
    const folder = server?.configuration?.definitionsPath;
    const elementId = item?.elementId ?? null;
    const attached = attachedOfInstance(folder, instance, elementId);
    const sets = setsFor(folder, [...attached.task, ...attached.process]).filter(hasRequests);
    if (!sets.length) return null;
    const items = instance.items ?? [];
    const theCase = caseOf(instance, items);
    const task = item ? theCase.tasks.find(t => t.id === item.id) ?? theCase.tasks.find(t => t.elementId === elementId && t.status === 'wait') ?? null : null;
    const services = await server?.appDelegate?.getServicesProvider?.();
    const scope: Scope = { sets, case: theCase, task, now: new Date(), directory: directoryOf(server, services, instance), decisionsFolder: folder,
        asker: { name: String(asker.userName ?? ''), groups: asker.userGroups ?? [] } };
    const answer = await answerRequest(scope, action);
    if (answer.answer === 'deny' && action !== 'see' && answer.by) {
        const by = answer.by;
        await appendRationale(server, instance.id, [{
            seq: item?.seq, element: item ? elementText(item) : 'the instance', action: `denied: ${action}, ${asker.userName}`,
            why: [`policy ${by.rule.file}, rule "${by.rule.name}"`, ...(by.why ?? [])],
        }]);
    }
    return answer.answer ? answer : null;
}

/** A refused request: 403, naming the policy and rule. */
export class RequestDenied extends Error {
    readonly status = 403;
    readonly code = 'POLICY_DENIED';
    constructor(action: string, answer: RequestAnswer) {
        super(`Not allowed to ${action}: policy ${answer.by?.rule.file}, rule "${answer.by?.rule.name}"`);
    }
}

// ---- see, as the store's condition

const NOTHING = { id: { $in: [] as string[] } };
type Query = Record<string, any> | true | false | null;     // null: cannot be said as a query

const same = (a: any, b: any) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

/** A literal of a rule (a quoted text, a number), or undefined when it is worked out (`${...}`, a term). */
function literal(text: string): any {
    const t = String(text ?? '').trim();
    if (/^"[^"$]*"$/.test(t)) return t.slice(1, -1);
    if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
    if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
    return undefined;
}

function peopleQuery(who: PeopleSpec[], asker: Asker): Query {
    const name = asker.userName ?? '';
    const groups = asker.userGroups ?? [];
    const parts: Query[] = who.map(spec => {
        if (spec.kind === 'role') {
            switch (spec.role) {
                // the case's requester, else who started it (its actors' initiator, its start event's user)
                case 'requester': return { $or: [{ 'data.requester': name }, { 'data.requester': { $exists: false }, $or: [
                    { 'actors.initiator': name }, { items: { $elemMatch: { type: 'bpmn:StartEvent', userName: name } } }, { userName: name }] }] };
                case 'assignee': return { 'items.assignee': name };
                case 'candidates': return { $or: [{ 'items.candidateUsers': name }, ...(groups.length ? [{ 'items.candidateGroups': { $in: groups } }] : [])] };
                case 'asker': return true;
            }
            return null;
        }
        if (spec.kind === 'group') return groups.some(g => same(g, spec.name));
        // one of the case's actors, kept on it: actors.<name>
        if (spec.kind === 'actor') return { [`actors.${spec.name}`]: name };
        if (spec.kind === 'name') return same(spec.name, name) || groups.some(g => same(g, spec.name));
        return null;
    });
    if (parts.some(p => p === true)) return true;
    if (parts.some(p => p === null)) return null;
    const queries = parts.filter(p => p && typeof p === 'object') as Record<string, any>[];
    return queries.length ? (queries.length === 1 ? queries[0] : { $or: queries }) : false;
}

const not = (q: Query): Query => q === true ? false : q === false ? true : q === null ? null : { $nor: [q] };

function conditionQuery(spec: CondSpec, rule: WorkRule, sets: RuleSet[], asker: Asker, depth = 0): Query {
    if (depth > 10) return null;
    switch (spec.is) {
        case 'field': {
            const values = spec.values.map(literal);
            if (values.some(v => v === undefined)) return null;
            const field = `data.${spec.field}`;
            switch (spec.op) {
                case 'notContains': return { [field]: { $nin: values } };
                case 'given': return { [field]: { $exists: true, $nin: [null, ''] } };
                case 'notGiven': return { $or: [{ [field]: { $exists: false } }, { [field]: { $in: [null, ''] } }] };
                case 'is': return { [field]: { $in: values } };
                case 'is not': return { [field]: { $nin: values } };
                case 'more': return { [field]: { $gt: values[0] } };
                case 'less': return { [field]: { $lt: values[0] } };
                case 'atLeast': return { [field]: { $gte: values[0] } };
                case 'atMost': return { [field]: { $lte: values[0] } };
            }
            return null;
        }
        case 'inGroup': {
            if (spec.who.kind !== 'role' || spec.who.role !== 'asker') return null;
            const inIt = (asker.userGroups ?? []).some(g => same(g, spec.group));
            return spec.not ? !inIt : inIt;
        }
        case 'askerIs': {
            const q = peopleQuery(spec.who, asker);
            return spec.not ? not(q) : q;
        }
        case 'not': return not(conditionQuery(spec.part, rule, sets, asker, depth + 1));
        case 'defined': {
            const d = sets.map(s => s.definitions.get(spec.key)).find(Boolean);
            return d?.condition ? conditionQuery(d.condition, rule, sets, asker, depth + 1) : null;
        }
        case 'all': {
            const parts = spec.parts.map(p => conditionQuery(p, rule, sets, asker, depth + 1));
            return and(parts);
        }
        case 'any': {
            const parts = spec.parts.map(p => conditionQuery(p, rule, sets, asker, depth + 1));
            if (parts.some(p => p === true)) return true;
            if (parts.some(p => p === null)) return null;
            const qs = parts.filter(p => p && typeof p === 'object') as Record<string, any>[];
            return qs.length ? { $or: qs } : false;
        }
    }
    return null;
}

function and(parts: Query[]): Query {
    if (parts.some(p => p === false)) return false;
    if (parts.some(p => p === null)) return null;
    const qs = parts.filter(p => p && typeof p === 'object') as Record<string, any>[];
    return qs.length === 0 ? true : qs.length === 1 ? qs[0] : { $and: qs };
}

/** One see rule as a query: its conditions, all of them. */
const ruleQuery = (rule: WorkRule, sets: RuleSet[], asker: Asker): Query => and(rule.conditions.map(c => conditionQuery(c, rule, sets, asker)));

/** The see rules of sets: those that allow, those that deny; null when none. */
function seeRulesOfSets(sets: RuleSet[]) {
    const rules = sets.flatMap(s => s.rules).filter(r => r.when.on === 'request' && r.when.action === 'see');
    if (!rules.length) return null;
    return { sets, allow: rules.filter(r => r.actions.some(a => a.verb === 'allow')), deny: rules.filter(r => r.actions.some(a => a.verb === 'deny')) };
}

/** The see rules of a model's processes. */
function seeRulesOf(folder: string, model: string) {
    let source = '';
    try { source = fs.readFileSync(`${folder}/${model}.bpmn`, 'utf8'); } catch { return null; }
    const attached = attachedOfInstance(folder, { name: model, source }, null);
    return seeRulesOfSets(setsFor(folder, attached.process));
}

/**
 * The store's condition for one model's cases `asker` may see by these sets' see rules: null when they have none
 * (not narrowed); `false`: none of them.
 */
export function seeQueryOfSets(sets: RuleSet[], asker: Asker, model: string): Record<string, any> | false | null {
    const see = seeRulesOfSets(sets);
    if (!see) return null;
    const allows = see.allow.map(r => ruleQuery(r, see.sets, asker));
    const allowed: Query = !see.allow.length || allows.some(q => q === true || q === null) ? true
        : (() => { const qs = allows.filter(q => q && typeof q === 'object') as Record<string, any>[]; return qs.length ? (qs.length === 1 ? qs[0] : { $or: qs }) : false; })();
    // a deny that cannot be said as a query does not narrow (the one-case answer decides)
    const denies = see.deny.map(r => ruleQuery(r, see.sets, asker));
    if (denies.some(q => q === true) || allowed === false) return false;
    const denied = denies.filter(q => q && typeof q === 'object') as Record<string, any>[];
    const parts: Record<string, any>[] = [{ name: model }];
    if (allowed !== true) parts.push(allowed as Record<string, any>);
    if (denied.length) parts.push({ $nor: denied });
    return parts.length === 1 ? parts[0] : { $and: parts };
}

/**
 * The store's condition for the cases `asker` may see, by the see rules of each model's processes: a superset (a rule
 * it cannot say as a query widens it); null when no model has see rules. A model's cases: those an allow rule matches
 * (all, when it has none), less those a deny rule matches; another model's cases are not narrowed here.
 */
export function seeQueryOfRules(folder: string | null | undefined, asker: Asker): Record<string, any> | null {
    if (!folder || !asker || asker.unrestricted) return null;
    let models: string[] = [];
    try { models = fs.readdirSync(folder).filter(f => f.endsWith('.bpmn')).map(f => f.slice(0, -'.bpmn'.length)); } catch { return null; }
    const narrowed: string[] = [];
    const branches: Record<string, any>[] = [];
    for (const model of models) {
        const see = seeRulesOf(folder, model);
        if (!see) continue;
        narrowed.push(model);
        const branch = seeQueryOfSets(see.sets, asker, model);
        if (branch) branches.push(branch);
    }
    if (!narrowed.length) return null;
    return { $or: [{ name: { $nin: narrowed } }, ...branches, ...(branches.length ? [] : [NOTHING])] };
}

/** Whether a see rule of a model cannot be said as a query (the model check's warning). */
export function seeRulesNotNarrowing(folder: string, model: string): string[] {
    const see = seeRulesOf(folder, model);
    if (!see) return [];
    const someone: Asker = { userName: 'someone', userGroups: [] };
    return [...see.allow, ...see.deny].filter(r => ruleQuery(r, see.sets, someone) === null).map(r => `${r.file}: rule "${r.name}"`);
}

/** Whether a case's process attaches a policy whose see rules allow only some (then the others do not see its cases). */
export function seeAllowRules(folder: string | null | undefined, instance: any): boolean {
    if (!folder || !instance) return false;
    const attached = attachedOfInstance(folder, instance, null);
    return !!seeRulesOfSets(setsFor(folder, attached.process))?.allow.length;
}
