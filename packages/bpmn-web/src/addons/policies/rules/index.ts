/**
 * The rules of the Policies add-on (docs/design/work-rules-syntax.md): the policies a task or a process attaches
 * (`owf:policy`, policies/<Name>.rules) and common.rules answer the engine's events, the times they wait for and the
 * steps that hang. It depends on the engine only: it hears the events (listener), changes a task through the engine
 * (Execution.assignItem as the task starts, engine.assign later), keeps the times it waits for in the store
 * (`wf_rule_timers`: always for an item, the events that cancel each, the actions it will carry out), and tells people
 * through the application (appDelegate.notify), keeping each message in `wf_notifications`. Every decision, every timer
 * set, fired or cancelled, is written to the case's Rationale with its policy, its rule and why.
 *
 * With no policy attached (and no common.rules), it does nothing. Requests (allow, deny) are requests.ts's.
 */
import crypto from 'node:crypto';
import type { IAddOn, IAddOnManifest, IModelCheck } from 'bpmn-server';
import { addToOutbox } from 'bpmn-server';
import { notificationHandler } from '../notification/NotificationPolicy.js';
import { applyToState, describe, actionOf, whenText, fire, handle, timersFor, timerText, CASE_ENDS, type Applied, type Outcome, type RuleEvent, type Timer } from './runner.js';
import { fillAsync, type Scope, type TaskState } from './evaluate.js';
import {
    attachedOf, attachedOfInstance, appendRationale, caseOf, directoryOf, elementText, isStartEvent, isUserTask, policiesOf, policySet, setsFor,
    policyStateOf, storeOf, taskOf, POLICY_POOL, type RationaleEntry,
} from './policies.js';

export * from './language.js';
export * from './time.js';
export { handle, fire, timersFor, applyToState, describe, actionOf, whenText, answerRequest, actionTexts, timerText, CASE_ENDS } from './runner.js';
export type { Outcome, RuleEvent, Timer, Applied, RequestAnswer } from './runner.js';
export * from './evaluate.js';
export * from './testing.js';
export * from './policies.js';
export * from './requests.js';
export * from './notation.js';
export * from './vocabulary.js';
export * from './complete.js';
export * from './compiled.js';

// part of the Policies add-on (../addon.json): its own manifest kept for what named it before 3.8
const manifest = { name: 'rules', title: 'Work Rules', brief: 'What happens to work, in plain English.', description: 'The rules of the Policies add-on.', docs: 'add-ons/policies/', attributes: ['owf:policy'], settings: [] };
/** @deprecated the Policies add-on's manifest (policiesManifest) */
export const rulesManifest = manifest as IAddOnManifest;

export const RULES_TIMERS = 'wf_rule_timers';
/** The steps the rules were told are hung: each said once. */
export const RULES_HUNG = 'wf_rule_hung';
const NOTIFICATIONS = 'wf_notifications';

// ---- carrying out what is outside the case's state

const isTest = (instance: any) => String(instance?.id ?? '').startsWith('test-');
const delivers = (instance: any) => String(process.env.NOTIFICATIONS ?? '').toLowerCase() !== 'record' && !isTest(instance);

type Say = (entry: { action: string; why: string[] }) => void;

/** An outcome, for the Rationale: what it came to, by which policy and rule, and why. */
export function outcomeEntry(o: Outcome, extra?: string): { action: string; why: string[] } {
    return {
        action: actionOf(o),
        why: [`policy ${String(o.rule.file).replace(/\.rules$/i, '')}, rule "${o.rule.name}"${o.row ? `, row ${o.row}` : ''}${o.decision ? ` of decision ${o.decision}` : ''}`,
            ...(o.why ?? []), ...(o.beatenBy ? [`rule "${o.beatenBy}" won`] : []), ...(o.error ? [o.error] : []), ...(extra ? [extra] : [])],
    };
}

/** Telling and reminding: delivered by the application, kept in wf_notifications; the rest said in the Rationale. */
async function carryOut(server: any, appDelegate: any, scope: Scope, instance: any, item: any, outcomes: Outcome[], say: Say, execution?: any) {
    for (const o of outcomes) {
        if (o.verb !== 'tell' && o.verb !== 'remind') { say(outcomeEntry(o, o.verb === 'other' ? 'understood; not carried out yet' : undefined)); continue; }
        const message = await fillAsync(o.message ?? '', scope);
        const notification: any = {
            id: `r-${crypto.randomUUID()}`, createdAt: new Date(), instanceId: instance?.id, instanceName: instance?.name,
            itemId: item?.id, elementId: item?.elementId, event: o.verb === 'remind' ? 'reminder' : 'rules', policy: o.rule.file, rule: o.rule.name,
            to: [...o.who!.users, ...o.who!.groups], subject: message.split('\n')[0], message, channel: o.channel, status: 'recorded', test: isTest(instance),
        };
        // kept in the case's outbox (engine/Outbox.ts) and delivered after its save: in its step, with the step's save; outside
        // one (a timer, a stuck case), added under its lock. The outbox's notification handler tells the application.
        const entry = { kind: 'notification', key: `notification:${notification.id}`, itemId: item?.id, data: notification };
        let kept = true;
        if (execution?.instance) addToOutbox(execution, entry);
        else if (instance?.id) {
            try { kept = await server.engine.appendOutbox(instance.id, [entry]); }
            catch (error) { kept = false; notification.error = `not kept: ${error?.message ?? error}`; }
        }
        else kept = false;
        say(outcomeEntry(o, kept ? (delivers(instance) ? 'sent after the case is saved' : 'kept, not delivered') : notification.error ?? 'not kept: no case'));
    }
}

/**
 * What the task's state became, as the item's fields: who, the due date, priority, follow-up (the engine's fields); its
 * escalations, who had it before and late in its vars (`vars.policy`), which the engine keeps with the item.
 */
function itemChanges(task: TaskState, applied: Applied, item: any): Record<string, any> {
    const changes: Record<string, any> = { ...(applied.assignment ?? {}) };
    if (applied.dueChanged) changes.dueDate = task.dueDate;
    for (const field of ['priority', 'followUpDate'] as const)
        if (task[field] !== undefined && task[field] !== null && task[field] !== item?.[field]) changes[field] = task[field];
    const kept = { escalations: task.escalations || undefined, escalatedAt: task.escalatedAt ?? undefined, lastAssignee: task.lastAssignee ?? undefined, late: task.late || undefined };
    const before = policyStateOf(item);
    if (Object.entries(kept).some(([k, v]) => v !== undefined && String(v) !== String((before as any)[k])))
        changes.vars = { ...(item?.vars ?? {}), policy: { ...before, ...Object.fromEntries(Object.entries(kept).filter(([, v]) => v !== undefined)) } };
    return changes;
}

// ---- the timers: kept, cancelled, fired

const iso = (d: Date) => new Date(d).toISOString().replace(/:00\.000Z$/, 'Z');

/** Timers kept, each said in the Rationale: when it fires, and what cancels it. */
async function keepTimers(server: any, timers: Timer[], say?: Say) {
    if (!timers.length) return;
    const { store, database } = storeOf(server);
    if (typeof store?.insert !== 'function') return;
    await store.insert(database, RULES_TIMERS, timers.map(t => ({ id: crypto.randomUUID(), ...t, timeDue: new Date(t.timeDue) })));
    for (const t of timers)
        say?.({ action: `timer set: ${whenText(t.timeDue)}`, why: [timerText(t), ...(t.basis ? [t.basis] : []), `cancelled by ${t.cancelEvent.join(', ')}`, `then: ${t.action.join('; ')}`] });
    startPolling(server);
}

/** The pending timers (of these items): what a test and the administrator read. */
export async function pendingTimers(server: any, itemIds?: string[]): Promise<(Timer & { id: string })[]> {
    const { store, database } = storeOf(server);
    if (typeof store?.find !== 'function') return [];
    const all = await store.find(database, RULES_TIMERS, {});
    return all.filter((t: any) => !itemIds || itemIds.includes(t.itemId)).map((t: any) => ({ ...t, timeDue: new Date(t.timeDue) }));
}

/**
 * An event happened to these items: their timers whose `cancelEvent` holds it are deleted, each said in the Rationale.
 * A case's end (`case.*`) deletes every timer of its items.
 */
export async function cancelTimers(server: any, itemIds: string[], event: string, say?: Say): Promise<number> {
    if (!itemIds.length) return 0;
    const { store } = storeOf(server);
    if (typeof store?.remove !== 'function') return 0;
    const ending = event.startsWith('case.');
    const matching = (await pendingTimers(server, itemIds)).filter(t => ending || (t.cancelEvent ?? []).includes(event));
    let removed = 0;
    for (const t of matching) {
        const { deletedCount } = await store.remove(storeOf(server).database, RULES_TIMERS, { id: t.id });
        if (!deletedCount) continue;
        removed++;
        say?.({ action: `timer cancelled: ${event}`, why: [timerText(t), `cancelled by ${event}`] });
    }
    return removed;
}

const polling = new WeakMap<object, ReturnType<typeof setInterval>>();

function startPolling(server: any) {
    if (polling.has(server)) return;
    const seconds = Math.max(1, Number(process.env.RULES_POLL_SECONDS) || 60);
    // said, not thrown: the engine's logger.error throws, and a poll's failure is no one's to catch
    const said = (error: any) => { try { server.logger?.log?.(`[policies] ${error?.message ?? error}`); } catch { /* the log is best effort */ } };
    const timer = setInterval(() => {
        void pollTimers(server).catch(said);
        void pollHung(server).catch(said);
    }, seconds * 1000);
    timer.unref?.();
    polling.set(server, timer);
}

/** Stops a server's timer pass (its shutdown). */
export function stopRulesTimers(server: any) {
    const timer = polling.get(server);
    if (timer) clearInterval(timer);
    polling.delete(server);
}

/** The timers whose time has come: each taken once (deleted first: another server finds it gone), and fired. */
export async function pollTimers(server: any, now: Date = new Date()): Promise<number> {
    const { store, database } = storeOf(server);
    if (typeof store?.remove !== 'function') return 0;
    const due = (await pendingTimers(server)).filter(t => t.timeDue.getTime() <= now.getTime()).sort((a, b) => a.timeDue.getTime() - b.timeDue.getTime());
    let fired = 0;
    for (const entry of due) {
        const { deletedCount } = await store.remove(database, RULES_TIMERS, { id: entry.id });
        if (!deletedCount) continue;
        fired++;
        try { await fireTimer(server, entry, now); }
        catch (error) { server.logger?.error?.(`[policies] timer ${timerText(entry)} for item ${entry.itemId}: ${error?.message ?? error}`); }
    }
    return fired;
}

/** The items whose events the rules' own changes raise: not answered again (no loops). */
const applying = new Set<string>();

async function fireTimer(server: any, entry: Timer, now: Date) {
    const found = await server.dataStore.findItems({ 'items.id': entry.itemId });
    const stored = found.find((i: any) => i.id === entry.itemId);
    if (!stored) return;                    // its case is gone: so is the timer
    const [instance] = await server.dataStore.findInstances({ id: stored.instanceId }, 'full');
    if (!instance) return;
    const folder = server.configuration?.definitionsPath;
    const items = instance.items ?? [];
    const item = items.find((i: any) => i.id === entry.itemId) ?? stored;
    const element = elementText(item);
    const entries: RationaleEntry[] = [];
    const say: Say = e => entries.push({ seq: item.seq, element, ...e });
    const set = policySet(folder, entry.policyId);
    const sets = set ? setsFor(folder, [entry.policyId]) : [];
    const theCase = caseOf(instance, items);
    const task = isUserTask(item) ? theCase.tasks.find(t => t.id === item.id) ?? taskOf(item) : null;
    const services = await server.appDelegate?.getServicesProvider?.();
    const scope: Scope = { sets, case: theCase, task, now, directory: directoryOf(server, services, instance), decisionsFolder: folder };
    const result = set ? await fire(scope, entry) : { stale: `there is no policy ${entry.policyId} (${POLICY_POOL}/${entry.policyId}.rules)` };
    if ('stale' in result) {
        say({ action: `timer dropped: ${whenText(entry.timeDue)}`, why: [timerText(entry), result.stale] });
        return void await appendRationale(server, instance.id, entries);
    }
    say({ action: `timer fired: ${whenText(entry.timeDue)}`, why: [timerText(entry), ...(result.length ? [] : ['its conditions do not hold: nothing done'])] });
    const applied = applyToState(scope, result);
    if (task && task.status === 'wait') {
        const changes = itemChanges(task, applied, item);
        if (Object.keys(changes).length || Object.keys(applied.data).length) {
            applying.add(item.id);
            try { await server.engine.assign({ 'items.id': item.id }, applied.data, changes, 'system'); }
            finally { applying.delete(item.id); }
        }
    }
    for (const o of result.filter(o => !applied.outside.includes(o))) say(outcomeEntry(o));
    await carryOut(server, server.appDelegate, scope, instance, item, applied.outside, say);
    // what the timer changed sets new times: an escalation's, a moved due date's, the next time of the calendar
    const timers: Timer[] = [];
    if (task && applied.escalated) { await cancelTimers(server, [item.id], 'task.escalated', say); timers.push(...timersFor(scope, 'escalated', task)); }
    if (task && applied.dueChanged) { await cancelTimers(server, [item.id], 'task.dueChanged', say); timers.push(...timersFor(scope, 'due', task)); }
    const rule = sets.flatMap(s => s.rules).find(r => r.name === entry.ruleId && r.file === entry.policyId);
    if (task && rule?.when.on === 'time' && rule.when.kind === 'schedule' && task.status === 'wait') timers.push(...timersFor(scope, 'schedule', task, item.id, rule));
    await keepTimers(server, timers, say);
    await appendRationale(server, instance.id, entries);
}

// ---- steps that hang: what the administrator's page shows (an item started and never finished)

/**
 * The steps started more than HUNG_AFTER_MINUTES (10) ago and still in status `start`: each said once to the rules of its
 * case's process (`When the case is hung`), and in its Rationale.
 */
export async function pollHung(server: any, now: Date = new Date()): Promise<number> {
    const minutes = Math.max(0, Number(process.env.HUNG_AFTER_MINUTES ?? 10));
    const { store, database } = storeOf(server);
    if (typeof store?.find !== 'function' || !server?.dataStore?.findItems) return 0;
    const started = (await server.dataStore.findItems({ 'items.status': 'start' })).filter((i: any) => i.status === 'start'
        && new Date(i.startedAt ?? now).getTime() <= now.getTime() - minutes * 60_000);
    let told = 0;
    for (const stuck of started) {
        if ((await store.find(database, RULES_HUNG, { itemId: stuck.id })).length) continue;
        await store.insert(database, RULES_HUNG, [{ id: crypto.randomUUID(), itemId: stuck.id, instanceId: stuck.instanceId, at: now }]);
        told++;
        const [instance] = await server.dataStore.findInstances({ id: stuck.instanceId }, 'full');
        if (!instance) continue;
        const folder = server.configuration?.definitionsPath;
        const sets = setsFor(folder, attachedOfInstance(folder, instance, stuck.elementId).process);
        const entries: RationaleEntry[] = [];
        const say: Say = e => entries.push({ seq: stuck.seq, element: elementText(stuck), ...e });
        say({ action: 'hung', why: [`started ${iso(new Date(stuck.startedAt))} and not finished (status start) after ${minutes} minutes`] });
        if (sets.length) {
            const services = await server.appDelegate?.getServicesProvider?.();
            const scope: Scope = { sets, case: caseOf(instance, instance.items ?? []), task: null, now, directory: directoryOf(server, services, instance), decisionsFolder: folder };
            scope.case.data = { ...scope.case.data, hungStep: stuck.elementId };
            const outcomes = await handle(scope, { on: 'case', what: 'stuck' });
            const applied = applyToState(scope, outcomes);
            await carryOut(server, server.appDelegate, scope, instance, stuck, applied.outside, say);
        }
        await appendRationale(server, instance.id, entries);
    }
    return told;
}

// ---- the engine's events

async function onTaskEvent(server: any, execution: any, item: any, what: string) {
    const element = elementText(item);
    const say: Say = e => execution.decision?.({ seq: item.seq, element, ...e });
    // the event ends the timers that wait for it not to happen
    if (what !== 'created') await cancelTimers(server, [item.id], `task.${what}`, say);
    const folder = execution?.server?.configuration?.definitionsPath ?? server.configuration?.definitionsPath;
    const attached = attachedOf(execution, item);
    const sets = setsFor(folder, [...attached.task, ...attached.process]);
    if (!sets.length) return;
    const instance = execution.instance;
    const items = execution.getItems?.() ?? instance?.items ?? [];
    const theCase = caseOf(instance, items);
    const task = theCase.tasks.find(t => t.id === item.id) ?? taskOf(item);
    if (what === 'created') task.status = 'wait';
    const scope: Scope = { sets, case: theCase, task, now: new Date(), directory: directoryOf(server, execution.servicesProvider, execution.instance), decisionsFolder: folder };
    const outcomes = await handle(scope, { on: 'task', what, task } as RuleEvent);
    const timers: Timer[] = [];
    if (outcomes.length) {
        const applied = applyToState(scope, outcomes);
        if (task.status === 'wait') {
            const changes = itemChanges(task, applied, item);
            const who = applied.assignment;
            for (const [key, value] of Object.entries(changes)) if (!who || !(key in who)) item[key] = value;
            if (who) {
                applying.add(item.id);
                const by = outcomes.find(o => o.applied && ['assign', 'offer', 'give', 'escalate', 'takeBack'].includes(o.verb));
                try { await execution.assignItem(item, who, { rules: by?.rule.name, policy: by?.rule.file, rule: by?.rule.name }); }
                finally { applying.delete(item.id); }
            }
        }
        if (Object.keys(applied.data).length && instance?.data) Object.assign(instance.data, applied.data);
        for (const o of outcomes.filter(o => !applied.outside.includes(o))) say(outcomeEntry(o));
        await carryOut(server, execution.appDelegate, scope, instance, item, applied.outside, say, execution);
        if (applied.escalated) { await cancelTimers(server, [item.id], 'task.escalated', say); timers.push(...timersFor(scope, 'escalated', task)); }
        if (applied.dueChanged && what !== 'created') { await cancelTimers(server, [item.id], 'task.dueChanged', say); timers.push(...timersFor(scope, 'due', task)); }
    }
    if (what === 'created') timers.push(...timersFor(scope, 'created', task));
    timers.push(...timersFor(scope, `event:${what}`, task));
    await keepTimers(server, timers, say);
}

async function onCaseEvent(server: any, execution: any, what: 'starts' | 'completes' | 'cancelled' | 'fails') {
    const instance = execution.instance;
    const items = execution.getItems?.() ?? instance?.items ?? [];
    const say: Say = e => execution.decision?.({ element: 'the instance', ...e });
    // the case's end ends every timer of its items
    if (what === 'completes' || what === 'cancelled')
        await cancelTimers(server, items.map((i: any) => i.id).filter(Boolean), what === 'completes' ? 'case.ended' : 'case.cancelled', say);
    const folder = execution?.server?.configuration?.definitionsPath ?? server.configuration?.definitionsPath;
    const sets = setsFor(folder, attachedOf(execution).process);
    if (!sets.length) return;
    const scope: Scope = { sets, case: caseOf(instance, items), task: null, now: new Date(), directory: directoryOf(server, execution.servicesProvider, execution.instance), decisionsFolder: folder };
    if (what === 'starts') scope.case.status = 'running';
    const outcomes = await handle(scope, { on: 'case', what } as RuleEvent);
    if (outcomes.length) {
        const applied = applyToState(scope, outcomes);
        if (Object.keys(applied.data).length && instance?.data) Object.assign(instance.data, applied.data);
        await carryOut(server, execution.appDelegate, scope, instance, null, applied.outside, say, execution);
    }
}

/** A case's times are its start item's: set as its start event starts (at process.start it has no item yet). */
async function onStartItem(server: any, execution: any, item: any) {
    const folder = execution?.server?.configuration?.definitionsPath ?? server.configuration?.definitionsPath;
    const sets = setsFor(folder, attachedOf(execution).process);
    if (!sets.length) return;
    const instance = execution.instance;
    const items = execution.getItems?.() ?? instance?.items ?? [];
    const scope: Scope = { sets, case: caseOf(instance, items), task: null, now: new Date(), directory: directoryOf(server, execution.servicesProvider, execution.instance), decisionsFolder: folder };
    scope.case.status = 'running';
    const say: Say = e => execution.decision?.({ seq: item.seq, element: elementText(item), ...e });
    await keepTimers(server, timersFor(scope, 'case', null, item.id), say);
}

// ---- the model's checks: the policies it attaches, and their problems

const modelCheck: IModelCheck = {
    name: 'policies',
    verifyModel(check, model) {
        const folder = check.folder;
        const definition = model?.definition;
        if (!folder || !definition) return;
        const named = new Map<string, any>();
        for (const proc of definition.processes?.values?.() ?? []) for (const name of policiesOf(proc.def ?? proc)) if (!named.has(name)) named.set(name, proc.def ?? proc);
        for (const node of definition.nodes?.values?.() ?? []) for (const name of policiesOf(node.def)) if (!named.has(name)) named.set(name, node.def);
        for (const [name, def] of named) {
            const set = policySet(folder, name);
            if (!set) { check.add('error', 'policy-unknown', `owf:policy '${name}': there is no ${POLICY_POOL}/${name}.rules in the models folder.`, def); continue; }
            for (const problem of set.problems)
                check.add(problem.severity, 'rules-problem', `${POLICY_POOL}/${name}.rules, line ${problem.line}: ${problem.message}`, def);
        }
    },
};

export const rulesAddOn: IAddOn = {
    name: manifest.name,
    register(server) {
        server.registrations.addModelCheck(modelCheck);
        // notifications are kept in the case's outbox: this delivers them (the application's notify)
        server.registrations.addOutboxHandler?.('notification', notificationHandler);
        // the timer pass ends with its server: it would go on, every minute, against a store that is closed
        server.registrations.addShutdown?.((s: any) => stopRulesTimers(s));
        startPolling(server);
        server.listener.subscribe({
            async onEvent({ type, context, details }) {
                const execution = context?.execution ?? context;
                const item = context?.item;
                try {
                    if (type === 'process.start') return await onCaseEvent(server, execution, 'starts');
                    if (type === 'process.end') return await onCaseEvent(server, execution, 'completes');
                    if (type === 'process.terminated') return await onCaseEvent(server, execution, 'cancelled');
                    if (type === 'process.error' || type === 'process.exception') return await onCaseEvent(server, execution, 'fails');
                    if (type === 'start' && isStartEvent(item) && !execution?.getItems?.().some((i: any) => i !== item && isStartEvent(i)))
                        return await onStartItem(server, execution, item);
                    if (!isUserTask(item) || applying.has(item.id)) return;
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
                    execution?.error?.(`policies (${type}): ${error?.message ?? error}`);
                }
            },
        });
    },
};

/** Every timer's item cancelled when its case is deleted: what the store's delete asks (the case is gone). */
export async function caseDeleted(server: any, instance: any) {
    const ids = (instance?.items ?? []).map((i: any) => i.id).filter(Boolean);
    await cancelTimers(server, ids, 'case.deleted');
}

