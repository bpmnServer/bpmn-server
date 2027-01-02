/**
 * Policies as the engine's cases meet them (docs/design/work-rules-syntax.md): a policy is `policies/<Name>.rules` in the
 * models folder; a user task or a process attaches it (`owf:policy="Approval, Field service"`), so one policy serves many
 * tasks in many processes; `common.rules` in the models folder holds definitions and rules for every task. What a case
 * looks like to the rules (its tasks, its requester), the application's people, and the case's Rationale (its log), which
 * every decision goes to.
 */
import fs from 'node:fs';
import path from 'node:path';
import { initiatorOf } from '../basics/actors.js';
import { compileRules, type RuleSet } from './language.js';
import { listOf, toDate, type CaseState, type Directory, type TaskState } from './evaluate.js';

/** The folder of the models folder that holds the policies. */
export const POLICY_POOL = 'policies';
export const COMMON_RULES = 'common.rules';

// ---- the policies, read again when they change

const cache = new Map<string, { mtime: number; commonMtime: number; set: RuleSet }>();
const commonCache = new Map<string, { mtime: number; set: RuleSet }>();
const mtimeOf = (file: string) => { try { return fs.statSync(file).mtimeMs; } catch { return -1; } };
const safe = (name: string) => !!name && !/[\\/]|\.\./.test(name);

/** common.rules of a models folder, compiled, or null. */
export function commonRules(folder: string | null | undefined): RuleSet | null {
    if (!folder) return null;
    const file = path.join(folder, COMMON_RULES);
    const mtime = mtimeOf(file);
    if (mtime < 0) return null;
    const cached = commonCache.get(file);
    if (cached?.mtime === mtime) return cached.set;
    const set = compileRules(fs.readFileSync(file, 'utf8'), COMMON_RULES, null, folder);
    commonCache.set(file, { mtime, set });
    return set;
}

/** A policy's file: `policies/<name>.rules`. */
export const policyFileOf = (folder: string, name: string) => path.join(folder, POLICY_POOL, `${name}.rules`);

/** A policy, compiled (with common.rules' definitions), or null when there is no such file. Its `file` is its name. */
export function policySet(folder: string | null | undefined, name: string): RuleSet | null {
    if (!folder || !safe(name)) return null;
    const file = policyFileOf(folder, name);
    const mtime = mtimeOf(file);
    if (mtime < 0) return null;
    const commonMtime = mtimeOf(path.join(folder, COMMON_RULES));
    let cached = cache.get(file);
    if (!cached || cached.mtime !== mtime || cached.commonMtime !== commonMtime) {
        cached = { mtime, commonMtime, set: compileRules(fs.readFileSync(file, 'utf8'), name, commonRules(folder), folder) };
        cache.set(file, cached);
    }
    return cached.set;
}

/** The policies of a models folder, by name (policies/*.rules). */
export function rulePolicyNames(folder: string | null | undefined): string[] {
    if (!folder) return [];
    try {
        return fs.readdirSync(path.join(folder, POLICY_POOL)).filter(f => /\.rules$/i.test(f)).map(f => f.replace(/\.rules$/i, '')).sort();
    }
    catch { return []; }
}

/** The sets a task (or the case) answers to: its own policies in the order it lists them, the process's, then common.rules. */
export function setsFor(folder: string | null | undefined, names: string[]): RuleSet[] {
    const sets: RuleSet[] = [];
    for (const name of [...new Set(names)]) {
        const set = policySet(folder, name);
        if (set) sets.push(set);
    }
    const common = commonRules(folder);
    if (common && (sets.length || common.rules.length)) sets.push(common);
    return sets;
}

// ---- what a model attaches: owf:policy on a user task, on a process

/** The policies an element names: `owf:policy="Approval, Field service"`. */
export function policiesOf(def: any): string[] {
    const value = def?.$attrs?.['owf:policy'] ?? def?.get?.('owf:policy') ?? def?.policy;
    return typeof value === 'string' ? value.split(',').map(v => v.trim()).filter(Boolean) : [];
}

export interface Attached { task: string[]; process: string[] }

/** What a running case's model attaches: the task's (an item's element), and its process's. */
export function attachedOf(execution: any, item?: any): Attached {
    const processes = execution?.definition?.processes;
    const proc = (item && typeof processes?.get === 'function' && processes.get(item.node?.processId)) || execution?.process
        || (typeof processes?.values === 'function' ? [...processes.values()][0] : null);
    return { task: item ? policiesOf(item.node?.def) : [], process: policiesOf(proc?.def ?? proc) };
}

const sourceCache = new Map<string, { task: Map<string, string[]>; process: string[] }>();

/** What a model's XML attaches (a case read from the store: no execution), by element id; and its processes'. */
export function attachedInSource(xml: string | null | undefined): { task: Map<string, string[]>; process: string[] } {
    const text = String(xml ?? '');
    const key = `${text.length}:${text.slice(0, 200)}:${text.slice(-200)}`;
    const cached = sourceCache.get(key);
    if (cached) return cached;
    const task = new Map<string, string[]>();
    const process: string[] = [];
    for (const m of text.matchAll(/<(?:[\w-]+:)?(\w+)\b([^>]*?)\/?>/g)) {
        const attrs = m[2];
        const policy = /\sowf:policy\s*=\s*"([^"]*)"/.exec(attrs)?.[1];
        if (!policy) continue;
        const names = policy.split(',').map(v => v.trim()).filter(Boolean);
        if (m[1] === 'process') process.push(...names);
        else {
            const id = /\sid\s*=\s*"([^"]*)"/.exec(attrs)?.[1];
            if (id) task.set(id, names);
        }
    }
    const found = { task, process: [...new Set(process)] };
    if (sourceCache.size > 500) sourceCache.clear();
    sourceCache.set(key, found);
    return found;
}

/** A case's model's XML: its own (instance.source), else the models folder's file. */
export function sourceOf(folder: string | null | undefined, instance: any): string {
    if (instance?.source) return String(instance.source);
    if (!folder || !instance?.name || !safe(instance.name)) return '';
    try { return fs.readFileSync(path.join(folder, `${instance.name}.bpmn`), 'utf8'); }
    catch { return ''; }
}

/** What a stored case attaches to one of its elements (and its process). */
export function attachedOfInstance(folder: string | null | undefined, instance: any, elementId?: string | null): Attached {
    const found = attachedInSource(sourceOf(folder, instance));
    return { task: elementId ? found.task.get(elementId) ?? [] : [], process: found.process };
}

/** The application's services the policies need: their resource terms answered by a service (asked of the application). */
export function servicesNeeded(folder: string | null | undefined, names: string[]): string[] {
    const found = new Set<string>();
    const walk = (x: any) => {
        if (!x || typeof x !== 'object') return;
        if ((x.c === 'prop' || 'prop' in x) && typeof x.service === 'string') found.add(x.service);
        for (const v of Object.values(x)) if (v && typeof v === 'object') walk(v);
    };
    for (const name of names) {
        const set = policySet(folder, name);
        if (!set) continue;
        walk(set.rules);
        walk([...set.definitions.values()]);
    }
    return [...found].sort();
}

/** Whether a models folder has any policy (or common.rules): with none, the rules do nothing. */
export function anyPolicies(folder: string | null | undefined): boolean {
    return !!folder && (rulePolicyNames(folder).length > 0 || mtimeOf(path.join(folder, COMMON_RULES)) >= 0);
}

// ---- the case as the rules see it

/** What the policies keep of a task the engine's item does not: its escalations, when last escalated, who had it, late. */
export interface PolicyState { escalations?: number; escalatedAt?: Date | string | null; lastAssignee?: string | null; late?: boolean }
export const policyStateOf = (item: any): PolicyState => item?.vars?.policy ?? {};

export function taskOf(item: any): TaskState {
    const kept = policyStateOf(item);
    return {
        id: item.id, name: item.node?.name ?? item.name ?? item.elementId, elementId: item.elementId,
        status: item.status === 'end' ? 'end' : item.status === 'terminated' || item.status === 'cancelled' ? 'cancelled' : 'wait',
        assignee: item.assignee ?? null, candidateUsers: listOf(item.candidateUsers), candidateGroups: listOf(item.candidateGroups),
        dueDate: toDate(item.dueDate), followUpDate: toDate(item.followUpDate), priority: item.priority ?? null,
        createdAt: toDate(item.startedAt) ?? new Date(), escalations: Number(kept.escalations ?? item.escalations) || 0, escalatedAt: toDate(kept.escalatedAt ?? item.escalatedAt),
        lastAssignee: kept.lastAssignee ?? item.lastAssignee ?? null, completedBy: item.status === 'end' ? (item.userName ?? null) : null, late: !!(kept.late ?? item.late),
    };
}

export const isUserTask = (item: any) => (item?.node?.type ?? item?.type) === 'bpmn:UserTask';
export const isStartEvent = (item: any) => /StartEvent$/.test(String(item?.node?.type ?? item?.type ?? ''));

export function caseOf(instance: any, items: any[]): CaseState {
    const data = instance?.data ?? {};
    return {
        id: instance?.id, process: instance?.name, data, startedAt: toDate(instance?.startedAt) ?? new Date(),
        requester: data.requester ?? initiatorOf(instance, items) ?? null,
        // who did what (basics/actors.ts keeps them on the case): ${actors.initiator}, ${actors.<owf:actor>}
        actors: { ...(instance?.actors ?? {}), initiator: instance?.actors?.initiator ?? initiatorOf(instance, items) ?? null },
        status: instance?.status === 'end' ? 'end' : instance?.status === 'terminated' ? 'cancelled' : 'running',
        tasks: items.filter(isUserTask).map(taskOf),
    };
}

/**
 * The application's resources (appServices.resources), its managerOf and deputyOf, and the open tasks OWF counts. A test's
 * instance (`instance`, one a model's scenario started): the people its scenario names, when it names them.
 */
export function directoryOf(server: any, services: any, instance?: any): Directory {
    const resources = typeof services?.resources === 'function' ? services.resources.bind(services) : undefined;
    return {
        resources: async () => {
            const named = instance?.id ? (await server?.testStubs?.of?.({ instance }))?.resources : undefined;
            if (named) return named;
            return resources ? (await resources()) ?? [] : [];
        },
        managerOf: typeof services?.managerOf === 'function' ? (name: string) => services.managerOf(name) : undefined,
        deputyOf: typeof services?.deputyOf === 'function' ? (name: string) => services.deputyOf(name) : undefined,
        // a predicate the application registers (app-contract.json vocabulary): its service answers (person, value)
        predicate: async (service: string, person: string, value: any) => {
            if (typeof services?.[service] !== 'function') throw new Error(`the application has no service ${service} (a predicate of its vocabulary)`);
            return !!(await services[service](person, value));
        },
        // the application finds who may qualify itself (its query): appServices.findResources(request)
        ...(typeof services?.findResources === 'function' ? { findResources: (request: any) => services.findResources(request) } : {}),
        openTasks: async (name: string) => {
            try { return (await server.dataStore.findItems({ 'items.assignee': name, 'items.status': 'wait' })).filter((i: any) => i.assignee === name && i.status === 'wait').length; }
            catch { return 0; }
        },
    };
}

export function storeOf(server: any): { store: any; database: string } {
    return { store: server?.documentStore ?? server?.dataStore?.db, database: (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn' };
}

// ---- the Rationale: the case's log

export interface RationaleEntry { seq?: number; element: string; action: string; why: string[] }

/** A decision as the engine keeps one in the log (Execution.decision): its text, and its seq, element and action. */
export function decisionEntry(d: RationaleEntry) {
    const lines = [`seq: ${d.seq ?? '-'}   ${d.element}`, `action: ${d.action}`];
    if (d.why?.length) { lines.push('why:'); for (const reason of d.why) lines.push('    ' + reason); }
    return { date: new Date(), message: lines.join('\n'), type: 'decision', level: 0, seq: d.seq, element: d.element, action: d.action };
}

/**
 * Entries for the Rationale of a case no execution is running (a timer that fired, a request refused, a step hung): the
 * case is locked as an execution locks it, its log added to, and saved; a lock that cannot be had is said in the log.
 */
export async function appendRationale(server: any, instanceId: string, entries: RationaleEntry[]): Promise<boolean> {
    if (!instanceId || !entries.length) return false;
    // the engine's: the case's history, written as a run writes it, under the case's lock
    const engine = server?.engine;
    if (typeof engine?.appendDecisions === 'function') {
        try { return await engine.appendDecisions(instanceId, entries); }
        catch (error) {
            server?.logger?.log?.(`[policies] the Rationale of ${instanceId} not written: ${error?.message ?? error}`);
            return false;
        }
    }
    // an engine of before: the store, as it was
    const dataStore = server?.dataStore;
    const collection = dataStore?.dbConfiguration?.Instance_collection ?? 'wf_instances';
    const { store, database } = storeOf(server);
    if (typeof store?.update !== 'function') return false;
    const locker = dataStore?.locker;
    let locked = false;
    try {
        if (locker?.lock) { await locker.lock(instanceId); locked = true; }
        for (const entry of entries) await store.update(database, collection, { id: instanceId }, { $push: { logs: decisionEntry(entry) } });
        return true;
    }
    catch (error) {
        server?.logger?.log?.(`[policies] the Rationale of ${instanceId} not written: ${error?.message ?? error}`);
        return false;
    }
    finally {
        if (locked) { try { await locker.release(instanceId); } catch { /* released or gone */ } }
    }
}

/**
 * The actions of a case's history (its log), each the verb before the first colon of a decision's `action`
 * (docs/design/case-timeline.md): who has the work, its times, what was said, what was refused or failed.
 */
export const RATIONALE_VERBS = ['assigned', 'offered', 'claimed', 'reassigned', 'escalated', 'taken back', 'due', 'priority', 'follow-up',
    'reminded', 'notified', 'set', 'noted', 'late', 'allowed', 'denied', 'failed', 'not decided', 'timer set', 'timer fired', 'timer cancelled',
    'timer dropped', 'hung'] as const;
/** A history line's verb: the part of its action before the first colon, when it is one of RATIONALE_VERBS; else null (a line of before, or the engine's own). */
export function actionVerb(action: string): string | null {
    const head = String(action ?? '').split(':')[0].trim();
    return (RATIONALE_VERBS as readonly string[]).includes(head) ? head : null;
}

/** An item said as the Rationale names it: `user task 'Approve' (Approve)`. */
export const elementText = (item: any) => item ? `${isUserTask(item) ? 'user task' : 'step'} '${item.node?.name || item.name || item.elementId}' (${item.elementId})` : 'the instance';
