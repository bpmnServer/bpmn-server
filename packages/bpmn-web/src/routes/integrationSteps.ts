import { correlationHeaders, currentCorrelation } from 'bpmn-server';
import type { ContractCard } from './integration.js';

/*
 * The integration as steps (the contract card of the Settings): each step says what it needs, has a test, and keeps the
 * evidence of its last run, so the person sees what was proved and what was not, not only that something is set.
 *
 *   1  where the application is        it answers at its address
 *   2  its API                         its OpenAPI document is read: operations, how it is secured, a health address
 *   3  the key, OWF to the application a call without the key is refused, a call with it is accepted
 *   4  the key, the application to OWF the application's own call arrives: who it names, which page (waiting for it)
 *   5  its screens in the application  a person the application handed over was received
 *   6  the services the models need    what the models chosen call, against what the contract declares (may be unfinished)
 *
 * The evidence is kept in memory (it is read again by a new run, and is lost on a restart): proof is cheap to make again.
 */

export interface Evidence { ok: boolean; at: string; lines: string[] }
export type StepStatus = 'done' | 'failed' | 'todo' | 'waiting' | 'later';
export interface Step {
    id: 'where' | 'api' | 'key-out' | 'key-in' | 'screens' | 'services' | 'case';
    title: string;
    about: string;
    status: StepStatus;
    /** what is known, with no test: the address, the key set or not */
    facts: string[];
    /** the last test, when there was one */
    evidence?: Evidence;
    /** the step has a test to run: its button */
    test?: string;
    /** what to do next, when the step is not done */
    next?: string;
    /** the step's test is asked something first (a model and a person): what to offer */
    ask?: { models: string[]; userName: string; groups: string };
}

const evidence = new Map<string, Evidence>();
const KEEP = 20;

/** A call the application made to this server, as it arrived: what it named, and whether its person was received. */
export interface Received { at: string; kind: 'handoff' | 'token'; userName: string; groups: string[]; page?: string; issuedBy: string; opened?: string }
const received: Received[] = [];

const stamp = () => new Date().toISOString();
export function evidenceOf(api: string, step: string): Evidence | undefined { return evidence.get(`${api}:${step}`); }
export function keepEvidence(api: string, step: string, ok: boolean, lines: string[]): Evidence {
    // the request that ran the test: the application's own logs show it as the X-Correlation-Id and traceparent of the calls below
    const request = currentCorrelation();
    const kept = { ok, at: stamp(), lines: request ? [...lines, `correlation id ${request.id}: sent with these calls, to find them in the application's logs`] : lines };
    evidence.set(`${api}:${step}`, kept);
    return kept;
}
export function forgetEvidence() { evidence.clear(); received.length = 0; }

/** The application asked this server for a handoff or a token: what it named. */
export function receivedFromApp(kind: Received['kind'], what: { userName?: string; groups?: string[]; page?: { type: string; id?: string; process?: string }; issuedBy?: string }) {
    const page = what.page ? what.page.type + (what.page.id ?? what.page.process ? ' ' + (what.page.id ?? what.page.process) : '') : undefined;
    received.unshift({ at: stamp(), kind, userName: String(what.userName ?? ''), groups: what.groups ?? [], ...(page ? { page } : {}), issuedBy: String(what.issuedBy ?? '') });
    received.length = Math.min(received.length, KEEP);
}
/** A person the application handed over arrived at their page: the newest handoff for them is marked as opened. */
export function handoffOpened(userName: string) {
    const entry = received.find(r => r.kind === 'handoff' && r.userName === userName && !r.opened);
    if (entry) entry.opened = stamp();
}
export function receivedList(): Received[] { return received.slice(); }

// ---- the tests

type Fetch = typeof fetch;
const within = (ms = 6000) => AbortSignal.timeout(ms);
const plainError = (e: any) => String(e?.cause?.code ?? e?.code ?? e?.message ?? e);

/** 1: the application answers at its address (any answer will do: it is there). */
export async function testWhere(api: string, address: string, doFetch: Fetch = fetch): Promise<Evidence> {
    let origin: string;
    try { origin = new URL(address).origin; } catch { return keepEvidence(api, 'where', false, [`'${address}' is not an address`]); }
    const started = Date.now();
    try {
        const r = await doFetch(origin, { redirect: 'manual', headers: correlationHeaders(), signal: within() });
        return keepEvidence(api, 'where', true, [`GET ${origin} answered ${r.status} in ${Date.now() - started} ms`]);
    } catch (e) {
        return keepEvidence(api, 'where', false, [`GET ${origin} got no answer (${plainError(e)})`, 'Is the application running, and is that its address and port?']);
    }
}

/** 2: its OpenAPI document is read, and what it says of its operations, its security and a health address. */
export async function testDocument(api: string, address: string, doFetch: Fetch = fetch): Promise<Evidence> {
    let r: Response;
    try { r = await doFetch(address, { redirect: 'follow', headers: { Accept: 'application/json', ...correlationHeaders() }, signal: within() }); }
    catch (e) { return keepEvidence(api, 'api', false, [`GET ${address} got no answer (${plainError(e)})`]); }
    const lines = [`GET ${address} answered ${r.status}${r.redirected ? ` (redirected to ${new URL(r.url).pathname})` : ''}`];
    if (r.status === 401 || r.status === 403) return keepEvidence(api, 'api', false, [...lines, 'Its document needs a key: give it when the connector is made (the document needs a key box).']);
    if (!r.ok) return keepEvidence(api, 'api', false, [...lines, 'That is not its OpenAPI document: look for it (usually /swagger/v1/swagger.json, /openapi.json, /api/openapi.json).']);
    let doc: any;
    try { doc = await r.json(); } catch { return keepEvidence(api, 'api', false, [...lines, 'The answer is not JSON.']); }
    if (!doc || !(doc.openapi || doc.swagger) || typeof doc.paths !== 'object')
        return keepEvidence(api, 'api', false, [...lines, 'It is JSON, but not an OpenAPI document (no openapi and paths).']);
    const paths = Object.entries<any>(doc.paths);
    const operations = paths.reduce((n, [, item]) => n + ['get', 'put', 'post', 'delete', 'patch'].filter(m => item?.[m]).length, 0);
    const schemes = Object.entries<any>(doc.components?.securitySchemes ?? doc.securityDefinitions ?? {})
        .map(([name, s]) => `${name}: ${s.type}${s.in ? ` in ${s.in} ${s.name}` : ''}${s.scheme ? ' ' + s.scheme : ''}`);
    const health = paths.map(([p]) => p).find(p => /(^|\/)(health|healthz|ready|ping)(\/|$)/i.test(p));
    lines.push(`${operations} operation${operations === 1 ? '' : 's'} in ${paths.length} path${paths.length === 1 ? '' : 's'}`);
    lines.push(schemes.length ? `Secured by ${schemes.join('; ')}` : 'Its document names no security scheme: how a key is sent is not said (say it when the key is set)');
    lines.push(health ? `A health address: ${health}` : 'No health address in the document (not needed: the test above is its health check)');
    return keepEvidence(api, 'api', operations > 0, operations > 0 ? lines : [...lines, 'The document has no operations.']);
}

/**
 * 3: the key OWF sends. A call to an operation that needs no input, without the key, must be refused (401 or 403); with the
 * key (the connector's) it must be accepted. An application that answers without a key is open to everyone: said, and failed.
 */
export async function testKeyOut(api: string, server: any, doFetch: Fetch = fetch): Promise<Evidence> {
    const connector = await server.connectors.get(api);
    if (!connector) return keepEvidence(api, 'key-out', false, [`No connector '${api}' yet: make it first (APIs, above).`]);
    const operations = await server.connectors.operations(api);
    const op = operations.find(o => o.method === 'GET' && !o.parameters.some(p => p.required));
    if (!op) return keepEvidence(api, 'key-out', false, ['No operation to test with: one that is a GET and needs no input.']);
    const lines: string[] = [];
    const url = String(connector.baseUrl).replace(/\/+$/, '') + op.path;
    let refused = false;
    try {
        const r = await doFetch(url, { redirect: 'manual', headers: { Accept: 'application/json', ...correlationHeaders() }, signal: within() });
        refused = r.status === 401 || r.status === 403;
        lines.push(`${op.operationId}, no key: ${r.status} ${refused ? '(refused: right)' : r.status === 503 ? '(its key is not set on its side)' : r.ok ? '(answered: anyone can call it)' : ''}`.trim());
        if (r.status === 503) lines.push('The application has no key of its own set yet: give it the same key (its environment).');
    } catch (e) { return keepEvidence(api, 'key-out', false, [`${op.operationId}, no key: no answer (${plainError(e)})`]); }
    const result = await server.engine.testConnector(api, op.operationId, {});
    lines.push(`${op.operationId}, with the key: ${result.ok ? 'accepted' : 'refused'} (${result.message})`);
    return keepEvidence(api, 'key-out', refused && !!result.ok, refused ? lines : [...lines, 'A key is only a key when the application refuses a call without it.']);
}


/**
 * 7: a case, end to end, as a person of the application: this server is called as the application calls it (the service key
 * for a token, the person's token for the rest). The person starts the model, the case is read, it is in their list (my
 * cases), and a stranger (a token with no groups) is tried: said when they read it. Starts a real case, and leaves it: only an
 * administrator deletes a case and no token is one, so the evidence names it for deleting in Instances.
 */
export async function testCase(api: string, { origin, key, model, userName, groups = [], data = {}, doFetch = fetch }: { origin: string; key: string; model: string; userName: string; groups?: string[]; data?: any; doFetch?: Fetch }): Promise<Evidence> {
    const lines: string[] = [];
    const fail = (...more: string[]) => keepEvidence(api, 'case', false, [...lines, ...more]);
    const call = async (method: string, url: string, credential: Record<string, string>, json?: any) => {
        const r = await doFetch(origin + '/api/v3' + url, { method, redirect: 'manual', signal: within(15000), headers: { Accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}), ...correlationHeaders(), ...credential }, ...(json ? { body: JSON.stringify(json) } : {}) });
        let body: any = null; try { body = await r.json(); } catch { /* no body */ }
        return { status: r.status, body };
    };
    if (!model) return fail('Choose a model.');
    if (!userName.trim()) return fail('Name the person: the one the application signs in (its userName).');
    if (!key) return fail('This server has no service key (API_KEY in .env): the application could not act for a person either.');
    try {
        const service = { 'x-api-key': key };
        const mint = async (name: string, g: string[]) => (await call('POST', '/tokens', service, { userName: name, groups: g, minutes: 1 }));
        const t = await mint(userName, groups);
        if (t.status !== 201) return fail(`A token for ${userName}: ${t.status} ${t.body?.error?.message ?? ''}`.trim());
        lines.push(`token for ${userName}${groups.length ? ' as ' + groups.join(', ') : ''}: issued`);
        const me = { authorization: `Bearer ${t.body.token}` };
        const startable = await call('GET', '/processes/startable', me);
        const may = (startable.body?.items ?? []).some((x: any) => x.processName === model);
        lines.push(`${userName} ${may ? 'may start' : 'is not offered'} ${model} (the list of what they may start)`);
        if (!may) return fail('The person has no right to start it: its start lane or groups do not name one of theirs.');
        const started = await call('POST', `/processes/${encodeURIComponent(model)}/start`, me, { data });
        if (started.status !== 201) return fail(`start ${model}: ${started.status} ${started.body?.error?.message ?? ''}`.trim(), 'A start form with required fields needs them in the data box.');
        const id = started.body.instance?.id;
        lines.push(`started: case ${id}`);
        const read = await call('GET', `/instances/${encodeURIComponent(id)}`, me);
        lines.push(`${userName} reads it: ${read.status}, status ${read.body?.status ?? '?'}`);
        const mine = await call('GET', `/instances?name=${encodeURIComponent(model)}`, me);
        const listed = (mine.body?.items ?? []).some((x: any) => x.id === id);
        lines.push(`in ${userName}'s cases: ${listed ? 'yes' : 'NO'}`);
        const tasks = await call('GET', '/tasks', me);
        const waiting = (tasks.body?.items ?? []).filter((x: any) => x.instanceId === id).length;
        lines.push(`${waiting} waiting task${waiting === 1 ? '' : 's'} for ${userName} in it`);
        // a stranger: no groups, another name
        const other = `nobody-${Date.now().toString(36)}`;
        const st = await mint(other, []);
        let strangerSees: boolean | undefined;
        if (st.status === 201) {
            const so = { authorization: `Bearer ${st.body.token}` };
            const direct = await call('GET', `/instances/${encodeURIComponent(id)}`, so);
            const theirs = await call('GET', `/instances?name=${encodeURIComponent(model)}`, so);
            strangerSees = direct.status === 200 || (theirs.body?.items ?? []).some((x: any) => x.id === id);
            lines.push(`a stranger (${other}, no groups): reads it ${direct.status}, ${strangerSees ? 'SEES it' : 'does not see it'}`);
        } else lines.push('a stranger could not be tried (no token)');
        // only an administrator deletes a case, and no token is one: the case is left, and the evidence says which
        const gone = await call('DELETE', `/instances/${encodeURIComponent(id)}`, me);
        lines.push(gone.status < 300 ? 'the test case was deleted' : `the test case ${id} was left (only an administrator deletes a case): delete it in Instances`);
        // the person's own access decides the step; a stranger who reads the case is said, as what to look at: reading is open
        // unless a security policy limits it (the Policies add-on), and that may be what the application wants
        const ok = read.status === 200 && listed;
        if (strangerSees) lines.push('Note: a person with no groups reads the case. Cases are open to read unless a security policy limits them: add one if they are private.');
        return keepEvidence(api, 'case', ok, ok ? lines : [...lines, read.status !== 200 ? 'The person can not read the case they started.' : 'The case is not in the list of the person who started it.']);
    } catch (e) { return fail(`no answer (${plainError(e)})`); }
}

// ---- the steps

const when = (e?: Evidence) => e ? `${e.ok ? 'proved' : 'failed'} ${new Date(e.at).toLocaleTimeString()}` : 'not tested';

/** The steps of the card, from what it knows and the evidence kept. */
export function stepsOf(card: Omit<ContractCard, 'steps'>): Step[] {
    const api = card.apis[0];
    const e = (step: string) => api ? evidenceOf(api.id, step) : undefined;
    const by = (e2?: Evidence): StepStatus => e2 ? (e2.ok ? 'done' : 'failed') : 'todo';
    const steps: Step[] = [];
    steps.push({
        id: 'where', title: 'Where the application is',
        about: 'Its address and port. Tested: it answers.',
        status: !api ? 'todo' : !api.resolved ? 'todo' : by(e('where')),
        facts: api ? [api.resolved ? `${api.id} at ${api.resolved}` : `${api.id}: its address is not set`] : ['No application named yet'],
        evidence: e('where'), test: api?.resolved ? 'where' : undefined,
        next: !api ? 'Name the application and give the address of its OpenAPI document (Application to integrate).' : !api.resolved ? `Set ${api.envName ?? 'its address'} in .env.` : undefined,
    });
    steps.push({
        id: 'api', title: 'Its API',
        about: 'Its OpenAPI document: operations, how it is secured, a health address. Tested: the document is read.',
        status: !api?.resolved ? 'todo' : by(e('api')),
        facts: api?.resolved ? [`document ${api.openapi}`] : [], evidence: e('api'), test: api?.resolved ? 'api' : undefined,
        next: e('where')?.ok ? undefined : 'Prove where it is first.',
    });
    steps.push({
        id: 'key-out', title: 'The key, OWF to the application',
        about: 'What OWF sends when it calls the application. Tested: a call without the key is refused, a call with it is accepted.',
        status: !api?.connector ? 'todo' : by(e('key-out')),
        facts: api ? [api.connector ? `connector made, key ${api.keyed ? 'set' : 'not set'}` : 'no connector made'] : [],
        evidence: e('key-out'), test: api?.connector ? 'key-out' : undefined,
        next: api?.connector ? undefined : 'Make the connector (APIs, above), with its key.',
    });
    const heard = received.find(r => r.kind === 'handoff') ?? received[0];
    steps.push({
        id: 'key-in', title: 'The key, the application to OWF',
        about: 'What the application sends when it calls OWF (a handoff, a token). Not tested from here: the application calls, and what arrives is shown.',
        status: heard ? 'done' : card.connection.serviceKey ? 'waiting' : 'todo',
        facts: [`OWF's API: ${card.connection.api}`, `service key ${card.connection.serviceKey ? 'set (API_KEY)' : 'not set (API_KEY in .env)'}`,
            ...(heard ? [`Last call, ${new Date(heard.at).toLocaleTimeString()}: ${heard.kind} for ${heard.userName || '(no user)'}${heard.groups.length ? ' as ' + heard.groups.join(', ') : ''}${heard.page ? ', page ' + heard.page : ''}`] : [])],
        next: heard ? undefined : card.connection.serviceKey ? 'Waiting: have the application ask for a handoff (a person opening a page in it). Reload to see it.' : 'Set API_KEY in .env and give the application the same key.',
    });
    const opened = received.find(r => r.opened);
    steps.push({
        id: 'screens', title: 'Its screens, in the application',
        about: "Where OWF's pages appear in the application. Proved when a person the application handed over opens a page.",
        status: opened ? 'done' : heard ? 'waiting' : 'later',
        facts: opened ? [`${opened.userName} opened ${opened.page ?? 'a page'}, ${new Date(opened.opened!).toLocaleTimeString()}`] : [],
        next: opened ? undefined : heard ? 'The handoff was received; open its link as that person.' : 'After the keys work: Part 2 of the guide (the AI agent prompt, below).',
    });
    const chosen = card.models.filter(m => m.selected);
    const gaps = chosen.flatMap(m => m.gaps.map(g => `${m.name}: ${g}`));
    steps.push({
        id: 'services', title: 'The services the models need',
        about: 'What the models chosen call, against what the contract declares. Modelling may not be finished: this is read again each time.',
        status: !chosen.length ? 'later' : gaps.length ? 'failed' : 'done',
        facts: chosen.length ? [`${chosen.length} model${chosen.length === 1 ? '' : 's'} chosen`] : [],
        ...(gaps.length ? { evidence: { ok: false, at: stamp(), lines: gaps } } : {}),
        next: chosen.length ? (gaps.length ? 'Add what is missing to the contract, or to the application.' : undefined) : 'Choose the models to implement (Models to implement, below) when they are ready.',
    });
    steps.push({
        id: 'case', title: 'A case, end to end',
        about: 'A person of the application starts a model, sees its status and finds it in their cases; a stranger is tried too, and said if they read it. Tested: the same API calls the application makes, with its service key. It starts a real case and leaves it (an administrator deletes it in Instances).',
        status: by(evidenceOf('case', 'case')), facts: [], evidence: evidenceOf('case', 'case'), test: 'case',
        ask: { models: [...chosen.map(m => m.name), ...card.models.filter(m => !m.selected).map(m => m.name)], userName: heard?.userName ?? '', groups: (heard?.groups ?? []).join(', ') },
        next: chosen.length ? undefined : 'Choose the models to implement first, or pick any model here.',
    });
    return steps;
}
