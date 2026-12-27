/*
 * The outbox (docs/design/communication-interaction.md, "In brief"): what an instance's steps send is kept in the instance
 * itself (`instance.outbox`), saved with its state in the same write, so the state and what it sends exist together or not at
 * all, on every store. After the save is committed (the engine call has released the instance), each entry is handed to the
 * handler registered for its kind (registrations.addOutboxHandler); a pass delivers what is still pending (at start-up: what
 * a stop left; later: what failed and is due again). How each entry went is kept apart, in `wf_outbox_status`, written by the
 * outbox only, so it never races the instance's own saves; an entry delivered is taken out of the instance.
 *
 * The engine's own kinds: `message` and `signal`, thrown to other instances (exactly once: the instance that takes one keeps its
 * key, `appliedMessages`). What no model takes goes to the application, its key with it: appDelegate.issueMessage / issueSignal
 * (registrations.outgoing in their place, when an add-on sets one). Other kinds are add-ons': a notification, an item's snapshot.
 */
import crypto from 'node:crypto';
import type { IOutboxEntry } from '../interfaces/DataObjects.js';
import { currentCorrelation, runWithCorrelation } from '../common/correlation.js';

/** How an entry went, by its key: sending (held for its lease), sent, failed (tried again at nextAt), dead (given up), superseded. */
export type OutboxStatus = 'sending' | 'sent' | 'failed' | 'dead' | 'superseded';
export interface IOutboxStatus {
    key: string;
    instanceId: string;
    kind: string;
    status: OutboxStatus;
    attempts: number;
    nextAt: string;
    lastError?: string | null;
    sentAt?: string;
    updatedAt: string;
    /** the request the entry was made in (its correlation id): to find it in the logs */
    correlationId?: string;
}
export const OUTBOX_STATUS = 'wf_outbox_status';

/** What a handler throws to give an entry up at once (no route for it, a receiver that refuses it for good), not tried again. */
export class OutboxGiveUp extends Error {
    constructor(message: string) { super(message); this.name = 'OutboxGiveUp'; }
}

/**
 * Delivers one entry of its kind. Throws to have it tried again later (OutboxGiveUp: not again); answers 'superseded' when there is
 * nothing to send (an item's snapshot older than one sent). At least once: the entry's key is what a receiver deduplicates on.
 */
export type OutboxHandler = (entry: IOutboxEntry, context: { server: any; instanceId: string; attempts: number }) => Promise<void | 'superseded'> | void | 'superseded';

export const maxAttempts = () => Number(process.env.OUTBOX_MAX_ATTEMPTS) > 0 ? Number(process.env.OUTBOX_MAX_ATTEMPTS) : 8;
export const pollSeconds = () => Number(process.env.OUTBOX_POLL_SECONDS) > 0 ? Number(process.env.OUTBOX_POLL_SECONDS) : 5;
/** After a failure: 1 minute, 5, 30, 2 hours, 12 hours. */
export const backoffMs = (attempts: number) => [1, 5, 30, 120, 720][Math.min(Math.max(attempts, 1), 5) - 1] * 60_000;
/** How long an entry being delivered is held: a server that stops part way leaves it `sending`; after this it is due again. */
export const LEASE_MS = 5 * 60_000;

/** An entry as kept in an instance's outbox: its key (made unless given: unique), kind, data, when, the item that made it. */
export function outboxEntry(e: { kind: string; data: any; key?: string; itemId?: string }): IOutboxEntry {
    const correlation = currentCorrelation();
    return { key: e.key ?? `${e.kind}:${crypto.randomUUID()}`, kind: e.kind, data: e.data ?? {}, at: new Date().toISOString(), ...(e.itemId ? { itemId: e.itemId } : {}),
        ...(correlation ? { correlation: { id: correlation.id, traceId: correlation.traceId } } : {}) };
}

/**
 * Adds to a running instance's outbox (in its step): saved with its next save, delivered after it. An entry with the key of one
 * there replaces it (an item's snapshot, the last in the save). Outside a step: engine.appendOutbox.
 */
export function addToOutbox(execution: any, e: { kind: string; data: any; key?: string; itemId?: string }): IOutboxEntry {
    const instance = execution.instance;
    const entry = outboxEntry(e);
    const list: IOutboxEntry[] = (instance.outbox ??= []);
    const at = list.findIndex(x => x.key === entry.key);
    if (at >= 0) list[at] = entry; else list.push(entry);
    return entry;
}

export class Outbox {
    private timer: ReturnType<typeof setInterval> | null = null;
    private busy = false;
    private indexed: Promise<void> | null = null;
    readonly counters = { delivered: 0, failed: 0, dead: 0, superseded: 0, passes: 0 };

    constructor(private server: any) { }

    private get where() {
        const dataStore = this.server.dataStore;
        const store = this.server.documentStore ?? dataStore?.db;
        return { store, db: dataStore?.dbConfiguration?.db ?? 'bpmn', instances: dataStore?.dbConfiguration?.Instance_collection ?? 'wf_instances' };
    }
    private handlerOf(kind: string): OutboxHandler | undefined {
        return this.server.registrations?.outboxHandlers?.get(kind);
    }

    /** Its indexes: the status by key (unique), what is due, and the instances with something in their outbox. */
    install(): Promise<void> {
        this.indexed ??= (async () => {
            const { store, db, instances } = this.where;
            if (typeof store?.createIndex !== 'function') return;
            await store.createIndex(db, OUTBOX_STATUS, { key: 1 }, { unique: true });
            await store.createIndex(db, OUTBOX_STATUS, { status: 1, nextAt: 1 });
            await store.createIndex(db, instances, { 'outbox.key': 1 });
        })().catch(error => { this.indexed = null; throw error; });
        return this.indexed;
    }

    /** How an instance's entries went (wf_outbox_status), newest first: the Playground's record of a case (3.9). */
    async statusOf(instanceId: string): Promise<IOutboxStatus[]> {
        const { store, db } = this.where;
        if (typeof store?.find !== 'function') return [];
        const found = await store.find(db, OUTBOX_STATUS, { instanceId }, null, { updatedAt: -1 }, 200);
        return (found ?? []).slice(0, 200).map(({ _id, ...entry }: any) => entry);
    }

    /** Delivers an instance's entries, one after the other. */
    async deliverAll(instanceId: string, entries: IOutboxEntry[]): Promise<void> {
        for (const entry of entries) await this.deliver(instanceId, entry);
    }

    /**
     * One entry: handed to its kind's handler unless done or held by another delivery; sent (taken out of the instance), failed
     * (tried again later), or dead. Answers how it went; `waiting` when nothing handles its kind (kept, for when something does).
     */
    async deliver(instanceId: string, entry: IOutboxEntry): Promise<OutboxStatus | 'waiting' | 'held'> {
        return (await this.deliverOne(instanceId, entry)).status;
    }
    /** deliver's work; `now`: handed to its handler by this call (not one done before, whose status it found). */
    private async deliverOne(instanceId: string, entry: IOutboxEntry): Promise<{ status: OutboxStatus | 'waiting' | 'held'; now?: boolean }> {
        const handler = this.handlerOf(entry.kind);
        if (!handler) return { status: 'waiting' };
        await this.install();
        const { store, db } = this.where;
        const now = new Date();
        const [known]: IOutboxStatus[] = await store.find(db, OUTBOX_STATUS, { key: entry.key });
        // done: out of its case (a save may have written it back). Given up (dead): kept in its case, for Retry
        if (known && (known.status === 'sent' || known.status === 'superseded')) { await this.takeOut(instanceId, entry.key); return { status: known.status }; }
        if (known?.status === 'dead') return { status: 'dead' };
        if (known && Date.parse(known.nextAt) > now.getTime()) return { status: 'held' };
        // the claim: written when nothing is, or taken over from the status it was seen in (another delivery took it: held)
        const attempts = (known?.attempts ?? 0) + 1;
        const claim: IOutboxStatus = { key: entry.key, instanceId, kind: entry.kind, status: 'sending', attempts, nextAt: new Date(now.getTime() + LEASE_MS).toISOString(), updatedAt: now.toISOString(),
            ...(entry.correlation ? { correlationId: entry.correlation.id } : {}) };
        if (!known) {
            try { await store.insert(db, OUTBOX_STATUS, [claim]); }
            catch { return { status: 'held' }; }
        }
        else if (!(await store.update(db, OUTBOX_STATUS, { key: entry.key, status: known.status, nextAt: known.nextAt }, { $set: claim }))) return { status: 'held' };
        const keep = (set: Partial<IOutboxStatus>) => store.update(db, OUTBOX_STATUS, { key: entry.key }, { $set: { ...set, updatedAt: new Date().toISOString() } });
        try {
            // under the request it was made in (a later pass has none of its own): what the handler sends on carries its trace
            const call = () => handler(entry, { server: this.server, instanceId, attempts });
            const result = entry.correlation && !currentCorrelation()
                ? await runWithCorrelation({ id: entry.correlation.id, traceId: entry.correlation.traceId, spanId: crypto.randomBytes(8).toString('hex'), from: 'header' }, call)
                : await call();
            const status: OutboxStatus = result === 'superseded' ? 'superseded' : 'sent';
            await keep({ status, sentAt: new Date().toISOString(), lastError: null });
            this.counters[status === 'sent' ? 'delivered' : 'superseded']++;
            await this.takeOut(instanceId, entry.key);
            return { status, now: true };
        }
        catch (error: any) {
            const dead = error instanceof OutboxGiveUp || error?.name === 'OutboxGiveUp' || attempts >= maxAttempts();
            await keep({ status: dead ? 'dead' : 'failed', lastError: String(error?.message ?? error).slice(0, 500), nextAt: new Date(Date.now() + backoffMs(attempts)).toISOString() });
            this.counters[dead ? 'dead' : 'failed']++;
            return { status: dead ? 'dead' : 'failed', now: true };
        }
    }

    /** An entry done, out of its instance (precisely: by its key; the instance's next save writing it back is harmless, its status says done). */
    private async takeOut(instanceId: string, key: string) {
        const { store, db, instances } = this.where;
        try { await store.update(db, instances, { id: instanceId }, { $pull: { outbox: { key } } }); }
        catch (error: any) { this.server.logger?.log?.(`outbox: ${key} not taken out of ${instanceId}: ${error?.message ?? error}`); }
    }

    /** The last instance the last pass read, when it read `limit` of them: the next pass goes on after it (by id), then from the start. */
    private after: string | null = null;

    /**
     * What is pending, delivered: the instances with entries in their outbox (what a stop left before delivering it, what failed
     * and is due again), then what add-ons do in the same pass (an inbox). Not overlapping itself. Answers how many it sent.
     * It reads at most `limit` instances, each pass the next ones (by id), so all of them are reached however many hold
     * entries not yet due (a receiver down for hours).
     */
    async pass(limit = 100): Promise<number> {
        if (this.busy || this.server.shuttingDown) return 0;
        this.busy = true;
        let sent = 0;
        try {
            this.counters.passes++;
            const { store, db, instances } = this.where;
            const query = { 'outbox.key': { $exists: true }, ...(this.after ? { id: { $gt: this.after } } : {}) };
            const found: any[] = (await store.find(db, instances, query, { id: 1, outbox: 1 }, { id: 1 }, limit)).slice(0, limit);
            this.after = found.length >= limit ? found[found.length - 1].id : null;
            for (const instance of found)
                for (const entry of instance.outbox ?? []) {
                    if (this.server.shuttingDown) break;
                    const went = await this.deliverOne(instance.id, entry);
                    if (went.now && went.status === 'sent') sent++;
                }
            for (const more of this.server.registrations?.pendingPasses ?? []) {
                try { await more(this.server); }
                catch (error: any) { this.server.logger?.log?.(`outbox pass: ${error?.message ?? error}`); }
            }
        }
        catch (error: any) { this.server.logger?.log?.(`outbox pass: ${error?.message ?? error}`); }
        finally { this.busy = false; }
        return sent;
    }

    /** The pass at start-up (what a stop left), then every OUTBOX_POLL_SECONDS. */
    start() {
        if (this.timer) return;
        void this.pass();
        this.timer = setInterval(() => { void this.pass(); }, pollSeconds() * 1000);
        this.timer.unref?.();
    }
    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    // ---- what the Messages page reads and does

    /** The entries: those pending in instances (no status yet), and those with a status; newest first. */
    async list(query: { status?: string; kind?: string; limit?: number } = {}): Promise<any[]> {
        const { store, db, instances } = this.where;
        const limit = query.limit ?? 100;
        const kind = query.kind ? { kind: query.kind } : {};
        // pending: in an instance's outbox, with no status yet (or one not done: tried and due again)
        const pending: any[] = [];
        if (!query.status || query.status === 'pending')
            for (const instance of await store.find(db, instances, { 'outbox.key': { $exists: true } }, { id: 1, name: 1, outbox: 1 }, null, limit))
                for (const entry of instance.outbox ?? []) {
                    if (query.kind && entry.kind !== query.kind) continue;
                    const [known] = await store.find(db, OUTBOX_STATUS, { key: entry.key });
                    if (!known) pending.push({ key: entry.key, kind: entry.kind, instanceId: instance.id, processName: instance.name,
                        status: this.handlerOf(entry.kind) ? 'pending' : 'waiting', attempts: 0, updatedAt: entry.at, data: entry.data });
                }
        if (query.status === 'pending') return pending.slice(0, limit);
        const statuses: IOutboxStatus[] = await store.find(db, OUTBOX_STATUS, { ...(query.status ? { status: query.status } : {}), ...kind }, null, { updatedAt: -1 }, limit);
        return [...pending, ...statuses].slice(0, limit);
    }
    async counts(): Promise<Record<string, number>> {
        const { store, db } = this.where;
        const counts: Record<string, number> = { pending: (await this.list({ status: 'pending', limit: 10_000 })).length };
        for (const status of ['sending', 'sent', 'failed', 'dead', 'superseded'])
            counts[status] = await store.count?.(db, OUTBOX_STATUS, { status }) ?? (await store.find(db, OUTBOX_STATUS, { status })).length;
        return counts;
    }
    /**
     * A failed or dead entry tried again at the next pass, its attempts from the start. False when it is not failed or dead, or
     * no longer in its case (discarded; or given up before 3.9.3, when a pass took a dead entry out): nothing to send.
     */
    async retry(key: string): Promise<boolean> {
        const { store, db, instances } = this.where;
        const [inCase] = await store.find(db, instances, { 'outbox.key': key }, { id: 1 });
        if (!inCase) return false;
        return (await store.update(db, OUTBOX_STATUS, { key, status: { $in: ['failed', 'dead'] } }, { $set: { status: 'failed', attempts: 0, nextAt: new Date().toISOString(), updatedAt: new Date().toISOString() } })) > 0;
    }
    /** An entry given up for good: not delivered, out of its case (Retry has nothing to send), kept as dead with why. */
    async discard(key: string, why = 'discarded by an administrator'): Promise<boolean> {
        const { store, db } = this.where;
        const [known] = await store.find(db, OUTBOX_STATUS, { key });
        if (known) {
            if (!(await store.update(db, OUTBOX_STATUS, { key, status: { $in: ['failed', 'sending', 'dead'] } }, { $set: { status: 'dead', lastError: why, updatedAt: new Date().toISOString() } }))) return false;
            await this.takeOut(known.instanceId, key);
            return true;
        }
        const [instance] = await store.find(this.where.db, this.where.instances, { 'outbox.key': key }, { id: 1, outbox: 1 });
        const entry = instance?.outbox?.find((e: IOutboxEntry) => e.key === key);
        if (!entry) return false;
        await store.insert(db, OUTBOX_STATUS, [{ key, instanceId: instance.id, kind: entry.kind, status: 'dead', attempts: 0, nextAt: new Date().toISOString(), lastError: why, updatedAt: new Date().toISOString() }]);
        await this.takeOut(instance.id, key);
        return true;
    }
}

// ---- the engine's kinds: a message, a signal, to other instances

/** Who threw it, as the receiver's Rationale names it (the thrower's instance and element). */
export function throwerFrom(execution: any, item: any) {
    const caseId = execution.instance?.data?.caseId;
    return { instanceId: execution.id, name: `${execution.instance?.name ?? '?'}${caseId != null && caseId !== '' ? ' #' + caseId : ''}`, elementId: item?.elementId, elementName: item?.node?.name, seq: item?.seq };
}

/** The thrower's Rationale, after its save: its row, as a throw in its step writes it (what it reached). */
async function said(server: any, thrower: any, action: string, matchingKey: any) {
    if (!thrower?.instanceId || !action) return;
    const element = thrower.elementName ? `'${thrower.elementName}' (${thrower.elementId})` : String(thrower.elementId ?? '');
    const why = [matchingKey && Object.keys(matchingKey).length ? `its matching key: ${JSON.stringify(matchingKey)}` : 'no matching key'];
    try { await server.engine.appendDecisions(thrower.instanceId, [{ seq: thrower.seq, element, action, why }]); }
    catch { /* the Rationale is best effort: the message went */ }
}

export const messageHandler: OutboxHandler = async (entry, { server }) => {
    const { messageId, data, matchingKey, thrower } = entry.data ?? {};
    // delivered again (after a crash): the instance that took it has its key
    if ((await server.dataStore.findInstances({ appliedMessages: entry.key }, 'summary')).length) return;
    let row = '';
    const reached = await server.engine.throwMessage(messageId, data ?? {}, matchingKey ?? {}, null, { messageKey: entry.key, thrower, said: (action: string) => { row = action; } });
    if (!reached?.instance) {
        // no model takes it: the application's to deal with (its key: a repeat is recognised; throwing tries it again later)
        const outgoing = server.registrations?.outgoing;
        if (outgoing) await outgoing({ kind: 'message', id: messageId, data, matchingKey, key: entry.key, thrower });
        else await server.appDelegate.issueMessage(messageId, data, { key: entry.key, matchingKey, thrower });
    }
    await said(server, thrower, row, matchingKey);
};

export const signalHandler: OutboxHandler = async (entry, { server }) => {
    const { signalId, data, matchingKey, thrower } = entry.data ?? {};
    let row = '';
    const reached = await server.engine.throwSignal(signalId, data ?? {}, matchingKey ?? {}, null, { messageKey: entry.key, excludeInstanceId: thrower?.instanceId, thrower, said: (action: string) => { row = action; } });
    if (!(Array.isArray(reached) && reached.length)) {
        const outgoing = server.registrations?.outgoing;
        if (outgoing) await outgoing({ kind: 'signal', id: signalId, data, matchingKey, key: entry.key, thrower });
        else await server.appDelegate.issueSignal(signalId, data, { key: entry.key, matchingKey, thrower });
    }
    await said(server, thrower, row, matchingKey);
};
