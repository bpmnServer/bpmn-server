/*
 * The inbox (docs/design/communication-interaction.md §4). What comes in from outside (a webhook, a queue's consumer) is kept in
 * `wf_inbox` first: a second delivery of the same message (its source and its own id) is recognised and not run again. A processor
 * then makes the engine call as the system (or as the person the message is for), and the entry is marked done in the **same
 * transaction as the instance the call changed**, so a message is applied once and is shown applied. A message that arrives
 * before its receiver is waiting is tried again for INBOX_RACE_MINUTES, then given up.
 */
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { DuplicateKeyError } from 'bpmn-server';
import type { IDocumentTransaction } from 'bpmn-server';
import type { IncomingMessage, IncomingReceipt } from 'bpmn-server';
import { correlationFrom, runWithCorrelation } from 'bpmn-server';
import { backoffMs, leaseEnd, maxAttempts, pollSeconds, storeOf } from './Outbox.js';

export const INBOX_COLLECTION = 'wf_inbox';
export type InboxStatus = 'received' | 'processing' | 'done' | 'failed' | 'dead';

export interface InboxEntry {
    id: string;
    /** unique: `<source>|<externalId>`, or the entry's own id when the sender gave none (no duplicate check then) */
    dedupe: string;
    source: string;
    externalId?: string;
    type: IncomingMessage['type'];
    target: string;
    payload?: any;
    matchingKey?: any;
    instanceId?: string;
    actsAs?: { userName: string; groups?: string[] };
    status: InboxStatus;
    attempts: number;
    nextAt: string;
    lastError?: string;
    result?: any;
    correlationId?: string;
    receivedAt: string;
    processedAt?: string;
}

export const raceMinutes = () => Number(process.env.INBOX_RACE_MINUTES) > 0 ? Number(process.env.INBOX_RACE_MINUTES) : 10;

/** The entry being applied by the processor: the save trigger of what its call changes marks it done in that save's transaction. */
const applying = new AsyncLocalStorage<{ id: string }>();

/** Keeps what came in; answers that it was taken (a second delivery of one already kept: taken, not kept again). */
export function receiver(server: any) {
    return async (message: IncomingMessage): Promise<IncomingReceipt> => {
        const { store, database } = storeOf(server);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const entry: InboxEntry = {
            id, dedupe: message.externalId ? `${message.source}|${message.externalId}` : `inbox:${id}`,
            source: message.source, ...(message.externalId ? { externalId: message.externalId } : {}), type: message.type, target: message.target,
            payload: message.payload ?? {}, matchingKey: message.matchingKey ?? {}, ...(message.instanceId ? { instanceId: message.instanceId } : {}),
            ...(message.actsAs ? { actsAs: message.actsAs } : {}), status: 'received', attempts: 0, nextAt: now, receivedAt: now,
            ...(message.correlationId ? { correlationId: message.correlationId } : {}),
        };
        try { await store.insert(database, INBOX_COLLECTION, [entry]); }
        catch (error) {
            if (DuplicateKeyError.is(error)) return { accepted: true, deferred: true, duplicate: true };
            throw error;
        }
        return { accepted: true, deferred: true, id };
    };
}

/** The save trigger: an entry being applied is marked done in the transaction of the instance its call saved. */
export function inboxTrigger(server: any) {
    return async (tx: IDocumentTransaction, state: any) => {
        const current = applying.getStore();
        if (!current) return;
        const { database } = storeOf(server);
        await tx.update(database, INBOX_COLLECTION, { id: current.id }, { $set: { status: 'done', processedAt: new Date().toISOString(), lastError: null, result: { instanceId: state?.id } } });
    };
}

/** Applies what is kept, one entry at a time, each claimed so that only one server applies it. */
export class InboxProcessor {
    private timer: ReturnType<typeof setInterval> | null = null;
    private busy = false;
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

    async tick(limit = 20): Promise<number> {
        if (this.busy || this.server.shuttingDown) return 0;
        this.busy = true;
        let done = 0;
        try {
            const { store, database } = storeOf(this.server);
            const due: InboxEntry[] = await store.find(database, INBOX_COLLECTION,
                // `processing` too: one whose lease is over (its server stopped part way; Outbox.ts LEASE_MS)
                { status: { $in: ['received', 'failed', 'processing'] }, nextAt: { $lte: new Date().toISOString() } }, null, { nextAt: 1 }, limit);
            for (const entry of due.slice(0, limit)) {
                if (this.server.shuttingDown) break;
                const locker = this.server.dataStore?.locker;
                if (typeof locker?.claim === 'function' && !(await locker.claim(`inbox:${entry.id}`))) continue;
                try { await this.apply(entry); done++; }
                finally { await locker?.release?.(`claim:inbox:${entry.id}`); }
            }
        }
        catch (error: any) { this.server.logger?.log?.(`[inbox] ${error?.message ?? error}`); }
        finally { this.busy = false; }
        return done;
    }

    /** The engine call for an entry, as the person it is for, or the system. */
    private async call(entry: InboxEntry): Promise<boolean> {
        const engine = this.server.engine;
        const user = entry.actsAs?.userName ?? null;
        switch (entry.type) {
            case 'message': { const r: any = await engine.throwMessage(entry.target, entry.payload ?? {}, entry.matchingKey ?? {}); return !!(r && (r.instance || r.id)); }
            case 'signal': { const r: any = await engine.throwSignal(entry.target, entry.payload ?? {}, entry.matchingKey ?? {}); return Array.isArray(r) ? r.length > 0 : !!r; }
            case 'start': await engine.start(entry.target, entry.payload ?? {}, null, user); return true;
            case 'complete': await engine.invoke({ id: entry.instanceId, 'items.id': entry.target }, entry.payload ?? {}, user); return true;
            case 'event': await engine.startEvent(entry.instanceId, entry.target, entry.payload ?? {}, user); return true;
        }
        throw new Error(`An inbox entry of type '${entry.type}' is not one the engine takes`);
    }

    async apply(entry: InboxEntry) {
        const { store, database } = storeOf(this.server);
        const attempts = (entry.attempts ?? 0) + 1;
        const keep = (set: Record<string, any>) => store.update(database, INBOX_COLLECTION, { id: entry.id }, { $set: set });
        try {
            await keep({ status: 'processing', attempts, nextAt: leaseEnd() });
            const trace = correlationFrom(entry.correlationId ? { 'x-correlation-id': entry.correlationId } : {});
            const accepted = await runWithCorrelation(trace, () => applying.run({ id: entry.id }, () => this.call(entry)));
            if (accepted) {
                // done already when the call saved an instance (its transaction marked it); else here
                const [now] = await store.find(database, INBOX_COLLECTION, { id: entry.id });
                if (now?.status !== 'done') await keep({ status: 'done', processedAt: new Date().toISOString(), lastError: null });
                return;
            }
            // nobody is waiting for it (yet): it may be early, so it is tried again for a while
            const early = Date.now() - Date.parse(entry.receivedAt) < raceMinutes() * 60_000;
            await keep(early ? { status: 'failed', lastError: 'No process is waiting for it yet', nextAt: new Date(Date.now() + Math.min(backoffMs(1), 30_000)).toISOString() }
                : { status: 'dead', lastError: `No process was waiting for it within ${raceMinutes()} minutes` });
        }
        catch (error: any) {
            const dead = attempts >= maxAttempts();
            await keep({ status: dead ? 'dead' : 'failed', lastError: String(error?.message ?? error).slice(0, 500), nextAt: new Date(Date.now() + backoffMs(attempts)).toISOString() });
        }
    }
}

/** Entries for the Messages page and the API: newest first. */
export async function listInbox(server: any, query: { status?: string; limit?: number } = {}): Promise<InboxEntry[]> {
    const { store, database } = storeOf(server);
    const found = await store.find(database, INBOX_COLLECTION, query.status ? { status: query.status } : {}, null, { receivedAt: -1 }, query.limit ?? 100);
    return (found ?? []).slice(0, query.limit ?? 100).map(({ _id, ...e }: any) => e);
}

/** Retries a failed or dead entry now. */
export async function retryInbox(server: any, id: string): Promise<boolean> {
    const { store, database } = storeOf(server);
    return (await store.update(database, INBOX_COLLECTION, { id, status: { $in: ['failed', 'dead'] } }, { $set: { status: 'received', attempts: 0, nextAt: new Date().toISOString() } })) > 0;
}
