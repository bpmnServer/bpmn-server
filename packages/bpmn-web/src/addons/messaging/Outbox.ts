/*
 * Messages out (docs/design/communication-interaction.md, "In brief"). The outbox is the engine's (bpmn-server engine/Outbox.ts):
 * what a step sends is kept in its instance, saved with its state, and delivered after the save, on every store; a message or
 * signal no model takes goes to the application (appDelegate.issueMessage / issueSignal, with its key), which deals with it.
 * Routes to other systems are for a later release. What this add-on keeps of the outbox: the Messages page's view of it.
 */
export { maxAttempts, pollSeconds, backoffMs, LEASE_MS } from 'bpmn-server';

/** The store and database name of a server: the engine's own, the one the instances are written to. */
export function storeOf(server: any): { store: any; database: string } {
    const store = server?.documentStore ?? server?.dataStore?.db;
    const database = (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn';
    return { store, database };
}

/** How long an inbox entry being applied is held (as the engine's outbox holds what it sends): after it, due again. */
export const leaseEnd = () => new Date(Date.now() + 5 * 60_000).toISOString();

// ---- what the Messages page reads and does: the engine's outbox

/** The entries, newest first: pending in instances, and those with a status (sent, failed, dead, superseded). */
export async function listOutbox(server: any, query: { status?: string; kind?: string; limit?: number } = {}) {
    return server.outbox ? server.outbox.list(query) : [];
}
export async function outboxCounts(server: any): Promise<Record<string, number>> {
    return server.outbox ? server.outbox.counts() : {};
}
export async function retryOutbox(server: any, key: string): Promise<boolean> {
    return server.outbox ? server.outbox.retry(key) : false;
}
export async function discardOutbox(server: any, key: string, why = 'Discarded'): Promise<boolean> {
    return server.outbox ? server.outbox.discard(key, why) : false;
}
