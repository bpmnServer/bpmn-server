import type { StorageQuery, StorageProjection, StorageSort } from '../interfaces/storage.js';

/**
 * Evaluates the engine's MongoDB-style queries, projections, sorts and updates over plain JSON
 * documents: the shared semantics of every non-MongoDB {@link IDocumentStore} (the in-memory store;
 * adapters that keep documents as JSON in another database). An operator it does not know is
 * refused, never ignored.
 */
export class DocumentQuery {

    static matches(doc: any, query: StorageQuery): boolean {
        if (!query) return true;
        return Object.entries(query).every(([key, condition]) => {
            switch (key) {
                case '$or': return DocumentQuery.list(condition, key).some(q => DocumentQuery.matches(doc, q));
                case '$and': return DocumentQuery.list(condition, key).every(q => DocumentQuery.matches(doc, q));
                case '$nor': return !DocumentQuery.list(condition, key).some(q => DocumentQuery.matches(doc, q));
                default:
                    if (key.startsWith('$')) throw new Error(`Unsupported query operator ${key}`);
                    return DocumentQuery.matchCondition(DocumentQuery.values(doc, key), condition);
            }
        });
    }

    /**
     * The values at a dotted path, descending into arrays (as MongoDB does): every value reached, arrays included
     * as themselves. An array's element that lacks the field gives `undefined`, so `{ 'items.assignee': null }`
     * matches an item without an assignee, as in MongoDB, whether the field is absent or `undefined`.
     */
    static values(doc: any, path: string): any[] {
        let current = [doc];
        for (const part of path.split('.')) {
            const next = [];
            for (const value of current) {
                if (value == null) continue;
                if (Array.isArray(value)) {
                    if (/^\d+$/.test(part) && value[Number(part)] !== undefined) next.push(value[Number(part)]);
                    for (const element of value) if (element != null && typeof element === 'object' && !Array.isArray(element)) next.push(element[part]);
                }
                else if (typeof value === 'object' && part in value) next.push(value[part]);
            }
            current = next;
        }
        return current;
    }

    /** The first value at a path that is there: what a sort or a unique index is keyed by. */
    static first(doc: any, path: string): any {
        return DocumentQuery.values(doc, path).find(v => v !== undefined);
    }

    private static list(condition: any, operator: string): StorageQuery[] {
        if (!Array.isArray(condition)) throw new Error(`${operator} takes an array of queries`);
        return condition;
    }

    private static isOperatorObject(condition: any): boolean {
        return condition !== null && typeof condition === 'object' && !Array.isArray(condition) && !(condition instanceof Date)
            && Object.keys(condition).length > 0 && Object.keys(condition).every(k => k.startsWith('$'));
    }

    /** Each value, and each element of an array value: what an equality or comparison is tried against. */
    private static candidates(values: any[]): any[] {
        const out = [];
        for (const v of values) { out.push(v); if (Array.isArray(v)) out.push(...v); }
        return out;
    }

    private static matchCondition(values: any[], condition: any): boolean {
        if (!DocumentQuery.isOperatorObject(condition)) {
            // undefined is null, as MongoDB's driver sends it: a field absent, null or undefined (a document read back from
            // JSON has no key where one in memory had `undefined`, and both match)
            if (condition == null) return values.length === 0 || DocumentQuery.candidates(values).some(v => v == null);
            return DocumentQuery.candidates(values).some(v => DocumentQuery.equal(v, condition));
        }
        return Object.entries(condition).every(([operator, argument]: [string, any]) => {
            const candidates = DocumentQuery.candidates(values);
            switch (operator) {
                case '$eq': return candidates.some(v => DocumentQuery.equal(v, argument));
                case '$ne': return !candidates.some(v => DocumentQuery.equal(v, argument));
                case '$in': return candidates.some(v => (argument as any[]).some(a => DocumentQuery.equal(v, a)));
                case '$nin': return !candidates.some(v => (argument as any[]).some(a => DocumentQuery.equal(v, a)));
                case '$gt': return candidates.some(v => v != null && DocumentQuery.compare(v, argument) > 0);
                case '$gte': return candidates.some(v => v != null && DocumentQuery.compare(v, argument) >= 0);
                case '$lt': return candidates.some(v => v != null && DocumentQuery.compare(v, argument) < 0);
                case '$lte': return candidates.some(v => v != null && DocumentQuery.compare(v, argument) <= 0);
                case '$exists': return argument ? values.some(v => v !== undefined) : !values.some(v => v !== undefined);
                case '$elemMatch':
                    return values.some(v => Array.isArray(v) && v.some(element =>
                        DocumentQuery.isOperatorObject(argument) ? DocumentQuery.matchCondition([element], argument) : DocumentQuery.matches(element, argument)));
                case '$not': return !DocumentQuery.matchCondition(values, argument);
                // a pattern (text, or a RegExp) that a text value matches; $options its flags, as MongoDB's
                case '$regex': {
                    const pattern = argument instanceof RegExp ? argument : new RegExp(String(argument), String(condition.$options ?? ''));
                    return candidates.some(v => typeof v === 'string' && pattern.test(v));
                }
                case '$options':
                    if (!('$regex' in condition)) throw new Error('$options is for $regex');
                    return true;
                default: throw new Error(`Unsupported query operator ${operator}`);
            }
        });
    }

    private static comparable(value: any): any {
        if (value instanceof Date) return value.getTime();
        if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)) { const t = Date.parse(value); if (!Number.isNaN(t)) return t; }
        return value;
    }

    static equal(a: any, b: any): boolean {
        if (a == null && b == null) return true;   // a missing field equals null, as in MongoDB
        const x = DocumentQuery.comparable(a), y = DocumentQuery.comparable(b);
        if (x === y) return true;
        if (x !== null && y !== null && typeof x === 'object' && typeof y === 'object') return JSON.stringify(x) === JSON.stringify(y);
        return false;
    }

    static compare(a: any, b: any): number {
        const x = DocumentQuery.comparable(a), y = DocumentQuery.comparable(b);
        return x < y ? -1 : x > y ? 1 : 0;
    }

    static project(doc: any, projection: StorageProjection): any {
        if (!projection || Object.keys(projection).length === 0) return doc;
        const entries = Object.entries(projection);
        const including = entries.some(([key, v]) => key !== '_id' && v !== 0 && v !== false);
        if (including) {
            const out: any = {};
            if (projection._id !== 0 && doc._id !== undefined) out._id = doc._id;
            for (const [key, v] of entries) {
                if (v === 0 || v === false) continue;
                const top = key.split('.')[0];
                if (doc[top] !== undefined) out[top] = doc[top];
            }
            return out;
        }
        const out = { ...doc };
        for (const [key] of entries) delete out[key.split('.')[0]];
        return out;
    }

    static sort(docs: any[], sort: StorageSort): any[] {
        if (!sort || Object.keys(sort).length === 0) return docs;
        const keys = Object.entries(sort);
        return [...docs].sort((a, b) => {
            for (const [key, direction] of keys) {
                const c = DocumentQuery.compare(DocumentQuery.first(a, key), DocumentQuery.first(b, key));
                if (c !== 0) return c * direction;
            }
            return 0;
        });
    }

    /** `update` applied to `doc`: `$set` (dotted paths create objects), `$unset`, `$inc`, `$push` (with `$each`), `$pull`; a document without operators replaces it (its `_id` kept). */
    static apply(doc: any, update: Record<string, any>): any {
        const keys = Object.keys(update);
        if (!keys.some(k => k.startsWith('$'))) return { ...(doc._id !== undefined ? { _id: doc._id } : {}), ...update };
        const out = structuredClone(doc);
        for (const [operator, fields] of Object.entries(update)) {
            for (const [path, value] of Object.entries(fields as object)) {
                const parts = path.split('.');
                const last = parts.pop()!;
                let target = out;
                for (const part of parts) target = (target[part] ??= {});
                switch (operator) {
                    case '$set': target[last] = value; break;
                    case '$unset': delete target[last]; break;
                    case '$inc': target[last] = (target[last] ?? 0) + value; break;
                    case '$push': {
                        const list = (target[last] ??= []);
                        // { $each: [...] }: each of them, as MongoDB
                        if (value && typeof value === 'object' && Array.isArray(value.$each)) list.push(...value.$each); else list.push(value);
                        break;
                    }
                    // the elements that match: a condition (an element's fields), or a value
                    case '$pull':
                        if (Array.isArray(target[last]))
                            target[last] = target[last].filter(e => !(value && typeof value === 'object' && !Array.isArray(value)
                                ? e && typeof e === 'object' && DocumentQuery.matches(e, value) : DocumentQuery.equal(e, value)));
                        break;
                    default: throw new Error(`Unsupported update operator ${operator}`);
                }
            }
        }
        return out;
    }

    /** The document an upsert inserts: the query's plain equality fields, then the update. */
    static seed(query: StorageQuery): any {
        const seed: any = {};
        for (const [key, value] of Object.entries(query ?? {})) if (!key.startsWith('$') && !key.includes('.') && !DocumentQuery.isOperatorObject(value)) seed[key] = value;
        return seed;
    }

    /** The values a unique index is keyed by, or null when the document has none of its fields. */
    static indexKey(doc: any, fields: string[]): string | null {
        const values = fields.map(f => DocumentQuery.first(doc, f));
        if (values.every(v => v === undefined)) return null;
        return JSON.stringify(values.map(v => DocumentQuery.comparable(v ?? null)));
    }
}
