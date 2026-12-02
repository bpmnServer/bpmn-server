import { MongoClient, ObjectId } from 'mongodb';
import { DuplicateKeyError } from '../interfaces/storage.js';
import type { IDocumentStore, IDocumentTransaction } from '../interfaces/storage.js';

/*
 * mongodb 6/7 driver migration notes (was written against the 3.x callback API):
 *  - The callback form of every method was removed in driver 4.x — all ops are promise-only.
 *  - `update()` and `remove()` were removed: use updateOne/updateMany and deleteOne/deleteMany.
 *  - Result shapes changed: insertMany -> {insertedCount}, updateOne -> {modifiedCount},
 *    deleteMany -> {deletedCount}. The old `result.result.n` / `JSON.parse(result).n` are gone.
 *  - `ObjectID` was renamed to `ObjectId`.
 *  - `useUnifiedTopology` is the default and is no longer an accepted option.
 */
/**
 * The database a MongoDB configuration means: its `db`, else the database named in `db_url`'s path, else
 * `test` — the one the MongoDB driver itself uses when `client.db()` is given no name. Naming it lets every
 * component use the same database: without it the instance, archive and model collections followed the
 * driver while the lock manager used the literal 'bpmn', so locks were kept in a database of their own.
 */
export function databaseName(dbConfig: { db?: string; db_url?: string } | undefined): string {
    if (dbConfig?.db) return dbConfig.db;
    // mongodb://[user:pass@]host[:port][,host2...]/<db>[?options], and mongodb+srv://
    const match = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?/]+)/.exec(String(dbConfig?.db_url ?? '').trim());
    return match ? decodeURIComponent(match[1]) : 'test';
}

/** The MongoDB adapter of the storage port: one client, opened on first use, closed by `close()` for good. */
class MongoDB implements IDocumentStore {
    client: MongoClient | null = null;
    private connecting: Promise<MongoClient> | null = null;
    /** closed: a call after it (work that finished after its server shut down) fails, and opens nothing */
    private closed = false;
    dbConfig: any;
    logger: any;
    operation: string;

    constructor(dbConfig, logger) {
        this.dbConfig = dbConfig;
        this.logger = logger;
    }

    profilerStart(operation: string) {
        if (process.env.ENABLE_PROFILER === 'true') console.time(operation);
        this.operation = operation;
    }

    profilerEnd() {
        if (process.env.ENABLE_PROFILER === 'true') console.timeEnd(this.operation);
    }

    async getClient(): Promise<MongoClient> {
        if (this.client) return this.client;
        // it opened a new connection that nothing would close, and that kept the process alive
        if (this.closed) throw new Error('The MongoDB store is closed (its server has shut down)');
        // One connection however many callers ask at once.
        this.connecting ??= this.connect().then(client => (this.client = client), error => { this.connecting = null; throw error; });
        return this.connecting;
    }

    async find(dbName, collName, qry, projection = null, sort = null, limit?: number) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        this.profilerStart('>mongo.find:' + collName);
        let cursor = collection.find(qry);
        if (projection) cursor = cursor.project(projection) as any;
        if (sort) cursor = cursor.sort(sort);
        if (limit > 0) cursor = cursor.limit(limit);

        try {
            return await cursor.toArray();
        } finally {
            this.profilerEnd();
        }
    }

    async count(dbName, collName, qry) {
        const client = await this.getClient();
        this.profilerStart('>mongo.count:' + collName);
        try {
            return await client.db(dbName).collection(collName).countDocuments(qry);
        } finally {
            this.profilerEnd();
        }
    }

    // db.collection.createIndex({ "a.loc": 1, "a.qty": 1 }, { unique: true })
    async createIndex(dbName, collName, index, unique: any = {}) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        try {
            const name = await collection.createIndex(index, unique);
            this.logger.log('index named "' + name + '" was created for collection "' + collName + '"');
            return name;
        } catch (err: any) {
            // 85 IndexOptionsConflict, 86 IndexKeySpecsConflict: an index already exists with other options; keep it.
            if (err && (err.code === 85 || err.code === 86)) {
                this.logger.log('index for ' + JSON.stringify(index) + ' already exists for collection "' + collName + '"');
                return null;
            }
            throw err;
        }
    }

    async insert(dbName, collName, docs) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        this.profilerStart('>mongo.insert:' + collName);
        try {
            const result = await collection.insertMany(docs);
            return result.insertedCount;
        } catch (err: any) {
            if (err && err.code === 11000) throw new DuplicateKeyError(err.message);
            throw err;
        } finally {
            this.profilerEnd();
        }
    }

    async update(dbName, collName, query, updateObject, options: any = {}) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        this.profilerStart('>mongo.update:' + collName);
        try {
            const result = await collection.updateOne(query, updateObject, options);
            this.logger.log(' updated ' + result.modifiedCount);
            return result.modifiedCount;
        } finally {
            this.profilerEnd();
        }
    }

    async remove(dbName, collName, query) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        this.profilerStart('>mongo.remove:' + collName);
        try {
            const result = await collection.deleteMany(query);
            if (result.deletedCount > 0)
                this.logger.log('remove done for ' + result.deletedCount + ' docs in ' + collName);
            return result;
        } catch (err) {
            this.logger.log('error ' + err);
            throw err;
        } finally {
            this.profilerEnd();
        }
    }

    /** Transactions need a replica set (or a sharded cluster): a standalone server refuses them. */
    async transactionsSupported(): Promise<boolean> {
        const client = await this.getClient();
        const hello: any = await client.db('admin').command({ hello: 1 });
        return !!hello.setName || hello.msg === 'isdbgrid';
    }

    /** One transaction on a session: the writes through `tx` commit together or not at all (the driver retries a transient failure, so `fn` must be repeatable). */
    async transaction<T>(fn: (tx: IDocumentTransaction) => Promise<T>): Promise<T> {
        const client = await this.getClient();
        const session = client.startSession();
        try {
            const tx: IDocumentTransaction = {
                find: (db, coll, query, projection, sort, limit) => this.find(db, coll, query, projection, sort, limit),
                insert: async (db, coll, docs) => {
                    try { return (await client.db(db).collection(coll).insertMany(docs, { session })).insertedCount; }
                    catch (err: any) { if (err && err.code === 11000) throw new DuplicateKeyError(err.message); throw err; }
                },
                update: async (db, coll, query, update, options = {}) => (await client.db(db).collection(coll).updateOne(query, update, { ...options, session })).modifiedCount,
                remove: async (db, coll, query) => ({ deletedCount: (await client.db(db).collection(coll).deleteMany(query, { session })).deletedCount }),
            };
            let result: T;
            await session.withTransaction(async () => { result = await fn(tx); });
            return result!;
        }
        finally { await session.endSession(); }
    }

    async removeById(dbName, collName, id) {
        const client = await this.getClient();
        const collection = client.db(dbName).collection(collName);

        try {
            const result = await collection.deleteOne({ _id: new ObjectId(id) });
            this.logger.log('remove done for ' + id + ' >' + result.deletedCount);
            return result;
        } catch (err) {
            this.logger.log('error ' + err);
            throw err;
        }
    }

    async close(): Promise<void> {
        this.closed = true;
        const client = this.client ?? (this.connecting ? await this.connecting.catch(() => null) : null);
        this.client = null;
        this.connecting = null;
        if (client) await client.close();
    }

    async connect(): Promise<MongoClient> {
        const client = new MongoClient(this.dbConfig.db_url);
        await client.connect();
        return client;
    }
}

export { MongoDB };
