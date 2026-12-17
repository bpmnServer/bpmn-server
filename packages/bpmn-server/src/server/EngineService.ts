import crypto from 'node:crypto';
import { correlationFrom, runWithCorrelation } from '../common/correlation.js';
import http from 'node:http';
import path from 'node:path';
import { DMNEngine } from '../dmn/DMNEngine.js';
import { registrationsOf } from '../engine/AddOns.js';
import { formContext } from '../engine/Context.js';
import { canEncrypt } from '../connectors/Secrets.js';
import { Definition } from '../elements/Definition.js';
import type { IExecutionResult } from '../interfaces/engine.js';
import type { BPMNServer } from './BPMNServer.js';

/** A service by its name (`managerOf`, `hr.managerOf`), or a connector's operation (`hr/listEmployees`), called with this input and no case, as the user `as` (none: SYSTEM). */
export async function callService(server: any, name: string, input: Record<string, any> = {}, as?: string) {
    const started = Date.now();
    const done = (answer: Record<string, any>) => ({ ...answer, ms: Date.now() - started });
    try {
        const delegate = server.appDelegate;
        const user = { userName: as || 'SYSTEM', userGroups: [] as string[] };
        // a stand-in for the execution a service task runs in: what the delegate's services provider reads of it
        const standIn = { server, appDelegate: delegate, instance: { tenantId: undefined }, configuration: server.configuration, user, userName: user.userName };
        const context = { what: name, input, kind: 'service', instance: undefined, item: undefined, user };
        let owner: any = typeof delegate?.getServicesProvider === 'function' ? await delegate.getServicesProvider(standIn, context) : undefined;
        let method: any;
        let obj = owner;
        for (const part of String(name).split('.')) {
            if (typeof obj?.[part] === 'function') { method = obj[part]; owner = obj; }
            else if (typeof obj?.[part] === 'object') obj = obj[part];
        }
        // a connector's operation (`hr/listEmployees`): the call a service task makes for camunda:connector, as that user
        if (typeof method !== 'function' && String(name).indexOf('/') > 0 && typeof server.connectors?.call === 'function') {
            try {
                const { status, output } = await server.connectors.call(name, input, { actingAs: as ?? null });
                return done({ ok: true, output, status });
            }
            catch (error: any) {
                return done({ ok: false, error: { code: error?.code ?? 'CONNECTOR_FAILED', message: error?.message ?? String(error) } });
            }
        }
        if (typeof method !== 'function') return done({ ok: false, error: { code: 'NO_SERVICE', message: `The application has no service '${name}'` } });
        const output = await method.call(owner, input, context);
        // a service answers { bpmnError } for a failure a model catches: said as it is, not as a pass
        if (output && typeof output === 'object' && output.bpmnError) return done({ ok: false, output, error: { code: 'BPMN_ERROR', message: String(output.bpmnError) } });
        return done({ ok: true, output });
    }
    catch (error: any) {
        return done({ ok: false, error: { code: error?.code ?? 'SERVICE_FAILED', message: error?.message ?? String(error) } });
    }
}

/**
 * What an engine call answers from outside the engine: a JSON copy of where the instance stands, shaped as an execution was
 * read (`.id`, `.status`, `.instance`, with `instance.items` and `instance.tokens`). Nothing in it reaches a running
 * process, and it can cross a network as it is.
 */
/**
 * A decision of the models folder evaluated, as a business rule task does: `ref` is a file's name or a decision's id;
 * an add-on's by its tests' name (a policy: `LeaveApproval.policy`, `Cases.security-policy`), as the add-on says
 * (decisionByName). The engine's own (EngineService's invokeDecision, and a scenario's @evaluate, which runs in the engine).
 */
export async function invokeDecision(server: any, ref: string, data = {}) {
    const definitionsPath = server.configuration.definitionsPath;
    const own = registrationsOf(server).decisionLookups.map(lookup => lookup(ref, definitionsPath)).find(Boolean);
    const found = await DMNEngine.find(own?.folder ?? definitionsPath, own?.name ?? ref);
    const decision = await new DMNEngine().load(found.filePath, found.decision.id);
    return { decision: found.decision.id, file: path.basename(found.filePath), result: decision.evaluate(data) };
}

/** The application's delegate: its class, and the methods it defines itself (not those of bpmn-server's or bpmn-web's base). */
export function delegateFacts(delegate): { name: string | null; methods: string[] } {
    const found = new Set<string>();
    for (let o = Object.getPrototypeOf(delegate ?? {}); o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
        if (['WebAppDelegate', 'DefaultAppDelegate'].includes(o.constructor?.name)) break;
        // by descriptor: a getter (moddleOptions) is not run on the prototype
        for (const [key, d] of Object.entries(Object.getOwnPropertyDescriptors(o)))
            if (key !== 'constructor' && typeof d.value === 'function') found.add(key);
    }
    return { name: delegate?.constructor?.name ?? null, methods: [...found].sort() };
}

export function executionResult(execution): IExecutionResult {
    const { id, name, status, userName, operation, errors, action, instance } = execution;
    return JSON.parse(JSON.stringify({
        id, name, status, userName, operation, errors, action, instance,
        execution: { id, name, status },
    }));
}

/** An answer that may have no execution (no one waited for a message) or several (a signal's). */
function result(answer) {
    if (Array.isArray(answer)) return answer.map(result);
    return answer?.instance ? executionResult(answer) : answer;
}

/** A services provider's names, a level into its objects; what its delegate and the like hold is not a service. */
function serviceNames(provider): string[] {
    const namesOf = (object) => {
        const found = new Set<string>();
        for (let at = object; at && at !== Object.prototype && at !== Function.prototype; at = Object.getPrototypeOf(at))
            for (const key of Object.getOwnPropertyNames(at))
                if (key !== 'constructor' && key !== 'appDelegate' && !key.startsWith('_')) found.add(key);
        return [...found];
    };
    const names = [];
    if (!provider || typeof provider !== 'object') return names;
    for (const name of namesOf(provider)) {
        let value;
        try { value = provider[name]; } catch { continue; }
        if (typeof value === 'function') names.push(name);
        else if (value && typeof value === 'object' && !Array.isArray(value))
            for (const inner of namesOf(value))
                if (typeof value[inner] === 'function') names.push(`${name}.${inner}`);
    }
    return names;
}

/**
 * Everything outside the engine can ask of it, each answering data. It is the whole door, in this process or over the network:
 * what is not here can't be asked.
 */
export function engineCalls(server: BPMNServer): Record<string, (...args: any[]) => Promise<any>> {
    const engine = server.engine as any;
    const running = (method: string) => async (...args: any[]) => result(await engine[method](...args));
    return {
        start: running('start'),
        get: running('get'),
        cancel: running('cancel'),
        retry: running('retry'),
        restart: running('restart'),
        invoke: running('invoke'),
        assign: running('assign'),
        startEvent: running('startEvent'),
        throwMessage: running('throwMessage'),
        throwSignal: running('throwSignal'),
        updateData: running('updateData'),
        evaluateConditions: running('evaluateConditions'),
        upgrade: async (...args) => engine.upgrade(...args),
        upgradeRunning: async (...args) => engine.upgradeRunning(...args),
        stuckJoins: async (query = {}) => engine.stuckJoins(query),
        status: async () => engine.status(),
        deleteInstances: async (query) => engine.deleteInstances(query),
        tagInstance: async (instanceId: string, tag) => engine.tagInstance(instanceId, tag),
        appendDecisions: async (instanceId: string, decisions) => engine.appendDecisions(instanceId, decisions),
        appendOutbox: async (instanceId: string, entries) => engine.appendOutbox(instanceId, entries),
        // the locks are the engine's (docs/design/engine-isolation.md): released and claimed here, not by the host
        /** An administrator's release: one instance's lock (`id`), or every lock (none). */
        releaseLocks: async (id?: string) => {
            const locker = server.dataStore.locker as any;
            if (typeof locker.delete !== 'function') throw new Error("This lock manager cannot release other servers' locks");
            await locker.delete(id ? { id } : {});
            return true;
        },
        /** A short claim of one key (a task being claimed through the API): whether this caller has it. */
        claim: async (key: string) => server.dataStore.locker.claim(key),
        /**
         * The engine's stores set up (their indexes; connectors kept whole before written out), and with `rebuild` its
         * index of the models made again from their files (a model changed since it was indexed): at setup, at start.
         */
        install: async ({ rebuild = false }: { rebuild?: boolean } = {}) => {
            await server.dataStore.install();
            await server.definitions.install();
            await server.connectors?.install();
            if (rebuild) await server.definitions.rebuild();
            return true;
        },
        // the models' files are model access's; the engine's index of them (start events, timers, messages) is its own,
        // told here what changed (docs/design/engine-isolation.md)
        modelSaved: async (name: string) => { await (server.definitions as any).indexModel(name); return true; },
        modelRemoved: async (name: string) => { await (server.definitions as any).unindexModel(name); return true; },
        modelRenamed: async (name: string, newName: string) => { await (server.definitions as any).renameIndex(name, newName); return true; },
        // a connector's key and its test are this server's, the engine's: encrypted and kept here (SECRETS_KEY)
        setConnectorKey: async (id: string, key: string, userName?: string) => server.connectors.storeKey(id, key, userName),
        clearConnectorKey: async (id: string) => server.connectors.forgetKey(id),
        /** A connector removed (its file, by model access): its key and test here go too. */
        connectorRemoved: async (id: string) => server.connectors.forget(id),
        testConnector: async (id: string, operationId?: string, input = {}) => server.connectors.test(id, operationId, input),
        releaseClaim: async (key: string) => { await server.dataStore.locker.release(`claim:${key}`); return true; },
        /**
         * Cases' labels by the application's instanceLabel hook (#295): its code, so here; for many cases at once, one
         * call. Each answer is the hook's text, or null (no hook, nothing said, or it failed).
         */
        instanceLabels: async (instances: any[]) => {
            const delegate = server.appDelegate as any;
            if (typeof delegate?.instanceLabel !== 'function') return (instances ?? []).map(() => null);
            return Promise.all((instances ?? []).map(async instance => {
                try { const text = await delegate.instanceLabel(instance); return text ? String(text) : null; }
                catch (error) { server.logger?.warn?.(`instanceLabel failed for ${instance?.id}: ${error?.message ?? error}`); return null; }
            }));
        },
        /**
         * A form field's choices (addons/forms/FormLookup.ts; docs/design/form-lookups.md): the source its list or lookup
         * names in the model, the application's service or a connector's operation, is called here, where the
         * application's code and the connectors' keys are. The host has decided who may ask, and the criteria.
         */
        formChoices: async (processName: string, elementId: string, fieldId: string, criteria = {}, context = {}) => {
            const definition = await server.definitions.load(processName);
            const field = (definition.getNodeInfo(elementId)?.fields ?? []).find(f => f.id === fieldId);
            // the field's context (docs/design/context-object.md): kind form; a task's case and item, read here
            const instance = (context as any)?.instanceId ? await server.dataStore.findInstance({ id: (context as any).instanceId }, 'full').catch(() => undefined) : undefined;
            const item = instance?.items?.find(i => i.id === (context as any)?.taskId);
            const asked = formContext(fieldId, criteria, { ...context, instance, item, element: definition.getNodeById?.(elementId) });
            // the add-ons' (engine/AddOns.ts): the Forms add-on's lists and lookups
            for (const provider of field ? registrationsOf(server).fieldChoices : []) {
                const choices = await provider.choices(server, field, criteria, asked);
                if (choices) return choices;
            }
            throw Object.assign(new Error(`The form of '${elementId}' has no field '${fieldId}' with a list or a lookup`), { code: 'NO_CHOICES' });
        },
        /** A decision of the models folder evaluated, as a business rule task does: `ref` is a file's name or a decision's id. */
        invokeDecision: (ref: string, data = {}) => invokeDecision(server, ref, data),
        /**
         * One of the application's services called on its own, with no model and no case: the same lookup and call as a
         * service task's (the delegate's services provider, the service by its dotted name), as the user it is told (`as`: who
         * the request is for; none: SYSTEM). To test an integration point (managerOf, recordLeave, notifyUsers) before any
         * model, in a test environment, where what it writes is the test data's. Answers { ok, output | error, ms }; a service
         * that needs a case's item says so, as its own error.
         */
        callService: (name: string, input = {}, as?: string) => callService(server, name, input, as),
        /** What is being run now. */
        live: async () => (server.cache.list() || []).map(execution => {
            const answer: any = executionResult(execution);
            answer.currentItem = execution.item?.id;
            answer.currentElement = execution.item?.elementId;
            answer.execution.data = answer.instance.data;
            return answer;
        }),
        /** What reading and checking a model needs of the application: its extensions, its services' names. */
        facts: async () => {
            let provider = null;
            try { provider = await server.appDelegate.getServicesProvider(null); }
            catch { /* a provider that needs a running execution */ }
            // connectorKeys: whether a connector's key can be stored here (SECRETS_KEY is the engine's)
            // delegate: the application's class and the methods it defines (the Settings page)
            // instanceLabel: whether the application labels cases in code (asked with instanceLabels)
            return { moddleOptions: server.appDelegate.moddleOptions, services: serviceNames(provider), connectorKeys: canEncrypt(), delegate: delegateFacts(server.appDelegate),
                instanceLabel: typeof (server.appDelegate as any).instanceLabel === 'function' };
        },
        /** The application's own checks of a model (appDelegate.verifyModel): its code, so here. */
        checkModel: async (name: string, source: string) => {
            const delegate = server.appDelegate as any;
            if (typeof delegate.verifyModel !== 'function') return [];
            const definition = new Definition(name, source, {
                logger: server.logger, appDelegate: { moddleOptions: delegate.moddleOptions }, listener: { emit: async () => { } },
            } as any);
            await definition.load();
            return delegate.verifyModel({ name, source, definition });
        },
    };
}

const same = (a: string, b: string) => {
    const hash = (text: string) => crypto.createHash('sha256').update(text).digest();
    return crypto.timingSafeEqual(hash(a), hash(b));
};

const MAX_BODY = 50 * 1024 * 1024;

/**
 * Serves `engineCalls` to the one who launched the server: POST /engine/call { method, args }, with the key in `x-engine-key`.
 * Private: it listens on this machine alone unless told otherwise, and no one but the host is to reach it.
 * `calls` adds to what can be asked (bpmn-web's tests): they run in here, and answer data as the rest do.
 */
export function startEngineService(server: BPMNServer, { port = 3001, host = '127.0.0.1', key, calls: added }: { port?: number; host?: string; key: string; calls?: (server: BPMNServer) => Record<string, (...args: any[]) => Promise<any>> }): Promise<http.Server> {
    if (!key) throw new Error('The engine needs a key that only its host knows: set ENGINE_KEY');
    const calls = { ...engineCalls(server), ...added?.(server) };
    const send = (response, status: number, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
    };
    const service = http.createServer((request, response) => {
        if (request.method !== 'POST' || request.url !== '/engine/call') return send(response, 404, { error: { message: 'Not found' } });
        if (!same(String(request.headers['x-engine-key'] ?? ''), key)) return send(response, 401, { error: { message: 'Not allowed' } });
        const chunks = [];
        let size = 0;
        request.on('data', chunk => {
            size += chunk.length;
            // read to its end, kept nowhere: cut off, the caller would get a broken connection and not this answer
            if (size <= MAX_BODY) chunks.push(chunk);
            else chunks.length = 0;
        });
        request.on('end', async () => {
            if (size > MAX_BODY) return send(response, 413, { error: { message: 'Too large' } });
            let method, args;
            try {
                ({ method, args = [] } = JSON.parse(Buffer.concat(chunks).toString('utf8')));
            }
            catch {
                return send(response, 400, { error: { message: 'Not JSON' } });
            }
            if (!Object.hasOwn(calls, method) || !Array.isArray(args)) return send(response, 404, { error: { message: `No call '${method}'` } });
            try {
                // the host's request chain, as it sent it: what the engine does and calls goes on under it (common/correlation.ts)
                send(response, 200, { result: await runWithCorrelation(correlationFrom(request.headers), () => calls[method](...args)) });
            }
            catch (error) {
                send(response, 200, { error: { name: error?.name, message: error?.message ?? String(error), code: error?.code, status: error?.status, ...(error?.details ? { details: error.details } : {}) } });
            }
        });
    });
    return new Promise((resolve, reject) => {
        service.once('error', reject);
        service.listen(port, host, () => resolve(service));
    });
}
