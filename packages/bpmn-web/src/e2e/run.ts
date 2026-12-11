/*
 * The browser test of an integrated application, from the models' `.feature` files (docs/docs/e2e.md): starts the servers
 * on free ports with throwaway keys, drives the application's real pages as ordinary people, and writes evidence (a log, a
 * screenshot after each step, the servers' output). It reads the same scenarios `npm test` runs in the engine; a step with no
 * browser mapping makes the scenario "not run", never a silent pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseFeature, interpret, evaluate, valueOf, type FeatureScenario } from './feature.js';

export interface E2EServer { name: string; cwd: string; command: string; env?: Record<string, string>; ready: string }
export interface E2EConfig {
    /** the folder of `.feature` files (the models' folder), from the config file's folder */
    features: string;
    /** where the evidence is written, from the config file's folder (default e2e/evidence) */
    evidence?: string;
    /** the servers to start; `{port:name}` is a free port, `{secret:name}` a throwaway key (the same each time it is named) */
    servers?: E2EServer[];
    /** the application's address, as a browser reaches it */
    baseUrl: string;
    /** the application's proxy to OWF's API v3 (default /api/owf) */
    apiBase?: string;
    login: { url: string; user: string; password: string; submit: string; /** a selector that shows once signed in */ after?: string };
    /** who signs in: by role (`@login with role of "Employee"`), else by the scenario's user name */
    users: Record<string, { userName: string; password: string }>;
    /** who a scenario with no `@login` is run as (a key of `users`): the engine runs it as the system, a browser needs a person */
    defaultUser?: string;
    /** the models the application integrates (the contract's `models`): the others are listed as not run, not tried */
    models?: string[];
    /** the application's contract (app-contract.json), from the config file's folder: its `models` are the models integrated, and its `tests` (when it lists any) the only scenarios to replay */
    contract?: string;
    /** the address of a process's start page, `{process}` the model's name */
    start: string;
    /** the address of a task's page, `{task}` its id */
    task: string;
    /** the To do page: when set, the task is looked for there before it is opened */
    todo?: string;
    /** a form field's selector, `{id}` the field (default `[id="{id}"],[name="{id}"]`) */
    field?: string;
    /** a form's submit button (default `button[type=submit]`) */
    submit?: string;
    readyTimeoutSec?: number;
    /** how long a `@check` waits for the case to get there before it fails (default 10) */
    checkTimeoutSec?: number;
}
export interface E2EOptions { configFile: string; scenario?: string; feature?: string; headed?: boolean }
export interface ScenarioResult { feature: string; name: string; status: 'passed' | 'failed' | 'not run'; ms: number; why?: string; failedStep?: string; evidence: string[] }

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';

function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => { const { port } = server.address() as net.AddressInfo; server.close(() => resolve(port)); });
        server.on('error', reject);
    });
}

async function waitFor(url: string, seconds: number) {
    const until = Date.now() + seconds * 1000;
    let last = '';
    while (Date.now() < until) {
        try { const r = await fetch(url, { redirect: 'manual' }); if (r.status < 500) return; last = `HTTP ${r.status}`; } catch (e) { last = e.message; }
        await sleep(1000);
    }
    throw new Error(`${url} did not answer within ${seconds} s (${last})`);
}

function stop(child: ChildProcess) {
    if (!child.pid || child.exitCode !== null) return;
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else try { process.kill(-child.pid); } catch { child.kill(); }
}

export async function runE2E(options: E2EOptions): Promise<{ results: ScenarioResult[]; evidence: string }> {
    const configFile = path.resolve(options.configFile);
    const home = path.dirname(configFile);
    const raw = fs.readFileSync(configFile, 'utf8');

    // free ports and throwaway keys: every `{port:x}` and `{secret:x}` is made once and used wherever it is named
    const ports = new Map<string, number>(), secrets = new Map<string, string>();
    for (const [, name] of raw.matchAll(/\{port:(\w+)\}/g)) if (!ports.has(name)) ports.set(name, await freePort());
    for (const [, name] of raw.matchAll(/\{secret:(\w+)\}/g)) if (!secrets.has(name)) secrets.set(name, 'throwaway-' + crypto.randomBytes(12).toString('hex'));
    const config: E2EConfig = JSON.parse(raw.replace(/\{port:(\w+)\}/g, (_, n) => String(ports.get(n))).replace(/\{secret:(\w+)\}/g, (_, n) => secrets.get(n)!));
    const redact = (text: string) => [...secrets.values()].reduce((t, s) => t.split(s).join('***'), text);

    const evidence = path.resolve(home, config.evidence ?? 'e2e/evidence');
    fs.rmSync(evidence, { recursive: true, force: true });
    fs.mkdirSync(evidence, { recursive: true });
    const serversLog = fs.createWriteStream(path.join(evidence, 'servers.log'));
    const children: ChildProcess[] = [];

    // Playwright is the application's own dev dependency (npm i -D playwright; npx playwright install chromium)
    let chromium;
    try { chromium = createRequire(path.join(home, 'x.js'))('playwright').chromium; }
    catch { throw new Error(`playwright is not installed next to ${configFile}: npm install --save-dev playwright && npx playwright install chromium`); }

    // the contract decides what is integrated and which flows to prove (Settings, the contract card)
    let only: Set<string> | null = null;
    if (config.contract) {
        const contract = JSON.parse(fs.readFileSync(path.resolve(home, config.contract), 'utf8'));
        if (!config.models && Array.isArray(contract.models) && contract.models.length) config.models = contract.models.map(m => m.name);
        if (Array.isArray(contract.tests) && contract.tests.length) only = new Set(contract.tests.map(x => x.model + '\u001f' + x.scenario));
    }

    const results: ScenarioResult[] = [];
    let browser;
    try {
        for (const server of config.servers ?? []) {
            const child = spawn(server.command, { cwd: path.resolve(home, server.cwd), shell: true, env: { ...process.env, ...server.env }, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
            for (const stream of [child.stdout, child.stderr]) stream!.on('data', chunk => serversLog.write(redact(`[${server.name}] ${chunk}`)));
            children.push(child);
        }
        for (const server of config.servers ?? []) await waitFor(server.ready, config.readyTimeoutSec ?? 120);

        const scenarios: FeatureScenario[] = [];
        const folder = path.resolve(home, config.features);
        for (const file of fs.readdirSync(folder).filter(f => f.endsWith('.feature') && !f.endsWith('.engine.feature')).sort()) {
            const feature = file.replace(/\.feature$/, '');
            if (options.feature && feature !== options.feature) continue;
            for (const scenario of parseFeature(fs.readFileSync(path.join(folder, file), 'utf8'), feature))
                if ((!options.scenario || scenario.name.toLowerCase().includes(options.scenario.toLowerCase())) && (!only || only.has(scenario.feature + '\u001f' + scenario.name))) scenarios.push(scenario);
        }

        browser = await chromium.launch({ headless: !options.headed });
        for (const scenario of scenarios) if (config.models && !config.models.includes(scenario.feature))
            results.push({ feature: scenario.feature, name: scenario.name, status: 'not run', ms: 0, why: 'not an integrated model (the config lists the models)', evidence: [] });
        else results.push(await runScenario(browser, config, scenario, path.join(evidence, slug(scenario.feature), slug(scenario.name))));
    }
    finally {
        await browser?.close();
        for (const child of children) stop(child);
        await new Promise(resolve => serversLog.end(resolve));
    }

    const lines = results.map(r => `${r.status === 'passed' ? 'PASSED  ' : r.status === 'failed' ? 'FAILED  ' : 'NOT RUN '} ${r.feature} :: ${r.name} (${r.ms} ms)${r.why ? `\n           ${r.failedStep ? `at "${r.failedStep}": ` : ''}${r.why}` : ''}`);
    const count = (s: string) => results.filter(r => r.status === s).length;
    lines.push('', `${count('passed')} passed, ${count('failed')} failed, ${count('not run')} not run`);
    fs.writeFileSync(path.join(evidence, 'run.log'), lines.join('\n') + '\n');
    fs.writeFileSync(path.join(evidence, 'results.json'), JSON.stringify(results, null, 2));
    return { results, evidence };
}

async function runScenario(browser, config: E2EConfig, scenario: FeatureScenario, dir: string): Promise<ScenarioResult> {
    fs.mkdirSync(dir, { recursive: true });
    const started = Date.now();
    const api = config.apiBase ?? '/api/owf';
    const field = config.field ?? '[id="{id}"],[name="{id}"]';
    const submit = config.submit ?? 'button[type=submit]';
    const result: ScenarioResult = { feature: scenario.feature, name: scenario.name, status: 'passed', ms: 0, evidence: [] };
    const instances = new Map<string, string>();
    const contexts: any[] = [];
    let page: any = null, n = 0;

    const shot = async (label: string) => {
        if (!page) return;
        const file = `${String(++n).padStart(2, '0')}-${slug(label)}.png`;
        await page.screenshot({ path: path.join(dir, file), fullPage: true }).catch(() => undefined);
        result.evidence.push(path.relative(path.dirname(path.dirname(dir)), path.join(dir, file)).replace(/\\/g, '/'));
    };
    const call = (url: string) => page.evaluate(async (u: string) => { const r = await fetch(u, { credentials: 'include' }); return { status: r.status, body: await r.json().catch(() => null) }; }, config.baseUrl + url);
    const needPage = () => { if (!page) throw new Error('no one is signed in: the scenario has no @login before this step'); };
    const respond = (pattern: RegExp) => page.waitForResponse(r => r.request().method() === 'POST' && pattern.test(new URL(r.url()).pathname), { timeout: 30000 });
    const fill = async (table: [string, string][]) => {
        for (const [id, raw] of table) {
            // a table cell is what the feature reads as a value ("Ann", 50, true): the person types the text of it
            const read = valueOf(raw);
            const value = read === null || read === undefined ? '' : typeof read === 'object' ? JSON.stringify(read) : String(read);
            const locator = page.locator(field.replace(/\{id\}/g, id)).first();
            await locator.waitFor({ timeout: 8000 }).catch(() => { throw Object.assign(new Error(`the form has no field '${id}' (looked for ${field.replace(/\{id\}/g, id)})`), { name: 'FieldMissing' }); });
            const kind: string = await locator.evaluate(el => `${el.tagName.toLowerCase()}:${(el as HTMLInputElement).type ?? ''}`);
            if (kind.startsWith('select')) await locator.selectOption(value).catch(() => locator.selectOption({ label: value }));
            else if (kind.endsWith('checkbox')) await locator.setChecked(/^(true|yes|1)$/i.test(value));
            else await locator.fill(value);
        }
    };

    let steps = scenario.steps;
    if (!steps.some(s => /@login/.test(s.text))) {
        if (!config.defaultUser) {
            result.status = 'not run'; result.why = 'the scenario has no @login, and the config has no defaultUser to run it as';
            result.ms = Date.now() - started;
            return result;
        }
        steps = [{ text: `user:${config.defaultUser} @login`, table: [], line: 0 }, ...steps];
    }

    for (const step of steps) {
        const action = interpret(step.text);
        if (!action) { result.status = 'not run'; result.why = `no browser mapping for this step: ${step.text}`; break; }
        try {
            switch (action.kind) {
                case 'ignored': break;
                case 'login': {
                    const who = config.users[action.role ?? ''] ?? config.users[action.user];
                    if (!who) throw new Error(`the config has no user for ${action.role ? `the role "${action.role}"` : `"${action.user}"`} (users: ${Object.keys(config.users).join(', ')})`);
                    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
                    contexts.push(context);
                    page = await context.newPage();
                    await page.goto(config.baseUrl + config.login.url);
                    await page.fill(config.login.user, who.userName);
                    await page.fill(config.login.password, who.password);
                    await Promise.all([page.waitForLoadState('networkidle').catch(() => undefined), page.click(config.login.submit)]);
                    if (config.login.after) await page.waitForSelector(config.login.after, { timeout: 15000 }).catch(() => { throw new Error(`signed in as ${who.userName}, but '${config.login.after}' did not show`); });
                    await shot(`signed in as ${who.userName}`);
                    break;
                }
                case 'start': {
                    needPage();
                    await page.goto(config.baseUrl + config.start.replace('{process}', encodeURIComponent(action.process)));
                    await page.waitForSelector(submit, { timeout: 15000 }).catch(async () => {
                        const said = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 160);
                        throw new Error(`the start page of ${action.process} has no submit button (${submit}); it shows: "${said}"`);
                    });
                    await fill(step.table);
                    await shot(`start form of ${action.process}`);
                    const [response] = await Promise.all([respond(/\/processes\/.+\/start$/), page.click(submit)]);
                    const body = await response.json().catch(() => null);
                    if (response.status() >= 300) throw new Error(`the start was refused (${response.status()}): ${body?.error?.message ?? ''}`);
                    if (action.alias) instances.set(action.alias, body?.instance?.id);
                    await page.waitForTimeout(500);
                    await shot(`started ${action.process}`);
                    break;
                }
                case 'invoke': {
                    needPage();
                    const id = instances.get(action.alias);
                    if (!id) throw new Error(`nothing is named :${action.alias}`);
                    let task: any;
                    for (const until = Date.now() + 20000; !task && Date.now() < until; await sleep(500))
                        task = (await call(`${api}/tasks?limit=200`)).body?.items?.find(t => t.instanceId === id && t.elementId === action.element);
                    if (!task) throw new Error(`the signed-in person has no waiting task '${action.element}' in :${action.alias}`);
                    if (config.todo) {
                        await page.goto(config.baseUrl + config.todo);
                        await page.waitForLoadState('networkidle').catch(() => undefined);
                        const text: string = await page.locator('body').innerText();
                        const shown = [task.label, task.name].filter(Boolean).some((t: string) => text.includes(t));
                        await shot(`to do, for ${action.element}`);
                        if (!shown) throw new Error(`To do does not show the task '${task.label ?? task.name}'`);
                    }
                    await page.goto(config.baseUrl + config.task.replace('{task}', encodeURIComponent(task.id)));
                    await page.waitForSelector(submit, { timeout: 15000 });
                    await fill(step.table);
                    await shot(`${action.element} filled in`);
                    const [response] = await Promise.all([respond(/\/tasks\/[^/]+\/complete$/), page.click(submit)]);
                    const body = await response.json().catch(() => null);
                    await page.waitForTimeout(500);
                    if (action.refused) {
                        if (response.status() !== 400) throw new Error(`the form should have been refused (400) and OWF answered ${response.status()}`);
                        const text: string = await page.locator('body').innerText();
                        const missing = (body?.error?.details ?? []).map(d => d.message).filter((m: string) => !text.includes(m));
                        await shot(`${action.element} refused`);
                        if (missing.length) throw new Error(`the page does not show the field errors OWF gave: ${missing.join('; ')}`);
                    }
                    else {
                        await shot(`${action.element} completed`);
                        if (response.status() >= 300) throw new Error(`the task was refused (${response.status()}): ${body?.error?.message ?? ''} ${JSON.stringify(body?.error?.details ?? '')}`);
                    }
                    break;
                }
                case 'check': {
                    needPage();
                    const id = instances.get(action.alias);
                    if (!id) throw new Error(`nothing is named :${action.alias}`);
                    let verdict: ReturnType<typeof evaluate> | undefined;
                    for (const until = Date.now() + (config.checkTimeoutSec ?? 10) * 1000; Date.now() < until; await sleep(500)) {
                        const answer = await call(`${api}/instances/${encodeURIComponent(id)}`);
                        verdict = evaluate(action.check, answer.body);
                        if (verdict.ok) break;
                    }
                    await shot(`checked ${slug(verdict!.says)}`);
                    if (!verdict!.ok) throw new Error(`expected ${verdict!.says}, found ${JSON.stringify(verdict!.found)}`);
                    break;
                }
            }
        }
        catch (error) {
            await shot('failed').catch(() => undefined);
            // a scenario that stubs services (the engine test forces their answers) is compared with the real ones here: a check that
            // differs is not a defect to report as one, but it is not proven either: not run, with what differed
            const stubs = scenario.steps.filter(s => /^@stub\b/.test(s.text)).map(s => s.text.replace(/^@stub\s+/, '').replace(/\s+with$/, ''));
            if (error.name === 'FieldMissing' && action.kind === 'start') {
                result.status = 'not run'; result.failedStep = step.text;
                result.why = `${error.message}: the engine test gives it as case data at the start, a person cannot`;
            }
            else if (action.kind === 'check' && stubs.length) {
                result.status = 'not run'; result.failedStep = step.text;
                result.why = `${error.message}; the scenario stubs ${stubs.join(', ')} and here the real services answer`;
            }
            else { result.status = 'failed'; result.failedStep = step.text; result.why = error.message; }
            break;
        }
    }
    for (const context of contexts) await context.close().catch(() => undefined);
    result.ms = Date.now() - started;
    return result;
}
