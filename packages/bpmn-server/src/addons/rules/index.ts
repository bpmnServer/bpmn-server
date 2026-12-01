/**
 * The work rules add-on (docs/design/work-rules.md): a process's rules, `<Model name>.rules` in the models folder (and
 * `common.rules` for every process), answer the engine's events and the times they wait for. It depends on the engine
 * only: it hears the events (listener), changes a task through the engine (Execution.assignItem as the task starts,
 * engine.assign later), keeps what it waits for in the store (`wf_rule_timers`), and tells people through the
 * application (appDelegate.notify), keeping each message in `wf_notifications` as notifications are.
 *
 * With no rules file, it does nothing. Access Control is not a rule: every change is still an engine operation.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import manifest from './addon.json' with { type: 'json' };
import type { IAddOn, IAddOnManifest, IModelCheck } from '../../engine/AddOns.js';
import { initiatorOf } from '../basics/actors.js';
import { compileRules, type RuleSet } from './language.js';
import { applyToState, describe, fire, handle, timersFor, type Applied, type Outcome, type RuleEvent, type Timer } from './runner.js';
import { fill, listOf, toDate, type CaseState, type Directory, type Scope, type TaskState } from './evaluate.js';

export * from './language.js';
export * from './time.js';
export { handle, fire, timersFor, applyToState, describe } from './runner.js';
export type { Outcome, RuleEvent, Timer, Applied } from './runner.js';
export * from './evaluate.js';
export * from './testing.js';

export const rulesManifest = manifest as IAddOnManifest;

export const RULES_TIMERS = 'wf_rule_timers';
const NOTIFICATIONS = 'wf_notifications';
const COMMON = 'common.rules';

// ---- the rules files, read again when they change

const cache = new Map<string, { mtime: number; commonMtime: number; set: RuleSet }>();
const commonCache = new Map<string, { mtime: number; set: RuleSet }>();

const mtimeOf = (file: string) => { try { return fs.statSync(file).mtimeMs; } catch { return -1; } };

/** common.rules of a models folder, compiled, or null. */
export function commonRules(folder: string): RuleSet | null {
    const file = path.join(folder, COMMON);
    const mtime = mtimeOf(file);
    if (mtime < 0) return null;
    const cached = commonCache.get(file);
    if (cached?.mtime === mtime) return cached.set;
    const set = compileRules(fs.readFileSync(file, 'utf8'), COMMON);
    commonCache.set(file, { mtime, set });
    return set;
}

/** A model's rules (`<Model name>.rules`), and common.rules after them: the sets a case of it answers to. */
export function rulesOf(folder: string | null | undefined, model: string): RuleSet[] {
    if (!folder || !model || /[\\/]|\.\./.test(model)) return [];
    const common = commonRules(folder);
    const file = path.join(folder, `${model}.rules`);
    const mtime = mtimeOf(file);
    const sets: RuleSet[] = [];
    if (mtime >= 0) {
        const commonMtime = mtimeOf(path.join(folder, COMMON));
        let cached = cache.get(file);
        if (!cached || cached.mtime !== mtime || cached.commonMtime !== commonMtime) {
            cached = { mtime, commonMtime, set: compileRules(fs.readFileSync(file, 'utf8'), `${model}.rules`, common) };
            cache.set(file, cached);
        }
        sets.push(cached.set);
    }
    if (common) sets.push(common);
    return sets;
}

// ---- the case as the rules see it

const asDate = (v: any) => toDate(v);

function taskOf(item: any): TaskState {
    return {
        id: item.id, name: item.node?.name ?? item.name ?? item.elementId, elementId: item.elementId,
        status: item.status === 'end' ? 'end' : item.status === 'terminated' || item.status === 'cancelled' ? 'cancelled' : 'wait',
        assignee: item.assignee ?? null, candidateUsers: listOf(item.candidateUsers), candidateGroups: listOf(item.candidateGroups),
        dueDate: asDate(item.dueDate), followUpDate: asDate(item.followUpDate), priority: item.priority ?? null,
        createdAt: asDate(item.startedAt) ?? new Date(), escalations: Number(item.escalations) || 0, escalatedAt: asDate(item.escalatedAt),
        lastAssignee: item.lastAssignee ?? null, completedBy: item.status === 'end' ? (item.userName ?? null) : null, late: !!item.late,
    };
}

const isUserTask = (item: any) => (item?.node?.type ?? item?.type) === 'bpmn:UserTask';

function caseOf(instance: any, items: any[]): CaseState {
    const data = instance?.data ?? {};
    return {
        id: instance?.id, process: instance?.name, data, startedAt: asDate(instance?.startedAt) ?? new Date(),
        requester: data.requester ?? initiatorOf(instance, items) ?? null,
        status: instance?.status === 'end' ? 'end' : instance?.status === 'terminated' ? 'cancelled' : 'running',
        tasks: items.filter(isUserTask).map(taskOf),
    };
}

/** The application's people (appServices.people), and its managerOf and deputyOf. */
function directoryOf(server: any, services: any): Directory {
    return {
        people: async () => (typeof services?.people === 'function' ? (await services.people()) ?? [] : []),
        managerOf: typeof services?.managerOf === 'function' ? (name: string) => services.managerOf(name) : undefined,
        deputyOf: typeof services?.deputyOf === 'function' ? (name: string) => services.deputyOf(name) : undefined,
        openTasks: async (name: string) => {
            try { return (await server.dataStore.findItems({ 'items.assignee': name, 'items.status': 'wait' })).filter((i: any) => i.assignee === name && i.status === 'wait').length; }
            catch { return 0; }
        },
    };
}

function storeOf(server: any): { store: any; database: string } {
    return { store: server?.documentStore ?? server?.dataStore?.db, database: (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn' };
}

// ---- carrying out what is outside the case's state

const isTest = (instance: any) => String(instance?.id ?? '').startsWith('test-');
const delivers = (instance: any) => String(process.env.NOTIFICATIONS ?? '').toLowerCase() !== 'record' && !isTest(instance);

/** Telling and reminding: delivered by the application, kept in wf_notifications; the rest said in the Rationale. */
async function carryOut(server: any, appDelegate: any, scope: Scope, instance: any, item: any, outcomes: Outcome[], say: (o: Outcome, extra?: string) => void) {
    for (const o of outcomes) {
        if (o.verb !== 'tell' && o.verb !== 'remind') { say(o, o.verb === 'other' ? 'understood; not carried out yet' : undefined); continue; }
        const message = fill(o.message ?? '', scope);
        const notification: any = {
            id: `r-${crypto.randomUUID()}`, createdAt: new Date(), instanceId: instance?.id, instanceName: instance?.name,
            itemId: item?.id, elementId: item?.elementId, event: o.verb === 'remind' ? 'reminder' : 'rules', policy: o.rule.file, rule: o.rule.name,
            to: [...o.who!.users, ...o.who!.groups], subject: message.split('\n')[0], message, channel: o.channel, status: 'recorded', test: isTest(instance),
        };
        if (delivers(instance) && typeof appDelegate?.notify === 'function') {
            try { await appDelegate.notify(notification); notification.status = 'sent'; }
            catch (error) { notification.status = 'failed'; notification.error = `the application's notify failed: ${error?.message ?? error}`; }
        }
        try {
            const { store, database } = storeOf(server);
            if (typeof store?.insert === 'function') await store.insert(database, NOTIFICATIONS, [notification]);
        }
        catch { /* kept or not, the case goes on */ }
        say(o, notification.status === 'recorded' ? 'kept, not delivered' : notification.status === 'failed' ? notification.error : 'delivered');
    }
}

async function keepTimers(server: any, instanceId: string, timers: Timer[]) {
    if (!timers.length) return;
    const { store, database } = storeOf(server);
    if (typeof store?.insert !== 'function') return;
    await store.insert(database, RULES_TIMERS, timers.map(t => ({
        id: crypto.randomUUID(), instanceId, itemId: t.taskId ?? null, rule: t.rule, file: t.file,
        atMs: t.at.getTime(), dueAt: t.dueAt ?? null, status: 'pending', createdAt: new Date(),
    })));
    startPolling(server);
}

/** What the task's state became, as the item's fields (who, when, priority, escalations). */
function itemChanges(task: TaskState, applied: Applied): Record<string, any> {
    const changes: Record<string, any> = { ...(applied.assignment ?? {}) };
    if (applied.dueChanged) changes.dueDate = task.dueDate;
    for (const field of ['priority', 'followUpDate', 'late', 'escalations', 'escalatedAt', 'lastAssignee'] as const)
        if (task[field] !== undefined && task[field] !== null) changes[field] = task[field];
    return changes;
}

// ---- the times the rules wait for

const polling = new WeakMap<object, ReturnType<typeof setInterval>>();

function startPolling(server: any) {
    if (polling.has(server)) return;
    const seconds = Math.max(1, Number(process.env.RULES_POLL_SECONDS) || 60);
    const timer = setInterval(() => { void pollTimers(server).catch(error => server.logger?.error?.(`[rules] ${error?.message ?? error}`)); }, seconds * 1000);
    timer.unref?.();
    polling.set(server, timer);
}

/** Stops a server's timer pass (its shutdown). */
export function stopRulesTimers(server: any) {
    const timer = polling.get(server);
    if (timer) clearInterval(timer);
    polling.delete(server);
}

/** The timers whose time has come: each fired once (marked done first), its rule asked, its outcomes carried out. */
export async function pollTimers(server: any, now: Date = new Date()): Promise<number> {
    const { store, database } = storeOf(server);
    if (typeof store?.find !== 'function') return 0;
    const due = (await store.find(database, RULES_TIMERS, { status: 'pending' })).filter((t: any) => Number(t.atMs) <= now.getTime())
        .sort((a: any, b: any) => a.atMs - b.atMs);
    let fired = 0;
    for (const entry of due) {
        // taken by this server: another that finds it done leaves it
        const taken = await store.update(database, RULES_TIMERS, { id: entry.id, status: 'pending' }, { $set: { status: 'done', doneAt: new Date() } });
        if (!taken) continue;
        fired++;
        try { await fireTimer(server, entry, now); }
        catch (error) { server.logger?.error?.(`[rules] timer ${entry.rule} for ${entry.instanceId}: ${error?.message ?? error}`); }
    }
    return fired;
}

async function fireTimer(server: any, entry: any, now: Date) {
    const [instance] = await server.dataStore.findInstances({ id: entry.instanceId }, 'full');
    if (!instance) return;
    const folder = server.configuration?.definitionsPath;
    const sets = rulesOf(folder, instance.name);
    if (!sets.length) return;
    const items = instance.items ?? [];
    const item = entry.itemId ? items.find((i: any) => i.id === entry.itemId) : null;
    const theCase = caseOf(instance, items);
    const task = item ? theCase.tasks.find(t => t.id === item.id) ?? taskOf(item) : null;
    const services = await server.appDelegate?.getServicesProvider?.();
    const scope: Scope = { sets, case: theCase, task, now, directory: directoryOf(server, services), decisionsFolder: folder };
    const outcomes = await fire(scope, { rule: entry.rule, file: entry.file, taskId: entry.itemId, at: new Date(entry.atMs), dueAt: entry.dueAt });
    if (!outcomes.length) return;
    const applied = applyToState(scope, outcomes);
    const log = (o: Outcome, extra?: string) => server.logger?.log?.(`[rules] ${instance.name} ${instance.id}: ${describe(o)}${extra ? ` (${extra})` : ''}`);
    if (task && item && task.status === 'wait') {
        const changes = itemChanges(task, applied);
        if (Object.keys(changes).length || Object.keys(applied.data).length)
            await server.engine.assign({ 'items.id': item.id }, applied.data, changes, 'system');
    }
    for (const o of outcomes.filter(o => o.applied && !applied.outside.includes(o))) log(o);
    for (const o of outcomes.filter(o => !o.applied)) log(o);
    await carryOut(server, server.appDelegate, scope, instance, item, applied.outside, log);
    const timers: Timer[] = [];
    if (task && applied.escalated) timers.push(...timersFor(scope, 'escalated', task));
    if (task && applied.dueChanged) timers.push(...timersFor(scope, 'due', task));
    await keepTimers(server, instance.id, timers);
}

// ---- the engine's events

/** The items whose events the rules' own changes raise: not answered again (no loops). */
const applying = new WeakSet<object>();

async function onTaskEvent(server: any, execution: any, item: any, what: string) {
    const folder = execution?.server?.configuration?.definitionsPath ?? server.configuration?.definitionsPath;
    const sets = rulesOf(folder, execution?.name);
    if (!sets.length) return;
    const instance = execution.instance;
    const items = execution.getItems?.() ?? instance?.items ?? [];
    const theCase = caseOf(instance, items);
    const task = theCase.tasks.find(t => t.id === item.id) ?? taskOf(item);
    if (what === 'created') task.status = 'wait';
    const scope: Scope = { sets, case: theCase, task, now: new Date(), directory: directoryOf(server, execution.servicesProvider), decisionsFolder: folder };
    const outcomes = await handle(scope, { on: 'task', what, task } as RuleEvent);
    const timers: Timer[] = [];
    const element = `user task '${item.node?.name || item.elementId}' (${item.elementId})`;
    const say = (o: Outcome, extra?: string) => execution.decision?.({ seq: item.seq, element, action: describe(o).replace(/ \(.*$/, ''),
        why: [`rule "${o.rule.name}" of ${o.rule.file}`, ...(o.row ? [`row ${o.row}`] : []), ...(o.beatenBy ? [`rule "${o.beatenBy}" won`] : []), ...(o.error ? [o.error] : []), ...(extra ? [extra] : [])] });
    if (outcomes.length) {
        const applied = applyToState(scope, outcomes);
        if (task.status === 'wait') {
            const changes = itemChanges(task, applied);
            const who = applied.assignment;
            for (const [key, value] of Object.entries(changes)) if (!who || !(key in who)) item[key] = value;
            if (who) {
                applying.add(item);
                try { await execution.assignItem(item, who, { rules: outcomes.find(o => o.applied && ['assign', 'offer', 'give', 'escalate', 'takeBack'].includes(o.verb))?.rule.name }); }
                finally { applying.delete(item); }
            }
        }
        if (Object.keys(applied.data).length && instance?.data) Object.assign(instance.data, applied.data);
        for (const o of outcomes.filter(o => !applied.outside.includes(o))) say(o);
        await carryOut(server, execution.appDelegate, scope, instance, item, applied.outside, say);
        if (applied.escalated) timers.push(...timersFor(scope, 'escalated', task));
        if (applied.dueChanged && what !== 'created') timers.push(...timersFor(scope, 'due', task));
    }
    if (what === 'created') timers.push(...timersFor(scope, 'created', task));
    await keepTimers(server, instance?.id, timers);
}

async function onCaseEvent(server: any, execution: any, what: string) {
    const folder = execution?.server?.configuration?.definitionsPath ?? server.configuration?.definitionsPath;
    const sets = rulesOf(folder, execution?.name);
    if (!sets.length) return;
    const instance = execution.instance;
    const items = execution.getItems?.() ?? instance?.items ?? [];
    const scope: Scope = { sets, case: caseOf(instance, items), task: null, now: new Date(), directory: directoryOf(server, execution.servicesProvider), decisionsFolder: folder };
    if (what === 'starts') scope.case.status = 'running';
    const outcomes = await handle(scope, { on: 'case', what } as RuleEvent);
    const say = (o: Outcome, extra?: string) => execution.decision?.({ element: 'the instance', action: describe(o).replace(/ \(.*$/, ''), why: [`rule "${o.rule.name}" of ${o.rule.file}`, ...(extra ? [extra] : [])] });
    if (outcomes.length) {
        const applied = applyToState(scope, outcomes);
        if (Object.keys(applied.data).length && instance?.data) Object.assign(instance.data, applied.data);
        await carryOut(server, execution.appDelegate, scope, instance, null, applied.outside, say);
    }
    if (what === 'starts') await keepTimers(server, instance?.id, timersFor(scope, 'case', null));
}

// ---- the model's checks: its rules file's problems, and the tasks its rules name

const modelCheck: IModelCheck = {
    name: 'rules',
    verifyModel(check, model) {
        const folder = check.folder;
        const name = model?.definition?.name;
        if (!folder || !name) return;
        const [set] = rulesOf(folder, name);
        if (!set || set.file === COMMON) return;
        for (const problem of set.problems)
            check.add(problem.severity, 'rules-problem', `${problem.file ?? set.file}, line ${problem.line}: ${problem.message}`);
        const tasks = new Set<string>();
        for (const node of model.definition.nodes?.values?.() ?? []) { tasks.add(String(node.id).toLowerCase()); if (node.name) tasks.add(String(node.name).toLowerCase()); }
        for (const rule of set.rules) {
            const task = (rule.when as any).task;
            if (task && !tasks.has(String(task).toLowerCase()))
                check.add('warning', 'rules-task-unknown', `${set.file}, rule "${rule.name}": the model has no task "${task}"`);
        }
    },
};

export const rulesAddOn: IAddOn = {
    name: manifest.name,
    register(server) {
        server.registrations.addModelCheck(modelCheck);
        server.listener.subscribe({
            async onEvent({ type, context, details }) {
                const execution = context?.execution ?? context;
                const item = context?.item;
                try {
                    if (type === 'process.start') return await onCaseEvent(server, execution, 'starts');
                    if (type === 'process.end') return await onCaseEvent(server, execution, 'completes');
                    if (!isUserTask(item) || applying.has(item)) return;
                    if (type === 'start') return await onTaskEvent(server, execution, item, 'created');
                    if (type === 'assign' && (details as any)?.by && (details as any)?.changed) {
                        const d = details as any;
                        const claimed = !d.before?.assignee && item.assignee === d.by && !('candidateUsers' in (d.assignment ?? {})) && !('candidateGroups' in (d.assignment ?? {}));
                        if (d.before?.assignee && d.before.assignee !== item.assignee) item.lastAssignee = d.before.assignee;
                        return await onTaskEvent(server, execution, item, claimed ? 'claimed' : !item.assignee && d.before?.assignee ? 'released' : 'reassigned');
                    }
                    if (type === 'end' && !(details as any)?.cancel) return await onTaskEvent(server, execution, item, 'completed');
                    if (type === 'terminated' || (type === 'end' && (details as any)?.cancel)) return await onTaskEvent(server, execution, item, 'cancelled');
                }
                catch (error) {
                    // a rule never stops the case
                    execution?.error?.(`rules (${type}): ${error?.message ?? error}`);
                }
            },
        });
    },
};
