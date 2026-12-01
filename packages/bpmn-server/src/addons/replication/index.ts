/**
 * The replication add-on (docs/design/communication-interaction.md §10): the items of an instance, as they change, written to the
 * outbox as full snapshots by a trigger of the instance's own save, in its transaction. The messaging add-on delivers them; this
 * one knows no other add-on, only the engine's registrations (the outgoing handler and the adapters are there when messaging is on)
 * and the outbox's documented shape (`wf_outbox`). Where they go is the application's contract (`replicate`):
 *
 *   "replicate": { "to": { "webhook": "REPLICA_URL" } | { "connector": "hr/taskChanged" } | { "queue": "tasks" },
 *                  "items": ["userTask"], "data": ["days", "requester"] }
 *
 * `items`: the types replicated (`userTask`, or any BPMN type: `serviceTask`, `bpmn:ScriptTask`); default the user tasks. `data`:
 * the case's fields that go with an item, never the whole data. Each snapshot carries the instance's `version`, which grows with
 * each save, for the receiver to apply a change only if it is newer than what it holds.
 */
import crypto from 'node:crypto';
import manifest from './addon.json' with { type: 'json' };
import { currentCorrelation } from '../../common/correlation.js';
import type { IAddOn, IAddOnManifest } from '../../engine/AddOns.js';

// the outbox's documented shape is the whole contract with the messaging add-on: data, not an import (an add-on depends on no other)
const OUTBOX_COLLECTION = 'wf_outbox';
const storeOf = (server: any) => ({ store: server?.documentStore ?? server?.dataStore?.db, database: (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn' });

export const replicationManifest = manifest as IAddOnManifest;

const EVENTS = new Set(['enter', 'start', 'wait', 'assign', 'end', 'terminated']);
/** The item types a name means: `userTask` is `bpmn:UserTask`. */
const typeOf = (name: string) => /^bpmn:/.test(name) ? name : `bpmn:${name.charAt(0).toUpperCase()}${name.slice(1)}`;

function configOf(server: any): { to?: { adapter: string; target: string }; types: Set<string>; data: string[] } {
    let contract: any = null;
    try { contract = server.appDelegate?.describe?.() ?? null; } catch { contract = null; }
    const said = contract?.replicate ?? {};
    const to = said.to?.webhook ? { adapter: 'webhook', target: String(said.to.webhook) }
        : said.to?.connector ? { adapter: 'connector', target: String(said.to.connector) }
        : said.to?.queue ? { adapter: 'queue', target: String(said.to.queue) } : undefined;
    const types = new Set<string>((Array.isArray(said.items) && said.items.length ? said.items : ['userTask']).map((n: any) => typeOf(String(n))));
    return { to, types, data: Array.isArray(said.data) ? said.data.map(String) : [] };
}

/** An item as it is replicated: what a list of work needs, and the fields of the case the application named. */
export function snapshotOf(state: any, item: any, data: string[]) {
    return {
        itemId: item.id, instanceId: state.id, instanceVersion: state.version, processName: state.name,
        elementId: item.elementId, name: item.name, type: item.type, status: item.status, seq: item.seq,
        assignee: item.assignee ?? null, candidateUsers: item.candidateUsers ?? [], candidateGroups: item.candidateGroups ?? [],
        dueDate: item.dueDate ?? null, followUpDate: item.followUpDate ?? null, priority: item.priority ?? null,
        startedAt: item.startedAt ?? null, endedAt: item.endedAt ?? null,
        data: Object.fromEntries(data.filter(f => state.data && f in state.data).map(f => [f, state.data[f]])),
    };
}

export const replicationAddOn: IAddOn = {
    name: 'replication',
    register(server) {
        const touched = new WeakMap<object, Set<string>>();
        server.listener.subscribe({
            onEvent({ type, context }) {
                const item = context?.item;
                const execution = item?.token?.execution;
                if (!EVENTS.has(type) || !item?.id || !execution) return;
                const types = configOf(execution.server ?? server).types;
                if (!types.has(item.node?.type)) return;
                const set = touched.get(execution) ?? new Set<string>();
                set.add(item.id);
                touched.set(execution, set);
            },
        });
        server.registrations.addStartup(running => {
            // it hands its snapshots to the outbox, which the messaging add-on keeps and delivers: without it they would pile up
            if (!running.registrations.outgoing)
                throw new Error('The replication add-on delivers through the messaging add-on: name both in app-config.json ("addOns": ["messaging", "replication"])');
            if (!configOf(running).to) running.logger?.log?.('[replication] app-contract.json has no replicate.to: nothing is written until it names where the items go');
        });
        server.registrations.addSaveTrigger(async (tx, state, execution) => {
            const set = execution ? touched.get(execution) : undefined;
            if (!set?.size) return;
            touched.delete(execution);
            const running = execution.server ?? server;
            const { to, data } = configOf(running);
            if (!to) return;
            const { database } = storeOf(running);
            const now = new Date().toISOString();
            const correlationId = currentCorrelation()?.id;
            const entries = (state.items ?? []).filter((i: any) => set.has(i.id)).map((item: any) => ({
                id: crypto.randomUUID(), key: `replica:${item.id}:${state.version}`, kind: 'call', adapter: to.adapter, target: to.target,
                payload: { kind: 'item', ...snapshotOf(state, item, data) },
                status: 'pending', attempts: 0, nextAt: now, createdAt: now, instanceId: state.id, itemId: item.id, ...(correlationId ? { correlationId } : {}),
            }));
            if (entries.length) await tx.insert(database, OUTBOX_COLLECTION, entries);
        });
    },
};
