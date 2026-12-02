import crypto from 'node:crypto';
import { ENDPOINTS_COLLECTION } from '../../addons/endpoints/index.js';
import { REFUSED_GROUPS } from './tokens.js';

/*
 * Interaction endpoints (docs/design/communication-interaction.md §5): a secret address bound to one engine operation. The record
 * keeps the SHA-256 of the token, never the token (as handoffs and tokens do), in `wf_endpoints`. Opening the address changes
 * nothing; submitting it does; the engine says whether the operation is still valid. An unknown, expired or revoked token is
 * the same "not found", so tokens can not be probed.
 */
export const DEFAULT_LINK_DAYS = 14;
export const linkDays = () => Number(process.env.ENDPOINT_LINK_DAYS) > 0 ? Number(process.env.ENDPOINT_LINK_DAYS) : DEFAULT_LINK_DAYS;
export const bodyLimitBytes = () => (Number(process.env.ENDPOINT_BODY_KB) > 0 ? Number(process.env.ENDPOINT_BODY_KB) : 256) * 1024;

export type EndpointOperation =
    | { type: 'start'; process: string; startNodeId?: string }
    | { type: 'complete'; task: string }
    | { type: 'message'; messageId: string; matchingKey?: Record<string, any> }
    | { type: 'signal'; signalId: string; matchingKey?: Record<string, any> }
    | { type: 'event'; instance: string; element: string };

export interface EndpointRecord {
    id: string;
    hash: string;
    operation: EndpointOperation;
    /** the person the operation is done as (a start, a completion); none for what the system does (a message) */
    actsAs?: { userName: string; groups: string[] };
    /** draw the task's or the start's form on opening it (default: a person's operations have it, a message has none) */
    presentation?: 'form' | 'none';
    /** keep what comes in first (the messaging add-on's inbox) and answer that it was taken; with no inbox, it is done at once */
    deferred?: boolean;
    expiresAt?: string;
    revokedAt?: string;
    createdBy: string;
    createdAt: string;
    /** shown, never a limit */
    uses: number;
    lastUsedAt?: string;
}

export class EndpointError extends Error {
    constructor(readonly status: number, message: string, readonly code: string) { super(message); }
}

const hash = (secret: string) => crypto.createHash('sha256').update(secret).digest('hex');
const iso = (ms: number) => new Date(ms).toISOString();
const plain = (value: unknown, max = 200): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max && !/[\\/?#\u0000-\u001f]/.test(value) && !value.includes('..');

/** The operation as it is kept, or an error naming what is wrong. */
export function operationOf(input: any): EndpointOperation {
    const op = input ?? {};
    switch (op.type) {
        case 'start':
            if (!plain(op.process, 128) || (op.startNodeId !== undefined && !plain(op.startNodeId, 128))) break;
            return { type: 'start', process: op.process.trim(), ...(op.startNodeId ? { startNodeId: op.startNodeId.trim() } : {}) };
        case 'complete':
            if (!plain(op.task)) break;
            return { type: 'complete', task: op.task.trim() };
        case 'message':
            if (!plain(op.messageId, 200)) break;
            return { type: 'message', messageId: op.messageId.trim(), ...(op.matchingKey && typeof op.matchingKey === 'object' ? { matchingKey: op.matchingKey } : {}) };
        case 'signal':
            if (!plain(op.signalId, 200)) break;
            return { type: 'signal', signalId: op.signalId.trim(), ...(op.matchingKey && typeof op.matchingKey === 'object' ? { matchingKey: op.matchingKey } : {}) };
        case 'event':
            if (!plain(op.instance) || !plain(op.element)) break;
            return { type: 'event', instance: op.instance.trim(), element: op.element.trim() };
    }
    throw new EndpointError(400, "operation is { type: 'start', process, startNodeId? }, { type: 'complete', task }, { type: 'message', messageId, matchingKey? }, { type: 'signal', signalId, matchingKey? } or { type: 'event', instance, element }", 'BAD_OPERATION');
}

export class Endpoints {
    constructor(private readonly server: any) { }
    private get store() { return this.server.documentStore ?? this.server.dataStore.db; }
    private get database() { return ((this.server.configuration.database as any)?.MongoDB ?? { db: 'bpmn' }).db; }

    /** A new endpoint: { id, url, expiresAt, operation }; the token is in the url, once, and is not kept. */
    async issue(input: any, createdBy: string, site: string, now = Date.now()) {
        const operation = operationOf(input?.operation);
        const person = operation.type === 'start' || operation.type === 'complete';
        let actsAs: EndpointRecord['actsAs'];
        if (person) {
            const { userName, groups = [] } = input?.actsAs ?? {};
            if (typeof userName !== 'string' || !userName.trim()) throw new EndpointError(400, `actsAs is { userName, groups } for ${operation.type}: the person it is done as`, 'BAD_USER');
            if (!Array.isArray(groups) || groups.some(g => typeof g !== 'string')) throw new EndpointError(400, 'groups is a list of names', 'BAD_GROUPS');
            if (groups.some(g => REFUSED_GROUPS.includes(g.toUpperCase()))) throw new EndpointError(403, `an endpoint can not act as ${REFUSED_GROUPS.join(', ')}`, 'GROUP_REFUSED');
            actsAs = { userName: userName.trim(), groups };
        }
        // a link to a person always ends (14 days unless asked otherwise); a system's (a message) lasts until revoked unless it is asked to end
        let expiresAt: string | undefined;
        if (input?.expiresIn !== undefined) {
            const minutes = Number(input.expiresIn);
            if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 60 * 24 * 366) throw new EndpointError(400, 'expiresIn is minutes, up to a year', 'BAD_EXPIRY');
            expiresAt = iso(now + minutes * 60_000);
        }
        else if (person) expiresAt = iso(now + linkDays() * 86_400_000);
        const presentation = input?.presentation === 'none' || input?.presentation === 'form' ? input.presentation : (person ? 'form' : 'none');
        const token = `bpe_${crypto.randomBytes(32).toString('base64url')}`;
        const record: EndpointRecord = {
            id: crypto.randomUUID(), hash: hash(token), operation, ...(actsAs ? { actsAs } : {}), presentation,
            ...(input?.deferred === true ? { deferred: true } : {}), ...(expiresAt ? { expiresAt } : {}), createdBy, createdAt: iso(now), uses: 0,
        };
        await this.store.insert(this.database, ENDPOINTS_COLLECTION, [record]);
        return { id: record.id, url: `${site.replace(/\/+$/, '')}/e/${token}`, ...(expiresAt ? { expiresAt } : {}), operation, ...(actsAs ? { actsAs } : {}) };
    }

    /** The endpoint a token is for, or undefined when there is none, it has expired, or it was revoked (all the same to the caller). */
    async resolve(token: unknown, now = Date.now()): Promise<EndpointRecord | undefined> {
        if (typeof token !== 'string' || !token.startsWith('bpe_') || token.length > 100) return undefined;
        const [found] = await this.store.find(this.database, ENDPOINTS_COLLECTION, { hash: hash(token) });
        if (!found || found.revokedAt || (found.expiresAt && found.expiresAt <= iso(now))) return undefined;
        const { _id, ...record } = found;
        return record as EndpointRecord;
    }

    async used(id: string, now = Date.now()) {
        await this.store.update(this.database, ENDPOINTS_COLLECTION, { id }, { $inc: { uses: 1 }, $set: { lastUsedAt: iso(now) } }).catch(() => undefined);
    }

    async revoke(id: string, now = Date.now()): Promise<boolean> {
        return (await this.store.update(this.database, ENDPOINTS_COLLECTION, { id, revokedAt: { $exists: false } }, { $set: { revokedAt: iso(now) } })) > 0;
    }

    /** What exists, with no token and no hash: by the task, the instance, the process or the message it is for. */
    async list(filter: { task?: string; instance?: string; process?: string; messageId?: string } = {}, limit = 200) {
        const query: Record<string, any> = {};
        if (filter.task) query['operation.task'] = filter.task;
        if (filter.instance) query['operation.instance'] = filter.instance;
        if (filter.process) query['operation.process'] = filter.process;
        if (filter.messageId) query['operation.messageId'] = filter.messageId;
        const found = await this.store.find(this.database, ENDPOINTS_COLLECTION, query, null, { createdAt: -1 }, limit);
        return (found ?? []).slice(0, limit).map(({ _id, hash: _hash, ...record }: any) => record);
    }
}
