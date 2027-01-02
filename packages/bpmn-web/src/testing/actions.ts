/*
 * What a model's tests do, done as a person does it (docs/design/gherkin-testing.md, "As a person"): through the API's
 * operations (routes/api: the ones API v3 runs), as a user, with their rights and the case's policy, never the engine
 * directly. So a test that passes is one a person can do on the task pages:
 *
 *  - a person's step (a start, a task completed, assigned or restarted) says who does it (`user:<name> @login`, or
 *    the Test tab's user); none is the step's failure;
 *  - the data it gives is the form's: the start event's or the task's fields, as the form shows them then (a field
 *    hidden by its condition is not there). A task whose form is the application's (a formKey, no fields of OWF's)
 *    takes what it is given; a task with no form takes no data.
 *
 * What is an application's doing, not a person's (a message, a signal or a timer arriving: an event or a receive
 * task; the case's data changed) acts as the application: the API's service key.
 */
import { SecureUser, visibleFields, formFieldLookup } from '../index.js';
import { EngineNotRunningError } from 'bpmn-server';
import { TaskOperations } from '../routes/api/tasks.js';
import { InstanceOperations } from '../routes/api/instances.js';

/** Who acts in a test: a user; with a role, in that one group only, the server's rules enforced. */
export interface Actor { userName: string; role?: string }

/**
 * A step a person could not do as it is written: it says no one does it, or gives data that is not on the form. The
 * scenario is wrong, not the model: it fails the step even where the step expects a refusal (`... is refused`).
 */
export class ScenarioError extends Error { }

export const SAY_WHO = 'say who does this: user:<name> @login (or with role of "<role>") before it';

/** The person as the API's operations take them: their one group with a role, else none (their own tasks, and open ones). */
export function secureUserOf(actor: Actor): SecureUser {
    if (actor.role) return new SecureUser({ userName: actor.userName, userGroups: [actor.role], tenantId: null } as any, { enforceSecurity: true } as any);
    return new SecureUser({ userName: actor.userName, userGroups: [], tenantId: null } as any);
}

/** The application (its service key): what arrives from outside, not from a person. */
const application = () => SecureUser.SystemUser();

const person = (actor: Actor | null | undefined, doing: string): SecureUser => {
    if (!actor?.userName) throw new ScenarioError(`${doing}: ${SAY_WHO}`);
    return secureUserOf(actor);
};

/** The item a person completes: a user task. The rest waits for an application (an event, a receive task). */
const isPersons = (item) => item?.type === 'bpmn:UserTask';

/** The fields a form has for this data: their ids, and a lookup's `<id>Display` it saves beside it. */
function formKeys(fields: any[]): Set<string> {
    const keys = new Set<string>();
    for (const field of fields ?? []) {
        keys.add(field.id);
        if (formFieldLookup(field)) keys.add(`${field.id}Display`);
    }
    return keys;
}

/**
 * Whether a person could give this data on the element's form; the reason when not. A formKey with no fields of OWF's
 * (the application's own form): anything. No form: no data.
 */
export function formRefuses(definition, elementId: string, data: Record<string, any> | undefined, scope: { data?: any; assignee?: string | null } = {}): string | null {
    const given = Object.keys(data ?? {});
    if (!given.length) return null;
    const { node, fields, formKey } = definition.getNodeInfo(elementId);
    const what = node?.name ? `${node.name} (${elementId})` : elementId;
    if (!fields?.length) {
        if (formKey) return null;
        return `${what} has no form: a person gives it no data (${given.join(', ')} given)`;
    }
    const shown = visibleFields(fields, { data: { ...(scope.data ?? {}), ...(data ?? {}) }, assignee: scope.assignee ?? null });
    const keys = formKeys(shown);
    const extra = given.filter(k => !keys.has(k));
    if (!extra.length) return null;
    const hidden = extra.filter(k => (fields as any[]).some(f => f.id === k));
    return `${extra.map(k => `"${k}"`).join(', ')} ${extra.length === 1 ? 'is' : 'are'} not on the form of ${what}`
        + (hidden.length ? ` (${hidden.join(', ')}: hidden by ${hidden.length === 1 ? 'its' : 'their'} condition)` : '')
        + `; its fields: ${[...formKeys(fields)].filter(k => !k.endsWith('Display') || !keys.has(k.slice(0, -7))).join(', ') || 'none'}`;
}

export class TestActions {
    readonly tasks: TaskOperations;
    readonly instances: InstanceOperations;
    constructor(readonly server) {
        this.tasks = new TaskOperations(server);
        this.instances = new InstanceOperations(server);
    }

    /** A host with no engine (ENGINE_AT=none) says so first: not whether this person could, which it can not know. */
    private engineThere() {
        if (this.server.engine?.running === false) throw new EngineNotRunningError();
    }

    private async item(instanceId: string, itemId: string) {
        const [instance] = await this.server.dataStore.findInstances({ id: instanceId }, 'full');
        const item = instance?.items?.find(i => i.id === itemId);
        if (!item) throw new Error(`no item ${itemId} in ${instanceId}`);
        return { instance, item };
    }

    /**
     * Starts the model as this person, at a start event they may use (its form's data only). `only`: one task by itself
     * (the Test tab's Test this task): no start event's form, the API's start still deciding whether they may.
     */
    async start(actor: Actor | null, model: string, { startNodeId, data = {}, only = false, engine = {} }: { startNodeId?: string | null; data?: any; only?: boolean; engine?: any } = {}) {
        this.engineThere();
        const definition = await this.server.definitions.load(model);
        const start = startNodeId || definition.getStartNode()?.id;
        // a message, a signal, a timer or a condition starting it: the application's (the API's service key), not a person's
        const node = start ? definition.getNodeById(start) : null;
        if (!only && node?.def?.$type === 'bpmn:StartEvent' && node.def.eventDefinitions?.length)
            return this.tasks.api.engine.start(model, data, application(), { ...engine, startNodeId: start });
        const user = person(actor, `@start process:${model}`);
        if (only) {
            if (!startNodeId) throw new Error('A task by itself: which task (startNodeId)?');
            return this.tasks.api.engine.start(model, data, user, { ...engine, startNodeId });
        }
        const refused = start ? formRefuses(definition, start, data, { assignee: user.userName }) : null;
        if (refused) throw new ScenarioError(refused);
        return this.tasks.start(user, model, { data, startNodeId: startNodeId || undefined }, engine);
    }

    /**
     * Completes a waiting item with data: a person's task as that person, with its form's data only; an event or a
     * receive task as the application (the message, signal or timer arriving).
     */
    async complete(actor: Actor | null, instanceId: string, itemId: string, data = {}, engine = {}) {
        this.engineThere();
        const { instance, item } = await this.item(instanceId, itemId);
        if (!isPersons(item))
            return this.tasks.complete(application(), itemId, data, engine);
        const user = person(actor, `@invoke ${item.elementId}`);
        const definition = await this.server.definitions.loadFromInstance(instance);
        const refused = formRefuses(definition, item.elementId, data, { data: instance.data, assignee: item.assignee });
        if (refused) throw new ScenarioError(refused);
        return this.tasks.complete(user, itemId, data, engine);
    }

    /** Who a task is for: the person's assignment, as the task page's Assign does. */
    async assign(actor: Actor | null, instanceId: string, itemId: string, assignment: Record<string, any>) {
        const { item } = await this.item(instanceId, itemId);
        return this.tasks.assign(person(actor, `@assign ${item.elementId}`), itemId, assignment);
    }

    /** The case back at an item, as the case page's Restart does (the person, the case's policy). */
    async restart(actor: Actor | null, instanceId: string, itemId: string, data = {}) {
        return this.instances.restart(person(actor, '@restart'), instanceId, itemId, data);
    }

    /** The case's data changed from outside (no task): the application's. */
    async updateData(instanceId: string, data: any, _actor: Actor | null = null) {
        return this.instances.updateData(application(), instanceId, data);
    }

    /** A start event of a running case (an event sub-process, a second start): an application's message, or a person's. */
    async startEvent(actor: Actor | null, instanceId: string, elementId: string, data = {}, restart = false) {
        const user = actor?.userName ? secureUserOf(actor) : application();
        if (restart) return this.tasks.api.engine.startEvent({ id: instanceId }, elementId, data, user, { restart: true });
        return this.instances.startEvent(user, instanceId, elementId, data);
    }
}

/**
 * The engine's own tests (<name>.engine.feature: test/scenarios): the engine's calls as they are, as anyone, any data. What
 * they test is the engine, not what a person can do.
 */
export class EngineActions {
    constructor(readonly server) { }
    private qualified(actor: (Actor & { secure?: any }) | null, query) { return actor?.secure ? actor.secure.qualifyItems(query) : query; }
    async start(actor: Actor | null, model: string, { startNodeId, data = {}, engine = {} }: { startNodeId?: string | null; data?: any; only?: boolean; engine?: any } = {}) {
        return this.server.engine.start(model, data, startNodeId ?? null, actor?.userName ?? null, engine);
    }
    async complete(actor: Actor | null, instanceId: string, itemId: string, data = {}, engine = {}) {
        return this.server.engine.invoke(this.qualified(actor, { id: instanceId, 'items.id': itemId }), data, actor?.userName ?? null, engine);
    }
    async assign(actor: Actor | null, instanceId: string, itemId: string, assignment: Record<string, any>) {
        return this.server.engine.assign(this.qualified(actor, { id: instanceId, 'items.id': itemId }), null, assignment, actor?.userName ?? null);
    }
    async restart(actor: Actor | null, instanceId: string, itemId: string, data = {}) {
        return this.server.engine.restart(this.qualified(actor, { id: instanceId, 'items.id': itemId }), data, actor?.userName ?? null);
    }
    async updateData(instanceId: string, data: any, actor: Actor | null = null) {
        return this.server.engine.updateData(this.qualified(actor, { id: instanceId }), data, actor?.userName ?? null);
    }
    async startEvent(actor: Actor | null, instanceId: string, elementId: string, data = {}, restart = false) {
        return this.server.engine.startEvent(instanceId, elementId, data, actor?.userName ?? null, restart ? { restart: true } : {});
    }
}

/** What a recording notes of a person's step: who it needs, and the data no form of it has. */
export interface Recorded { command: 'start' | 'invoke' | 'assign' | 'restart'; who?: Actor; refused?: string }

/**
 * The engine's calls as before, noting for each person's step with no one acting who could do it (the task's assignee, a
 * user it is offered to, a group it is offered to) and the data a person could not give: what a scenario written before
 * 2027-01-02 needs to say (migrateLogins.ts writes it in).
 */
export class RecordingActions extends EngineActions {
    constructor(server, readonly note: (what: Recorded) => void, readonly acting: () => Actor | null) { super(server); }

    private async itemOf(instanceId: string, itemId: string) {
        const [instance] = await this.server.dataStore.findInstances({ id: instanceId }, 'full');
        return { instance, item: instance?.items?.find(i => i.id === itemId) };
    }
    private static whoFor(item): Actor {
        if (item?.assignee) return { userName: String(item.assignee) };
        const users = [item?.candidateUsers].flat().filter(Boolean);
        if (users.length) return { userName: String(users[0]) };
        const groups = [item?.candidateGroups].flat().filter(Boolean);
        if (groups.length) return { userName: 'tester', role: String(groups[0]) };
        return { userName: 'tester' };
    }

    async start(actor: Actor | null, model: string, options: any = {}) {
        const definition = await this.server.definitions.load(model).catch(() => null);
        const start = options.startNodeId || definition?.getStartNode()?.id;
        const node = start && definition ? definition.getNodeById(start) : null;
        const applications = !options.only && node?.def?.$type === 'bpmn:StartEvent' && node.def.eventDefinitions?.length;
        if (!applications) {
            const refused = definition && start && !options.only ? formRefuses(definition, start, options.data, {}) : null;
            // who may use that start event: a user or a group it names, or its lane (SecureUser.qualifyStartEvents)
            let who: Actor = { userName: 'tester' };
            if (!this.acting() && start) {
                const events = await this.server.definitions.findEvents({ 'events.elementId': start }).catch(() => []);
                const event = events.find(e => e.modelName === model && e.elementId === start);
                const users = [event?.candidateUsers].flat().filter(Boolean), groups = [event?.candidateGroups, event?.lane].flat().filter(Boolean);
                who = users.length ? { userName: String(users[0]) } : groups.length ? { userName: 'tester', role: String(groups[0]) } : who;
            }
            this.note({ command: 'start', ...(this.acting() ? {} : { who }), ...(refused ? { refused } : {}) });
            // as the one written in: what follows (an assignee from the starter) is as it will be
            if (!this.acting()) actor = who;
        }
        return super.start(actor, model, options);
    }
    async complete(actor: Actor | null, instanceId: string, itemId: string, data = {}, engine = {}) {
        const { instance, item } = await this.itemOf(instanceId, itemId);
        if (item?.type === 'bpmn:UserTask') {
            const definition = await this.server.definitions.loadFromInstance(instance);
            const refused = formRefuses(definition, item.elementId, data, { data: instance.data, assignee: item.assignee });
            const who = RecordingActions.whoFor(item);
            this.note({ command: 'invoke', ...(this.acting() ? {} : { who }), ...(refused ? { refused } : {}) });
            if (!this.acting()) actor = who;
        }
        return super.complete(actor, instanceId, itemId, data, engine);
    }
    async assign(actor: Actor | null, instanceId: string, itemId: string, assignment: Record<string, any>) {
        const { item } = await this.itemOf(instanceId, itemId);
        if (!this.acting()) { actor = RecordingActions.whoFor(item); this.note({ command: 'assign', who: actor }); }
        return super.assign(actor, instanceId, itemId, assignment);
    }
    async restart(actor: Actor | null, instanceId: string, itemId: string, data = {}) {
        if (!this.acting()) this.note({ command: 'restart', who: { userName: 'tester' } });
        return super.restart(actor, instanceId, itemId, data);
    }
}
