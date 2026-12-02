/**
 * The item sync add-on ("itemsync"; docs/design/communication-interaction.md §10): the items of an instance, as they change, kept in
 * the instance's outbox (the engine's, engine/Outbox.ts) as full snapshots as it saves, so they are saved with it, then delivered after
 * the save by the adapter its route names (the messaging add-on's: a connector, a webhook; a queue a package's). It knows no other
 * add-on, only the engine's registrations (the outgoing handler and the adapters are there when messaging is on). A snapshot older
 * than one already sent for the item is not sent (superseded): no stale write. Where they go is the application's contract (`itemSync`):
 *
 *   "itemSync": { "to": { "webhook": "REPLICA_URL" } | { "connector": "hr/taskChanged" } | { "queue": "tasks" },
 *                 "items": ["userTask", { "process": "Leave", "element": "Approve" }, { "type": "*Event", "on": ["end"] }],
 *                 "data": ["days", "requester"] }
 *
 * `items` is the filter: an item is sent when any one of its rules matches it (default: every user task). A rule is a type
 * (`"userTask"`, `"bpmn:ScriptTask"`), or an object whose fields all must match: `type`, `process` (the model's name), `element`
 * (the element's id), and `on`, the changes it is sent on (`enter`, `start`, `wait`, `assign`, `end`, `terminated`; default all).
 * `type`, `process` and `element` take `*` as a wildcard (`"*Event"`: every event, `"Approve*"`). `data`: the case's fields that go
 * with an item, never the whole data. Each snapshot carries the instance's `version`, which grows with each save, for the receiver to
 * apply a change only if it is newer than what it holds, and `changes`, what happened to it in that save.
 */
import manifest from './addon.json' with { type: 'json' };
import { addToOutbox, OutboxGiveUp } from 'bpmn-server';
import type { IAddOn, IAddOnManifest, OutboxHandler } from 'bpmn-server';

const storeOf = (server: any) => ({ store: server?.documentStore ?? server?.dataStore?.db, database: (server?.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn' });
/** The last version of each item sent: a snapshot older than it is superseded, not sent. */
export const ITEMSYNC_SENT = 'wf_itemsync_sent';

export const itemSyncManifest = manifest as IAddOnManifest;

const EVENTS = ['enter', 'start', 'wait', 'assign', 'end', 'terminated'];
/** The item type a name means: `userTask` is `bpmn:UserTask`; a `*` stays a wildcard (`*Event`). */
const typeOf = (name: string) => /^bpmn:/.test(name) ? name : `bpmn:${name.charAt(0).toUpperCase()}${name.slice(1)}`;
/** A name with `*` wildcards as a test of a value: exact otherwise. */
function matcher(pattern: unknown): ((value: unknown) => boolean) | undefined {
    if (pattern === undefined || pattern === null || pattern === '') return undefined;
    const text = String(pattern);
    if (!text.includes('*')) return value => value === text;
    const re = new RegExp('^' + text.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    return value => typeof value === 'string' && re.test(value);
}

/** One rule of the filter: every field it names must match. */
export interface ItemRule { type?: string; process?: string; element?: string; on?: string[] }
type Rule = { type?: (v: unknown) => boolean; process?: (v: unknown) => boolean; element?: (v: unknown) => boolean; on?: Set<string> };

function ruleOf(said: any): Rule | undefined {
    const raw: ItemRule = typeof said === 'string' ? { type: said } : (said && typeof said === 'object' ? said : undefined);
    if (!raw) return undefined;
    return {
        type: matcher(raw.type ? typeOf(String(raw.type)) : undefined),
        process: matcher(raw.process),
        element: matcher(raw.element),
        on: Array.isArray(raw.on) && raw.on.length ? new Set(raw.on.map(String)) : undefined,
    };
}

/** The filter `items` says (default: every user task). */
export function itemSyncRules(items: unknown): Rule[] {
    return (Array.isArray(items) && items.length ? items : ['userTask']).map(ruleOf).filter(Boolean) as Rule[];
}

/** Whether an item, on a change, is one the filter sends. */
export function itemSelected(rules: Rule[], item: { type?: string; process?: string; element?: string }, change: string): boolean {
    return rules.some(rule => (!rule.type || rule.type(item.type)) && (!rule.process || rule.process(item.process))
        && (!rule.element || rule.element(item.element)) && (!rule.on || rule.on.has(change)));
}

function configOf(server: any): { to?: { adapter: string; target: string }; rules: Rule[]; data: string[] } {
    let contract: any = null;
    try { contract = server.appDelegate?.describe?.() ?? null; } catch { contract = null; }
    const said = contract?.itemSync ?? {};
    const to = said.to?.webhook ? { adapter: 'webhook', target: String(said.to.webhook) }
        : said.to?.connector ? { adapter: 'connector', target: String(said.to.connector) }
        : said.to?.queue ? { adapter: 'queue', target: String(said.to.queue) } : undefined;
    return { to, rules: itemSyncRules(said.items), data: Array.isArray(said.data) ? said.data.map(String) : [] };
}

/** An item as it is sent: what a list of work needs, and the fields of the case the application named. */
export function snapshotOf(state: any, item: any, data: string[], changes: string[] = []) {
    return {
        changes,
        itemId: item.id, instanceId: state.id, instanceVersion: state.version, processName: state.name,
        elementId: item.elementId, name: item.name, type: item.type, status: item.status, seq: item.seq,
        assignee: item.assignee ?? null, candidateUsers: item.candidateUsers ?? [], candidateGroups: item.candidateGroups ?? [],
        dueDate: item.dueDate ?? null, followUpDate: item.followUpDate ?? null, priority: item.priority ?? null,
        startedAt: item.startedAt ?? null, endedAt: item.endedAt ?? null,
        data: Object.fromEntries(data.filter(f => state.data && f in state.data).map(f => [f, state.data[f]])),
    };
}

export const itemSyncAddOn: IAddOn = {
    name: 'itemsync',
    register(server) {
        // per execution, until its save: the items the filter selected, and what happened to each
        const touched = new WeakMap<object, Map<string, string[]>>();
        server.listener.subscribe({
            onEvent({ type: fired, context, details }) {
                const item = context?.item;
                const execution = item?.token?.execution;
                // a cancelled item ends with { cancel: true } (the engine's item stays `end`): said as `terminated`, so a
                // receiver tells a task done from one cancelled with its case
                const type = fired === 'end' && (details as any)?.cancel ? 'terminated' : fired;
                if (!EVENTS.includes(type) || !item?.id || !execution) return;
                const { rules } = configOf(execution.server ?? server);
                const process = execution.instance?.name ?? execution.name;
                if (!itemSelected(rules, { type: item.node?.type ?? item.type, process, element: item.elementId ?? item.node?.id }, type)) return;
                const map = touched.get(execution) ?? new Map<string, string[]>();
                const changes = map.get(item.id) ?? [];
                if (!changes.includes(type)) changes.push(type);
                map.set(item.id, changes);
                touched.set(execution, map);
            },
        });
        server.registrations.addStartup(running => {
            // it sends through the messaging add-on's adapters (a webhook, a connector): without them its snapshots would pile up
            if (!running.registrations.adapters?.size)
                throw new Error('The item sync add-on delivers through the messaging add-on: name both in app-config.json ("addOns": ["messaging", "itemsync"])');
            if (!configOf(running).to) running.logger?.log?.('[itemsync] app-contract.json has no itemSync.to: nothing is written until it names where the items go');
        });
        // as the instance saves: a snapshot of each item touched, kept in its outbox, saved with it (one per item a save: the last)
        server.listener.subscribe({
            onEvent({ type, context }) {
                if (type !== 'process.saving') return;
                const execution: any = (context as any)?.execution;
                const map = execution ? touched.get(execution) : undefined;
                if (!map?.size) return;
                touched.delete(execution);
                const running = execution.server ?? server;
                const { to, data } = configOf(running);
                if (!to) return;
                const state = execution.instance;
                // the version this save writes (DataStore.saveInstance: one more than the last, 0 the first)
                const version = state.version == null ? 0 : state.version + 1;
                for (const item of (state.items ?? []).filter((i: any) => map.has(i.id)))
                    addToOutbox(execution, { kind: 'itemsync', key: `itemsync:${item.id}:${version}`, itemId: item.id,
                        data: { to, snapshot: { kind: 'item', ...snapshotOf({ ...state, version }, item, data, map.get(item.id)) } } });
            },
        });
        server.registrations.addOutboxHandler('itemsync', itemSyncHandler);
    },
};

/** Delivers a snapshot by its route's adapter, unless one newer for the item has gone (superseded): no stale write. */
const itemSyncHandler: OutboxHandler = async (entry, { server }) => {
    const { to, snapshot } = entry.data ?? {};
    const itemId = snapshot?.itemId;
    const version = Number(snapshot?.instanceVersion);
    const { store, database } = storeOf(server);
    const [sent] = itemId ? await store.find(database, ITEMSYNC_SENT, { itemId }) : [];
    if (sent && Number.isFinite(version) && Number(sent.version) > version) return 'superseded' as const;
    const adapter = server.registrations?.adapters?.get(to?.adapter);
    if (!adapter) throw new OutboxGiveUp(`No adapter '${to?.adapter}' to send an item with: turn on the messaging add-on (or a package's adapter)`);
    await adapter.deliver({ id: entry.key, key: entry.key, kind: 'call', target: to.target, payload: snapshot }, { server });
    if (itemId && (!sent || Number(sent.version) < version))
        await store.update(database, ITEMSYNC_SENT, { itemId }, { $set: { itemId, version, at: new Date().toISOString() } }, { upsert: true });
};
