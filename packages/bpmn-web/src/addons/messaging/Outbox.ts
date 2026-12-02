/*
 * The outbox (docs/design/communication-interaction.md §3, §8). A message or signal a model throws that no process receives is
 * noted while its step runs, and written to `wf_outbox` by a trigger of the instance's own save, in the same transaction and database
 * as the instance: the state and the message exist together, or neither does. A dispatcher delivers what is written, through the
 * adapter its route names, retrying with a growing delay, and gives up after OUTBOX_MAX_ATTEMPTS (the entry is then `dead`, kept
 * with its error). Delivery is at least once: the receiver deduplicates on the entry's `key`, sent with each delivery.
 */
import crypto from 'node:crypto';
import { correlationFrom, runWithCorrelation, currentCorrelation } from 'bpmn-server';
import type { IDeliveryAdapter, OutgoingMessage } from 'bpmn-server';
import type { IDocumentTransaction } from 'bpmn-server';

export const OUTBOX_COLLECTION = 'wf_outbox';
export type OutboxStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'dead';

/** One thing to deliver, as kept in `wf_outbox`. */
export interface OutboxEntry {
    id: string;
    /** unique: the same message of the same step is one entry, however often the step runs */
    key: string;
    kind: 'message' | 'signal' | 'notification' | 'call';
    adapter: string;
    target: string;
    payload: any;
    headers?: Record<string, string>;
    status: OutboxStatus;
    attempts: number;
    nextAt: string;
    lastError?: string;
    createdAt: string;
    sentAt?: string;
    instanceId?: string;
    itemId?: string;
    correlationId?: string;
}

/** The store and database name of a server: the engine's own, the one the instances are written to. */
export function storeOf(server: any): { store: any; database: string } {
    const store = server?.documentStore ?? server?.dataStore?.db;
    const database = (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn';
    return { store, database };
}

export const maxAttempts = () => Number(process.env.OUTBOX_MAX_ATTEMPTS) > 0 ? Number(process.env.OUTBOX_MAX_ATTEMPTS) : 8;
export const pollSeconds = () => Number(process.env.OUTBOX_POLL_SECONDS) > 0 ? Number(process.env.OUTBOX_POLL_SECONDS) : 5;
/** The delay before the next attempt: 1 minute, 5, 30, two hours, twelve hours (then every twelve). */
/**
 * How long an entry being sent (or applied, the inbox's) is held by whoever took it: its nextAt moves this far ahead. A
 * server that stops part way (a restart, a crash) leaves it `sending`; once the lease is over it is due again, and its
 * attempt counted, so an entry is never left behind for good (docs/design/communication-interaction.md §4).
 */
export const LEASE_MS = 5 * 60_000;
export const leaseEnd = () => new Date(Date.now() + LEASE_MS).toISOString();
export const backoffMs = (attempts: number) => [1, 5, 30, 120, 720][Math.min(Math.max(attempts, 1), 5) - 1] * 60_000;

/** The entries noted while an execution runs, written by the save trigger of that execution. */
const noted = new WeakMap<object, OutboxEntry[]>();

/** Where a message goes: the application's contract (`messages`), else the connector with an operation of the message's name. */
export async function routeOf(server: any, id: string): Promise<{ adapter: string; target: string } | null> {
    let contract: any = null;
    try { contract = server.appDelegate?.describe?.() ?? null; } catch { contract = null; }
    const said = (Array.isArray(contract?.messages) ? contract.messages : []).find((m: any) => m?.id === id)?.to;
    if (said?.connector) return { adapter: 'connector', target: String(said.connector) };
    if (said?.webhook) return { adapter: 'webhook', target: String(said.webhook) };
    if (said?.queue) return { adapter: 'queue', target: String(said.queue) };
    try {
        for (const connector of await server.connectors.list())
            if ((await server.connectors.operations(connector.id)).some((o: any) => o.operationId === id)) return { adapter: 'connector', target: `${connector.id}/${id}` };
    }
    catch { /* no connectors: no route */ }
    return null;
}

/**
 * Notes a thrown message for the save of its execution (nothing is written now). A message with no route is noted too, as a dead
 * entry with the reason, so a wrong name is seen and not dropped.
 */
export async function noteOutgoing(server: any, message: OutgoingMessage) {
    const item = message.item;
    const execution = item?.token?.execution;
    if (!execution) throw new Error('A message can only be kept for the instance that threw it');
    const route = await routeOf(server, message.id);
    const instanceId = execution.instance?.id;
    const now = new Date().toISOString();
    const entry: OutboxEntry = {
        id: crypto.randomUUID(), key: `${instanceId}:${item.id}:${message.id}`,
        kind: message.kind, adapter: route?.adapter ?? 'none', target: route?.target ?? '',
        payload: { kind: message.kind, id: message.id, data: message.data ?? {}, matchingKey: message.matchingKey ?? {}, instanceId, itemId: item.id, processName: execution.instance?.name },
        status: route ? 'pending' : 'dead', attempts: 0, nextAt: now, createdAt: now, instanceId, itemId: item.id,
        ...(route ? {} : { lastError: `No route for the ${message.kind} '${message.id}': name it in app-contract.json (messages), or give a connector an operation of that name` }),
        ...(currentCorrelation() ? { correlationId: currentCorrelation()!.id } : {}),
    };
    const list = noted.get(execution) ?? [];
    list.push(entry);
    noted.set(execution, list);
}

/** The save trigger: writes what the execution noted, in the save's transaction; an item that failed keeps nothing of it. */
export function outboxTrigger(server: any) {
    return async (tx: IDocumentTransaction, state: any, execution?: any) => {
        const list = execution ? noted.get(execution) : undefined;
        if (!list?.length) return;
        noted.delete(execution);
        const { database } = storeOf(server);
        const failed = new Set((state?.items ?? []).filter((i: any) => i.status === 'error').map((i: any) => i.id));
        const wanted = list.filter(e => !failed.has(e.itemId));
        if (!wanted.length) return;
        // the same message of the same step is one entry: one that is there already (the step run again) is not written twice
        const there = new Set((await tx.find(database, OUTBOX_COLLECTION, { key: { $in: wanted.map(e => e.key) } })).map((e: any) => e.key));
        const fresh = wanted.filter(e => !there.has(e.key));
        if (fresh.length) await tx.insert(database, OUTBOX_COLLECTION, fresh);
    };
}

/** Delivers what is due, one entry at a time, each claimed (the lock port) so that only one server sends it. */
export class Dispatcher {
    private timer: ReturnType<typeof setInterval> | null = null;
    private busy = false;
    readonly counters = { sent: 0, failed: 0, dead: 0 };
    constructor(private readonly server: any) { }

    start() {
        if (this.timer) return;
        this.timer = setInterval(() => { void this.tick(); }, pollSeconds() * 1000);
        this.timer.unref?.();
    }
    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /** One pass over what is due. Not overlapping itself. */
    async tick(limit = 20): Promise<number> {
        if (this.busy || this.server.shuttingDown) return 0;
        this.busy = true;
        let done = 0;
        try {
            const { store, database } = storeOf(this.server);
            const due: OutboxEntry[] = await store.find(database, OUTBOX_COLLECTION,
                // `sending` too: one whose lease is over (its server stopped part way)
                { status: { $in: ['pending', 'failed', 'sending'] }, nextAt: { $lte: new Date().toISOString() } }, null, { nextAt: 1 }, limit);
            for (const entry of due.slice(0, limit)) {
                if (this.server.shuttingDown) break;
                const locker = this.server.dataStore?.locker;
                if (typeof locker?.claim === 'function' && !(await locker.claim(`outbox:${entry.id}`))) continue;
                try { await this.deliver(entry); done++; }
                finally { await locker?.release?.(`claim:outbox:${entry.id}`); }
            }
        }
        catch (error: any) { this.server.logger?.log?.(`[outbox] ${error?.message ?? error}`); }
        finally { this.busy = false; }
        return done;
    }

    /** Delivers one entry: sent, or failed for a later attempt, or dead. */
    async deliver(entry: OutboxEntry) {
        const { store, database } = storeOf(this.server);
        const adapter: IDeliveryAdapter | undefined = this.server.registrations.adapters.get(entry.adapter);
        const attempts = (entry.attempts ?? 0) + 1;
        const keep = (set: Record<string, any>) => store.update(database, OUTBOX_COLLECTION, { id: entry.id }, { $set: set });
        try {
            if (!adapter) throw new Error(`No adapter '${entry.adapter}' to deliver with`);
            await keep({ status: 'sending', attempts, nextAt: leaseEnd() });
            // the delivery continues the trace of the request that made the entry
            const trace = correlationFrom(entry.correlationId ? { 'x-correlation-id': entry.correlationId } : {});
            await runWithCorrelation(trace, () => adapter.deliver({ id: entry.id, key: entry.key, kind: entry.kind, target: entry.target, payload: entry.payload, headers: entry.headers }, { server: this.server }));
            await keep({ status: 'sent', sentAt: new Date().toISOString(), lastError: null });
            this.counters.sent++;
        }
        catch (error: any) {
            const dead = attempts >= maxAttempts() || !adapter;
            await keep({ status: dead ? 'dead' : 'failed', lastError: String(error?.message ?? error).slice(0, 500), nextAt: new Date(Date.now() + backoffMs(attempts)).toISOString() });
            if (dead) this.counters.dead++; else this.counters.failed++;
        }
    }
}

/** Entries for the Messages page and the API: newest first. */
export async function listOutbox(server: any, query: { status?: string; limit?: number } = {}): Promise<OutboxEntry[]> {
    const { store, database } = storeOf(server);
    const where: Record<string, any> = query.status ? { status: query.status } : {};
    const found = await store.find(database, OUTBOX_COLLECTION, where, null, { createdAt: -1 }, query.limit ?? 100);
    return (found ?? []).slice(0, query.limit ?? 100).map(({ _id, ...e }: any) => e);
}

/** Counts by status. */
export async function outboxCounts(server: any): Promise<Record<OutboxStatus, number>> {
    const { store, database } = storeOf(server);
    const counts = { pending: 0, sending: 0, sent: 0, failed: 0, dead: 0 } as Record<OutboxStatus, number>;
    for (const status of Object.keys(counts) as OutboxStatus[])
        counts[status] = await store.count?.(database, OUTBOX_COLLECTION, { status }) ?? (await store.find(database, OUTBOX_COLLECTION, { status })).length;
    return counts;
}

/** Retries a failed or dead entry now. */
export async function retryOutbox(server: any, id: string): Promise<boolean> {
    const { store, database } = storeOf(server);
    return (await store.update(database, OUTBOX_COLLECTION, { id, status: { $in: ['failed', 'dead'] } }, { $set: { status: 'pending', attempts: 0, nextAt: new Date().toISOString() } })) > 0;
}

/** Gives up on an entry: it stays, as dead, with what was said. */
export async function discardOutbox(server: any, id: string, why = 'Discarded'): Promise<boolean> {
    const { store, database } = storeOf(server);
    return (await store.update(database, OUTBOX_COLLECTION, { id, status: { $in: ['pending', 'failed'] } }, { $set: { status: 'dead', lastError: why } })) > 0;
}
