/**
 * The storage ports: what the engine's persistence components (the instance DataStore, the models
 * datastore and the instance locker) need from a database, so that MongoDB is one adapter among
 * others (an in-memory store; an application's PostgreSQL) and no engine code changes with it.
 *
 * Documents are plain JSON objects. Queries, updates, projections and sorts use the subset of
 * MongoDB's query language the engine issues (equality, dotted paths into arrays, `$elemMatch`,
 * `$or`, `$nor`, `$and`, `$exists`, `$eq`, `$ne`, `$in`, `$nin`, `$lt`, `$lte`, `$gt`, `$gte`, `$not`, `$regex`;
 * `$set` and whole-document updates, with `upsert`); an adapter that cannot evaluate a query
 * refuses it, never ignores part of it.
 */
export type StorageQuery = Record<string, any>;
export type StorageProjection = Record<string, 0 | 1 | any> | null;
export type StorageSort = Record<string, 1 | -1> | null;

export interface IDocumentStore {
    /**
     * Documents of `collection` matching `query`, projected and sorted. `database` names the logical database (MongoDB's
     * db name; ignored by single-database adapters). `limit`: at most that many, the first after sorting; optional, so
     * an adapter written before it may return more, and callers cut the answer to it themselves.
     */
    find(database: string, collection: string, query: StorageQuery, projection?: StorageProjection, sort?: StorageSort, limit?: number): Promise<any[]>;
    /** How many documents of `collection` match `query`. Optional: without it, callers count what {@link find} returns. */
    count?(database: string, collection: string, query: StorageQuery): Promise<number>;
    /** Inserts all of `documents`, or none: a unique-index conflict throws a {@link DuplicateKeyError}; any other failure throws as it is. Returns how many were inserted. */
    insert(database: string, collection: string, documents: any[]): Promise<number>;
    /** Updates the first document matching `query` (`$set` fields, or replaces it); `{ upsert: true }` inserts when none matches. Returns how many were modified. */
    update(database: string, collection: string, query: StorageQuery, update: Record<string, any>, options?: { upsert?: boolean }): Promise<number>;
    /** Removes every document matching `query`; returns `{ deletedCount }`. */
    remove(database: string, collection: string, query: StorageQuery): Promise<{ deletedCount: number }>;
    /** Declares an index; `{ unique: true }` makes {@link insert} refuse a second document with the same values. Idempotent. */
    createIndex(database: string, collection: string, index: Record<string, 1 | -1>, options?: { unique?: boolean }): Promise<string | null>;
    /**
     * Runs `fn` as one transaction: every write made through `tx` happens, or none does (`fn` throwing, or the commit failing,
     * rolls all back). Optional: a store without it has no transaction, and what needs one (the messaging add-on's outbox, written
     * in the instance's own save) refuses it. Reads through `tx` see what is committed, not the transaction's own writes.
     */
    transaction?<T>(fn: (tx: IDocumentTransaction) => Promise<T>): Promise<T>;
    /** Whether {@link transaction} will work here, asked before relying on it (MongoDB: only on a replica set). Optional: with `transaction`, yes. */
    transactionsSupported?(): Promise<boolean>;
    /** Releases connections. Idempotent. */
    close(): Promise<void>;
}

/** What a transaction offers: the store's reads and writes, the writes made together. */
export type IDocumentTransaction = Pick<IDocumentStore, 'find' | 'insert' | 'update' | 'remove'> & Partial<Pick<IDocumentStore, 'count'>>;

/** A store's operations written down, to be run together when a transaction commits (SQLite and memory). */
export class BufferedTransaction implements IDocumentTransaction {
    readonly ops: { op: 'insert' | 'update' | 'remove'; args: any[] }[] = [];
    constructor(private readonly store: IDocumentStore) { }
    find(database: string, collection: string, query: StorageQuery, projection?: StorageProjection, sort?: StorageSort, limit?: number) {
        return this.store.find(database, collection, query, projection, sort, limit);
    }
    async insert(database: string, collection: string, documents: any[]) { this.ops.push({ op: 'insert', args: [database, collection, documents] }); return documents.length; }
    async update(database: string, collection: string, query: StorageQuery, update: Record<string, any>, options?: { upsert?: boolean }) { this.ops.push({ op: 'update', args: [database, collection, query, update, options ?? {}] }); return 1; }
    async remove(database: string, collection: string, query: StorageQuery) { this.ops.push({ op: 'remove', args: [database, collection, query] }); return { deletedCount: 0 }; }
}

/** Thrown by {@link IDocumentStore.insert} for a unique-index conflict, and only for that. `code` is MongoDB's, for code that tested it. */
export class DuplicateKeyError extends Error {
    readonly code = 11000;
    constructor(message = 'duplicate key') {
        super(message);
        this.name = 'DuplicateKeyError';
    }
    static is(error: unknown): boolean {
        return error instanceof DuplicateKeyError || (typeof error === 'object' && error !== null && (error as any).code === 11000);
    }
}

/**
 * The lock port: one owner at a time per instance, across processes. The engine locks an instance
 * for each operation on it and releases it afterwards, and claims a timer before firing it.
 */
export interface ILockManager {
    /** This process's identity as a lock owner. */
    readonly owner: string;
    /** Waits until `id` is locked by this owner, or throws once the configured tries are spent. A lock older than the stale age is taken over. */
    lock(id: string): Promise<boolean>;
    /** Releases `id` only when this owner holds it. */
    release(id: string): Promise<void>;
    /** Takes `key` once, without waiting: true for the one claimant, false when another (any process) holds it. Claims expire after the stale age. */
    claim(key: string): Promise<boolean>;
    /** Every current lock, for diagnostics. */
    list(): Promise<any[]>;
}
