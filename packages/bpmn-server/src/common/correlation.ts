import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';

/*
 * Correlation: which request chain caused this. An instance id says which case, an item id which step; neither says which
 * request (a person's click, the application's call, OWF's call back) produced a thing, nor ties the application's log line to
 * this server's. A correlation id does, and crosses systems.
 *
 * It is the W3C trace context's trace id (`traceparent`: the .NET and OpenTelemetry stacks send it on their own calls), or
 * `X-Correlation-Id` where a caller has no trace context, or one made here. It is made at the edge (a request, an engine call),
 * kept for the length of the request (AsyncLocalStorage) and sent on: to the application's APIs by connectors, to the engine
 * when it is launched separately. It is for finding, never for security, ordering or deduplication.
 */
export interface Correlation {
    /** What is shown and logged: the trace id, or the caller's `X-Correlation-Id`. */
    id: string;
    /** 32 hex characters: the trace id sent on as `traceparent`. */
    traceId: string;
    /** This hop's own span. */
    spanId: string;
    /** The caller's span, when it sent a `traceparent`. */
    parentSpanId?: string;
    /** Where it came from: the caller's `traceparent`, its `X-Correlation-Id`, or made here. */
    from: 'traceparent' | 'header' | 'generated';
}

// one per process, however many copies of this module are loaded (a host and the engine reaching bpmn-server by different
// paths, e.g. C: and c: on Windows): a copy of its own would not see the correlation another set
const SHARED = Symbol.for('bpmn-server.correlation');
const store: AsyncLocalStorage<Correlation> = (globalThis as any)[SHARED] ??= new AsyncLocalStorage<Correlation>();
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;
/** An id a caller names: letters, digits and a few separators, at most 64 (no space or line break: it goes into logs and headers). */
const SAFE = /^[A-Za-z0-9._:=+/-]{1,64}$/;
const hex = (bytes: number) => crypto.randomBytes(bytes).toString('hex');
const zeros = (text: string) => /^0+$/.test(text);

const header = (headers: Record<string, any> | undefined, name: string): string => {
    const value = headers?.[name] ?? headers?.[name.toLowerCase()];
    return String(Array.isArray(value) ? value[0] : value ?? '').trim();
};

/** The correlation of a request from its headers: its `traceparent`, else its `X-Correlation-Id`, else a new one. A malformed one is replaced, not refused. */
export function correlationFrom(headers?: Record<string, any>): Correlation {
    const parent = TRACEPARENT.exec(header(headers, 'traceparent').toLowerCase());
    const named = header(headers, 'x-correlation-id');
    // both: the trace is the traceparent's, the name the caller's (a call this server made to itself, or a proxy, sends both)
    if (parent && !zeros(parent[1]) && !zeros(parent[2]))
        return { id: named && SAFE.test(named) ? named : parent[1], traceId: parent[1], spanId: hex(8), parentSpanId: parent[2], from: 'traceparent' };
    if (named && SAFE.test(named)) {
        // the caller's id as it is for display; a trace id of the right shape for what is sent on (its own when it is one)
        const traceId = /^[0-9a-f]{32}$/.test(named) && !zeros(named) ? named : crypto.createHash('sha256').update(named).digest('hex').slice(0, 32);
        return { id: named, traceId, spanId: hex(8), from: 'header' };
    }
    const traceId = hex(16);
    return { id: traceId, traceId, spanId: hex(8), from: 'generated' };
}

/** Runs `fn` with this correlation current: what it awaits, and the calls it makes, see it. */
export function runWithCorrelation<T>(correlation: Correlation, fn: () => T): T {
    return store.run(correlation, fn);
}

/** The correlation of the request being served, or undefined outside one (a timer, a start-up task). */
export function currentCorrelation(): Correlation | undefined {
    return store.getStore();
}

/**
 * The headers to send on a call made for this request: `traceparent` (the same trace, a new span, so the receiver's logs and any
 * tracing show whose call it was) and `X-Correlation-Id`. None outside a request.
 */
export function correlationHeaders(correlation: Correlation | undefined = currentCorrelation()): Record<string, string> {
    if (!correlation) return {};
    return { traceparent: `00-${correlation.traceId}-${hex(8)}-01`, 'X-Correlation-Id': correlation.id };
}
