/*
 * Tests as Gherkin (docs/design/gherkin-testing.md), run whole in the engine: runFeature is what its call runs.
 *
 * A step is [subject] @command [arguments] [as :name], with a data table or a doc string. An element is the model's, an item
 * the instance's. What a scenario holds by name is the thing, not a copy: a :name is read again whenever it is looked at.
 * Results are in Cucumber's JSON format.
 */
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { AstBuilder, compile, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { IdGenerator } from '@cucumber/messages';
import { runSandboxed, SandboxScriptHandler, SecureUser, invokeDecision, callService, type StubSet } from 'bpmn-server';
import { notificationsOf } from '../addons/index.js';
import { matched, outputAt } from './decisionTests.js';
import { compare, valueAt, type ScenarioStub } from './scenarios.js';
import { peopleTable } from '../addons/policies/rules/testing.js';
import { TestActions, EngineActions, RecordingActions, ScenarioError, type Actor, type Recorded } from './actions.js';

const NAME = '("[^"]+"|\\S+)';
const unquoted = (name: string) => name.replace(/^"|"$/g, '');
const WAIT = { within: 30_000, every: 200 };
const SECONDS = { second: 1, minute: 60, hour: 3600 };
const STUB_FAILED = '@stub-failed:';
const clone = value => JSON.parse(JSON.stringify(value ?? null));
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** JavaScript statements with copies of `values`, under the server's script handler; its `return` is the answer. */
async function runCode(server, values: Record<string, any>, body: string, name: string) {
    if (server.scriptHandler instanceof SandboxScriptHandler)
        return (await runSandboxed(values, body, { name, timeLimit: 1000 })).result;
    // vm's timeout stops a loop, not a promise that never settles
    let timer;
    const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${name} did not finish within 1000 ms`)), 1000); });
    return Promise.race([vm.runInNewContext(`(async () => {\n${body}\n})()`, clone(values), { timeout: 1000, filename: name }), limit]).finally(() => clearTimeout(timer));
}

class Scenario {
    names: Record<string, { instanceId?: string; itemId?: string; model?: string; result?: any; evaluated?: boolean; called?: boolean }> = {};
    context = {};
    /** who the steps act as (a person's step needs one: actions.ts); with a role, they find only what is offered to them */
    user: (Actor & { secure?: any }) | null = null;
    qualified(query) { return this.user?.secure ? this.user.secure.qualifyItems(query) : query; }
    stubs: StubSet = { services: {}, timers: {} };
    /** a stub's fail(): the scenario failed, whatever the model did with it */
    stubFailure: string | null = null;
    current: { instance?: string; item?: string } = {};

    /** how its steps act: as a person, through the API (a model's tests); or, the engine's own tests, by the engine's calls */
    readonly act: TestActions | EngineActions;
    /** the step running: its line in the source (a recording notes by it) */
    line = 0;
    constructor(private readonly server, direct = false, record?: (line: number, what: Recorded) => void) {
        this.act = record ? new RecordingActions(server, what => record(this.line, what), () => this.user) : direct ? new EngineActions(server) : new TestActions(server);
    }

    async instanceOf(name: string) {
        const held = this.names[name];
        if (!held) throw new Error(`nothing is named :${name}`);
        const [instance] = await this.server.dataStore.findInstances({ id: held.instanceId }, 'full');
        if (!instance) throw new Error(`the instance of :${name} is not there`);
        return { held, instance };
    }

    /** What a :name is now: an instance, or an item of its instance. */
    async read(name: string) {
        const { held, instance } = await this.instanceOf(name);
        if (!held.itemId) return instance;
        const item = instance.items.find(i => i.id === held.itemId);
        if (!item) throw new Error(`the item of :${name} is not there`);
        return item;
    }

    /** What expressions can read: copies. */
    async values() {
        const instance = this.current.instance ? await this.read(this.current.instance) : null;
        const item = this.current.item ? await this.read(this.current.item) : null;
        return clone({ data: instance?.data ?? {}, instance, item, context: this.context, now: new Date().toISOString() });
    }

    async expression(text: string) {
        return runCode(this.server, await this.values(), `return (${text});`, 'expression');
    }

    /** A value in a step or a table: an expression, a quoted string, or what it reads as. */
    async value(text: string) {
        const value = text.trim();
        const expression = /^\$\{([\s\S]*)\}$/.exec(value);
        if (expression) return this.expression(expression[1]);
        try { return JSON.parse(value); }
        catch { return /^".*"$/.test(value) ? value.slice(1, -1) : value; }
    }

    async table(rows): Promise<Record<string, any>> {
        const answer = {};
        for (const { cells } of rows ?? []) {
            if (cells.length !== 2) throw new Error('a table here has two columns: a name and its value');
            answer[cells[0].value] = await this.value(cells[1].value);
        }
        return answer;
    }

    /**
     * The one item a query finds, as this scenario's user can see it; none, or several, is the step's failure. `item.x` in
     * the fields is the item's x; the others are the instance's, as the engine's queries name them. With `first`, the first
     * of several is meant.
     */
    async findItem(element: string | null, name: string | null, fields: Record<string, any>, first = false) {
        const query: any = {};
        if (name) query.id = (await this.instanceOf(name)).held.instanceId;
        if (element) query['items.elementId'] = element;
        for (const [field, value] of Object.entries(fields))
            query[field.startsWith('item.') ? 'items.' + field.slice('item.'.length) : field] = value;
        const found = await this.server.dataStore.findItems(this.qualified(query));
        if (found.length === 1 || (first && found.length)) return found[0];
        const seen = found.map(i => `${i.elementId} ${i.status}${i.itemKey ? ` key ${i.itemKey}` : ''}`).join(', ');
        const what = `${element ?? 'item'}${name ? ` in :${name}` : ''}`;
        throw new Error(`${what}: found ${found.length} items, not one${seen ? `: ${seen}` : ''}${this.user ? ` (as ${this.user.userName})` : ''}`);
    }

    async checkStubs(model: string) { return checkStubs(this.server, model, this.stubs); }

    /** Whether a statement of @check or @wait holds, and what it read. */
    async holds(statement: string, rows?): Promise<{ ok: boolean; said: string }> {
        const counted = /^(instances|items) (\d+)$/.exec(statement);
        if (counted) {
            const query = await this.table(rows);
            const found = await (counted[1] === 'items' ? this.server.dataStore.findItems(query) : this.server.dataStore.findInstances(query, 'summary'));
            return { ok: found.length === Number(counted[2]), said: `found ${found.length}` };
        }
        // "for me": only the items the user of @login may take (assignee, candidates): who may do what
        const has = new RegExp(`^:(\\w+) has (\\d+) items(?: of element:${NAME})?(?: with status ("[^"]*"))?( for me)?$`).exec(statement);
        if (has) {
            const { instance } = await this.instanceOf(has[1]);
            const element = has[3] && unquoted(has[3]);
            const status = has[4] && JSON.parse(has[4]);
            let items = instance.items.filter(i => (!element || i.elementId === element) && (!status || i.status === status));
            if (has[5]) {
                const mine = new Set((await this.server.dataStore.findItems(this.qualified({ id: instance.id }))).map(i => i.id));
                items = items.filter(i => mine.has(i.id));
            }
            return { ok: items.length === Number(has[2]), said: `it has ${items.length}${has[5] ? ` for ${this.user?.userName ?? 'no one'}` : ''}` };
        }
        // an element's item: its first, or its latest
        const ofElement = new RegExp(`^:(\\w+) (last )?element:${NAME} ([\\w.]+) (is not|is|<>|>=|<=|=|>|<) (.+)$`).exec(statement);
        if (ofElement) {
            const { instance } = await this.instanceOf(ofElement[1]);
            const element = unquoted(ofElement[3]);
            const items = instance.items.filter(i => i.elementId === element).sort((a, b) => a.seq - b.seq);
            const item = ofElement[2] ? items[items.length - 1] : items[0];
            if (!item) return { ok: false, said: `${element} has not run` };
            const actual = valueAt(item, ofElement[4]);
            const op = { is: '=', 'is not': '<>' }[ofElement[5]] ?? ofElement[5];
            return { ok: compare(actual, op, await this.value(ofElement[6])), said: `${element} ${ofElement[4]} is ${JSON.stringify(actual)}` };
        }
        // whom a notification went to (all of them, in any order), with its template, at an element
        const notified = new RegExp(`^:(\\w+) notified (\\[.*?\\]|"[^"]*")(?: with template ("[^"]*"))?(?: at element:${NAME})?$`).exec(statement);
        if (notified) {
            const { instance } = await this.instanceOf(notified[1]);
            const to = [JSON.parse(notified[2])].flat().map(String).sort();
            const template = notified[3] && JSON.parse(notified[3]);
            const element = notified[4] && unquoted(notified[4]);
            const made = (await notificationsOf(this.server, instance.id)).filter(n => (!element || n.elementId === element) && (!template || n.template === template));
            const ok = made.some(n => { const x = [...n.to].map(String).sort(); return x.length === to.length && x.every((v, i) => v === to[i]); });
            return { ok, said: made.length ? `notified ${made.map(n => n.to.join(', ')).join('; ')}` : 'notified no one' };
        }
        const expression = /^\$\{([\s\S]*)\}$/.exec(statement);
        if (expression) {
            const value = await this.expression(expression[1]);
            return { ok: !!value, said: `${expression[1]} is ${JSON.stringify(value)}` };
        }
        const passed = new RegExp(`^:(\\w+) passed element:${NAME}(?: (\\d+) times?)?(?: with status (".*"))?$`).exec(statement);
        if (passed) {
            const { instance } = await this.instanceOf(passed[1]);
            const element = unquoted(passed[2]);
            const status = passed[4] && JSON.parse(passed[4]);
            const runs = instance.items.filter(i => (i.elementId === element || i.name === element) && (!status || i.status === status)).length;
            return { ok: passed[3] !== undefined ? runs === Number(passed[3]) : runs > 0, said: `${element} ran ${runs} times` };
        }
        const compared = /^:(\w+) ((?:[\w.]|"[^"]*")+) (is not|is|<>|>=|<=|=|>|<) (.+)$/.exec(statement);
        if (!compared) throw new Error(`can not read '${statement}'`);
        const [, name, written, words, text] = compared;
        const path = written.replace(/"/g, '');
        const op = { is: '=', 'is not': '<>' }[words] ?? words;
        const held = this.names[name];
        // a service's answer ({ ok, output, error }): read as it is
        const actual = held?.called ? valueAt(held.result, path) : held?.evaluated
            ? path === 'rules' ? matched(held.result) : outputAt(held.result, path.replace(/^output\./, ''))
            : valueAt(await this.read(name), path);
        return { ok: compare(actual, op, await this.value(text)), said: `${path} is ${JSON.stringify(actual)}` };
    }
}

type Step = { subject: string; rest: string; rows: any[] | undefined; doc: string | undefined };

/** The commands, each with what it does to the scenario, by way of the engine's calls. */
/** A stub that names nothing in the model, or in what the model calls, would leave the real one running. */
export async function checkStubs(server, model: string, stubs: StubSet) {
    const sources = [];
    const add = async (name: string) => {
        if (sources.some(s => s.name === name)) return;
        const source = await server.definitions.getSource(name);
        sources.push({ name, source });
        for (const [, called] of source.matchAll(/calledElement="([^"]+)"/g)) await add(called);
    };
    await add(model);
    const has = (pattern: string) => sources.some(({ source }) => new RegExp(pattern).test(source));
    const quoted = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const name of Object.keys(stubs.services))
        // a task's service: its implementation or delegate expression, or (Camunda 8) its job type, which is the service's name
        if (!has(`(?:implementation|delegateExpression)="${quoted(name)}"`) && !has(`<zeebe:taskDefinition\\b[^>]*\\btype="${quoted(name)}"`))
            throw new Error(`@stub service:${name}: no task of ${model} calls it`);
    for (const name of Object.keys(stubs.timers))
        if (!has(`\\bid="${quoted(name)}"`)) throw new Error(`@stub timer:${name}: no such timer in ${model}`);
}

/**
 * A stub service: its code runs in the sandbox with `input` and `data`, and returns the service's answer. A `fail(message)`
 * in it fails the test (`failed` is told), whatever the model does with a service's error.
 */
export function stubService(server, name: string, doc: string, failed: (message: string) => void) {
    const code = `const fail = message => { throw new Error(${JSON.stringify(STUB_FAILED)} + message); };\n${doc}`;
    return async (input, data) => {
        try {
            return await runCode(server, { input: input ?? {}, data: data ?? {} }, code, `stub ${name}`);
        }
        catch (error) {
            const message = String(error?.message ?? error);
            const at = message.indexOf(STUB_FAILED);
            if (at < 0) throw error;
            failed(message.slice(at + STUB_FAILED.length));
            throw new Error(message.slice(at + STUB_FAILED.length));
        }
    };
}

/**
 * The stubs of a Test tab scenario (`stubs`: a service's code, a timer's seconds) as the engine's: for its instances alone.
 * `failed` is told a stub's fail().
 */
export function stubSetOf(server, stubs: ScenarioStub[] | undefined, failed: (message: string) => void): StubSet {
    const set: StubSet = { services: {}, timers: {} };
    for (const stub of stubs ?? []) {
        if ('service' in stub && stub.service) set.services[stub.service] = stubService(server, stub.service, stub.code ?? 'return {};', failed);
        else if ('timer' in stub && stub.timer) set.timers[stub.timer] = Number(stub.seconds) || 0;
    }
    return set;
}

const COMMANDS: Record<string, (server, scenario: Scenario, step: Step) => Promise<void>> = {
    /** Who the next steps act as. Not a sign-in: there is no session; the engine's rules for that user apply. */
    async login(_server, scenario, { subject, rest }) {
        const who = /^user:(\S+)$/.exec(subject);
        const roles = /^with role of "([^"]*)"$/.exec(rest);
        if (!who || (rest && !roles)) throw new Error('@login: user:<name> @login, or with role of "<role>"');
        scenario.user = { userName: who[1], ...(roles ? { role: roles[1], secure: new SecureUser({ userName: who[1], userGroups: [roles[1]], tenantId: null }, { enforceSecurity: true }) } : {}) };
    },

    async start(server, scenario, step) {
        const { rest, rows } = step;
        // "... is refused": the step holds when the start fails (the engine refusing, a listener or script throwing)
        const refused = / is refused$/.exec(rest);
        if (refused) {
            const asked = rest.slice(0, refused.index);
            // a model that is not there is the step's failure, not a refusal
            const named = new RegExp(`^process:${NAME}`).exec(asked);
            if (named) await server.definitions.getSource(unquoted(named[1]));
            try { await COMMANDS.start(server, scenario, { ...step, rest: asked }); }
            catch (error) { if (error instanceof ScenarioError) throw error; return; }
            throw new Error(`@start ${asked}: it started, not refused${scenario.user ? ` (as ${scenario.user.userName})` : ''}`);
        }
        const match = new RegExp(`^process:${NAME}(?: at element:${NAME})?( only)?(?: as :(\\w+))?$`).exec(rest);
        if (!match) throw new Error('@start: @start process:<name> as :<name>');
        const model = unquoted(match[1]);
        const at = match[2] ? unquoted(match[2]) : null;
        await scenario.checkStubs(model);
        const instanceId = `test-${randomUUID()}`;
        server.testStubs.add(instanceId, scenario.stubs);
        // kept with the instance: what is stubbed stays uncalled if it outlives this test, or this engine
        const stubbed = Object.keys(scenario.stubs.services);
        // as the person of @login, through the API, with the start form's data only (actions.ts)
        await scenario.act.start(scenario.user, model, { startNodeId: at, data: await scenario.table(rows), only: !!match[3],
            engine: { instanceId, flags: { ...(stubbed.length ? { stubbed } : {}), savePoints: true, saveLogs: true, ...(match[3] ? { only: at } : {}) } } });
        const name = match[4] ?? `start-${instanceId}`;
        scenario.names[name] = { instanceId, model };
        scenario.current.instance = name;
    },

    /** A decision evaluated with the table as its input; what it answered is kept by name, for @check. */
    async evaluate(server, scenario, { rest, rows }) {
        const match = new RegExp(`^decision:${NAME} as :(\\w+)$`).exec(rest);
        if (!match) throw new Error('@evaluate: @evaluate decision:<name> as :<name>');
        // in the engine, where the scenario runs: the decision of its models folder (EngineService's invokeDecision)
        const { result } = await invokeDecision(server, unquoted(match[1]), await scenario.table(rows));
        scenario.names[match[2]] = { result, evaluated: true };
    },

    /**
     * One service, on its own, with no model and no case: a method of the application's services (`managerOf`, `hr.managerOf`)
     * or a connector's operation (`hr/listEmployees`), as the user of @login (none: SYSTEM). The input is the table, or a JSON
     * doc string; the answer is kept by name for @check: `ok`, `output.x`, `error.code`, `error.message`, `ms`.
     */
    async call(server, scenario, { rest, rows, doc }) {
        const match = new RegExp(`^service:${NAME}(?: as :(\\w+))?$`).exec(rest);
        if (!match) throw new Error('@call: @call service:<name> as :<name>, its input a table or a doc string of JSON');
        let input;
        try { input = doc !== undefined ? JSON.parse(doc) : await scenario.table(rows); }
        catch (error) { throw new Error(`@call: the input is not JSON (${error.message})`); }
        const answer = await callService(server, unquoted(match[1]), input, scenario.user?.userName);
        scenario.names[match[2] ?? 'answer'] = { result: answer, called: true };
    },

    async find(_server, scenario, { rest, rows }) {
        const match = new RegExp(`^(?:element:${NAME}|item)(?: in :(\\w+))? as :(\\w+)$`).exec(rest);
        if (!match) throw new Error('@find: @find element:<id> in :<instance> as :<name>');
        const item = await scenario.findItem(match[1] ? unquoted(match[1]) : null, match[2] ?? null, await scenario.table(rows));
        scenario.names[match[3]] = { instanceId: item.instanceId ?? scenario.names[match[2]]?.instanceId, itemId: item.id };
        scenario.current.item = match[3];
    },

    /** An item found before; or the short form, which finds an element's waiting item. */
    async invoke(server, scenario, step) {
        const { rest, rows } = step;
        // "... is refused": the step holds when the invoke fails (no item this user may take, the engine refusing)
        const refused = / is refused$/.exec(rest);
        if (refused) {
            const asked = rest.slice(0, refused.index);
            try { await COMMANDS.invoke(server, scenario, { ...step, rest: asked }); }
            catch (error) { if (error instanceof ScenarioError) throw error; return; }
            throw new Error(`${asked}: it was done, not refused${scenario.user ? ` (as ${scenario.user.userName})` : ''}`);
        }
        const data = await scenario.table(rows);
        const named = /^:(\w+)$/.exec(rest);
        const short = new RegExp(`^(first )?element:${NAME}(?: key "([^"]*)")? in :(\\w+)(?: as :(\\w+))?( no wait)?$`).exec(rest);
        let target, options;
        if (named) {
            const held = scenario.names[named[1]];
            if (!held?.itemId) throw new Error(`:${named[1]} is not an item`);
            target = held;
        }
        else if (short) {
            const item = await scenario.findItem(unquoted(short[2]), short[4], { 'item.status': 'wait', ...(short[3] !== undefined ? { 'item.itemKey': short[3] } : {}) }, !!short[1]);
            target = { instanceId: scenario.names[short[4]].instanceId, itemId: item.id };
            if (short[5]) {
                scenario.names[short[5]] = target;
                scenario.current.item = short[5];
            }
            if (short[6]) options = { noWait: true };
        }
        else throw new Error('@invoke: @invoke :<item>, or @invoke element:<id> in :<instance> as :<name>');
        // a task as the person of @login, with its form's data only; an event or a receive task as the application (actions.ts)
        await scenario.act.complete(scenario.user, target.instanceId, target.itemId, data, options ?? {});
    },

    /** Who an item is for: the table is the assignment. */
    async assign(server, scenario, { rest, rows }) {
        const held = scenario.names[/^:(\w+)$/.exec(rest)?.[1]];
        if (!held?.itemId) throw new Error('@assign: @assign :<item>');
        await scenario.act.assign(scenario.user, held.instanceId, held.itemId, await scenario.table(rows));
    },

    /** The instance back at an item. */
    async restart(server, scenario, { rest, rows }) {
        const held = scenario.names[/^:(\w+)$/.exec(rest)?.[1]];
        if (!held?.itemId) throw new Error('@restart: @restart :<item>');
        await scenario.act.restart(scenario.user, held.instanceId, held.itemId, await scenario.table(rows));
    },

    /** The instance's data changed from outside, no task completed (the application's): its conditional events are checked. */
    async update(server, scenario, { rest, rows }) {
        const match = /^:(\w+)$/.exec(rest);
        if (!match) throw new Error('@update: @update :<instance>, with the fields to change in a table');
        const { held } = await scenario.instanceOf(match[1]);
        await scenario.act.updateData(held.instanceId, await scenario.table(rows), scenario.user);
    },

    /** A start event of an instance; `restart` for one that has ended. */
    async startEvent(server, scenario, { rest, rows }) {
        const match = new RegExp(`^element:${NAME} in :(\\w+)( restart)?$`).exec(rest);
        if (!match) throw new Error('@startEvent: @startEvent element:<id> in :<instance>');
        const { held } = await scenario.instanceOf(match[2]);
        await scenario.act.startEvent(scenario.user, held.instanceId, unquoted(match[1]), await scenario.table(rows), !!match[3]);
    },

    async check(_server, scenario, { rest, rows }) {
        const { ok, said } = await scenario.holds(rest, rows);
        if (!ok) throw new Error(`${rest}: ${said}`);
    },

    async wait(_server, scenario, { rest, rows }) {
        const within = /^(.*) within (\d+) (second|minute|hour)s?$/.exec(rest);
        const statement = within ? within[1] : rest;
        const limit = within ? Number(within[2]) * SECONDS[within[3]] * 1000 : WAIT.within;
        const deadline = Date.now() + limit;
        for (;;) {
            const { ok, said } = await scenario.holds(statement, rows);
            if (ok) return;
            if (Date.now() > deadline) throw new Error(`${statement}: still ${said} after ${limit / 1000} seconds`);
            await sleep(WAIT.every);
        }
    },

    /**
     * The people, for this scenario's instances alone: the directory a policy asks (who is an auditor, whose manager is
     * who), in place of the application's. A row each: name, groups (a comma between), manager, and any attribute.
     */
    async resources(server, scenario, { rows }) {
        if (!rows?.length || rows.length < 2) throw new Error('the resources: a table, its header (name | groups | manager) and a row a person');
        scenario.stubs.resources = peopleTable(rows.map(r => r.cells.map(c => c.value)))
            .map(p => ({ ...p, groups: String(p.groups ?? '').split(',').map(g => g.trim()).filter(Boolean) }));
    },

    /** A service's code or a timer's time, for this scenario's instances alone. */
    async stub(server, scenario, { rest, doc }) {
        const service = new RegExp(`^service:${NAME} with$`).exec(rest);
        const timer = new RegExp(`^timer:${NAME} with (\\d+) (second|minute|hour)s?$`).exec(rest);
        if (timer) {
            scenario.stubs.timers[unquoted(timer[1])] = Number(timer[2]) * SECONDS[timer[3]];
            return;
        }
        if (!service || doc === undefined) throw new Error('@stub: @stub service:<name> with, and its code as a doc string; or @stub timer:<id> with 5 seconds');
        scenario.stubs.services[unquoted(service[1])] = stubService(server, unquoted(service[1]), doc, failed => { scenario.stubFailure = failed; });
    },

    /** Statements, for what a table can not say: `context` is what stays for the next steps. */
    async script(server, scenario, { doc }) {
        if (doc === undefined) throw new Error('@script: its code is a doc string');
        scenario.context = await runCode(server, await scenario.values(), `${doc}\nreturn context;`, 'script');
    },
};

function parseStep(text: string, argument): Step & { command: string } {
    // `the resources:` and a table: the people, as a policy's tests name them
    if (/^the resources:?$/i.test(text.trim())) return { subject: '', command: 'resources', rest: '', rows: argument?.dataTable?.rows, doc: undefined };
    const match = /^(.*?)@(\w+)\s*(.*)$/s.exec(text);
    if (!match) throw new Error(`no @command in '${text}'`);
    return { subject: match[1].trim(), command: match[2], rest: match[3].trim(), rows: argument?.dataTable?.rows, doc: argument?.docString?.content };
}

function parse(source: string, uri: string) {
    const document = new Parser(new AstBuilder(IdGenerator.uuid()), new GherkinClassicTokenMatcher()).parse(source);
    const keywords = new Map<string, string>();
    const lines = new Map<string, number>();
    const collect = steps => (steps ?? []).forEach(step => { keywords.set(step.id, step.keyword); lines.set(step.id, step.location?.line ?? 0); });
    for (const child of document.feature?.children ?? []) {
        collect(child.background?.steps);
        collect(child.scenario?.steps);
        for (const inner of child.rule?.children ?? []) {
            collect(inner.background?.steps);
            collect(inner.scenario?.steps);
        }
    }
    return { feature: document.feature, pickles: compile(document, uri, IdGenerator.uuid()), keywords, lines };
}

/**
 * Runs a feature's scenarios, one after another: Cucumber's JSON for one feature. In here, a test acts as a person does,
 * through the API's operations (actions.ts), and reads the engine's JSON copies; what is in the steps, stubs and expressions runs in the handler
 * of the server's scripts.
 */
export async function runFeature(server, source: string, uri = 'feature', { direct = /\.engine\.feature$/.test(uri), record }: {
    direct?: boolean;
    /** a recording (scripts/migrate-feature-logins): the engine's calls as before, noting who a person's step needs, by its line */
    record?: (line: number, what: Recorded, scenario: number) => void;
} = {}) {
    const { feature, pickles, keywords, lines } = parse(source, uri);
    const elements = [];
    for (const pickle of pickles) {
        const index = elements.length;
        const scenario = new Scenario(server, direct, record && ((line, what) => record(line, what, index)));
        const steps = [];
        // @skip: it is kept, and does not run
        let failed = pickle.tags.some(tag => tag.name === '@skip');
        try {
            for (const pickleStep of pickle.steps) {
                const report: any = { keyword: keywords.get(pickleStep.astNodeIds[0]) ?? '', name: pickleStep.text, result: { status: 'skipped', duration: 0 } };
                steps.push(report);
                if (failed) continue;
                const began = process.hrtime.bigint();
                try {
                    const step = parseStep(pickleStep.text, pickleStep.argument);
                    scenario.line = lines.get(pickleStep.astNodeIds[0]) ?? 0;
                    const command = Object.hasOwn(COMMANDS, step.command) ? COMMANDS[step.command] : null;
                    if (!command) throw new Error(`no command @${step.command}`);
                    await command(server, scenario, step);
                    if (scenario.stubFailure) throw new Error(scenario.stubFailure);
                    report.result.status = 'passed';
                }
                catch (error) {
                    failed = true;
                    report.result.status = 'failed';
                    report.result.error_message = String(scenario.stubFailure ?? error?.message ?? error);
                }
                report.result.duration = Number(process.hrtime.bigint() - began);
            }
        }
        finally {
            server.testStubs.remove(scenario.stubs);
        }
        elements.push({
            keyword: 'Scenario', type: 'scenario', name: pickle.name, tags: pickle.tags.map(tag => ({ name: tag.name })),
            instances: Object.values(scenario.names).filter(held => held.instanceId && !held.itemId).map(held => held.instanceId), steps,
        });
    }
    return [{ keyword: feature?.keyword ?? 'Feature', name: feature?.name ?? '', uri, tags: (feature?.tags ?? []).map(tag => ({ name: tag.name })), elements }];
}
