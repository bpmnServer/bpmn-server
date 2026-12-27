// Starts testSampleApp (its settings, delegate and connectors on bpmn-web) in-process for the HTTP and UI
// tests: a MongoDB database, a definitions folder (a copy of FIXTURE_MODELS), no timers, authentication on, and
// four users. Run together (test/all.mjs), every file has the one app and its one database; a file run by itself
// (node --test <file>) has its own, dropped on stop.
//
//   const web = await startWebApp();
//   const admin = await web.login('admin');
//   const res = await admin.get('/model/list');
//   await web.stop();
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** bpmn-web's package: the tests reach its built modules (dist/) as well as its public API. */
const WEB = path.join(ROOT, '..', '..', 'packages', 'bpmn-web');
export const FIXTURES = path.join(ROOT, 'processes');
/** The models a test server starts with: these few, whatever else the folder holds. */
const FIXTURE_MODELS = ['leave-request.bpmn', 'simple.bpmn', 'test-exclusive-gateway.bpmn'];
export const PASSWORD = 'Test-password-1';
export const API_KEY = 'test-api-key';
export const ADMIN_API_KEY = 'test-admin-api-key';

/** The test users: userName -> groups. */
export const USERS = {
    admin: ['ADMIN'],
    designer: ['DESIGNER'],
    staff: ['staff'],
    manager: ['manager', 'staff'],
};

/** The MongoDB server of .env (or localhost), with the run's database, or one of its own (`ownDatabase`, or a file alone). */
function testDatabaseUrl({ ownDatabase = false } = {}) {
    let base = process.env.TEST_MONGO_URL;
    if (!base) {
        const envFile = path.join(ROOT, '.env');
        const parsed = fs.existsSync(envFile) ? dotenv.parse(fs.readFileSync(envFile)) : {};
        base = parsed.MONGO_DB_URL || 'mongodb://localhost:27017/bpmn';
    }
    const url = new URL(base);
    // all the tests together: one database, emptied at the start (TEST_DB names another: two runs at once)
    // a file by itself: one of its own; not by the process's id alone: an id comes round again, and a database left
    // behind then has this one's users
    url.pathname = runsAlone() || ownDatabase ? `/bpmn_web_test_${process.pid}_${randomUUID().slice(0, 8)}` : `/${process.env.TEST_DB || 'bpmn_web_test'}`;
    return url.toString();
}

/** Empties a database: what an earlier run left. */
async function dropDatabase(dbUrl) {
    const { MongoClient } = await import('mongodb');
    const client = new MongoClient(dbUrl, { serverSelectionTimeoutMS: 5000 });
    try { await client.connect(); await client.db().dropDatabase(); }
    finally { await client.close(); }
}

/** A catalog folder for a test: a good entry and a tampered one, which the real catalog can not have. */
export function testCatalog() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-catalog-'));
    fs.mkdirSync(path.join(dir, 'models'));
    fs.copyFileSync(path.join(ROOT, 'test', 'support', 'test-catalog.json'), path.join(dir, 'catalog.json'));
    fs.copyFileSync(path.join(FIXTURES, 'hello.bpmn'), path.join(dir, 'models', 'hello.bpmn'));
    return dir + path.sep;
}

function definitionsFolder() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-web-defs-'));
    for (const file of FIXTURE_MODELS)
        fs.copyFileSync(path.join(FIXTURES, file), path.join(dir, file));
    // the application's contract, copied so a test that adds or removes a role writes this run's own (APP_CONTRACT)
    const contract = path.join(ROOT, 'app-contract.json');
    if (fs.existsSync(contract)) fs.copyFileSync(contract, path.join(dir, 'app-contract.json'));
    return dir + path.sep;
}

/** The engine in a process of its own, on the same database and models; what ENGINE_AT then points to. */
function startEngineProcess(port = '0') {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['--import', 'tsx', 'engine.ts'], { cwd: ROOT, env: { ...process.env, ENGINE_PORT: port, SECRETS_KEY: process.env.SECRETS_KEY || TEST_SECRETS_KEY }, stdio: ['ignore', 'pipe', 'inherit'] });
        let output = '';
        child.stdout.on('data', chunk => {
            output += chunk;
            const ready = /ENGINE_READY ([\d.]+):(\d+)/.exec(output);
            if (ready) resolve({ child, at: `http://${ready[1]}:${ready[2]}` });
        });
        child.once('exit', code => reject(new Error(`the engine stopped, code ${code}: ${output.slice(-500)}`)));
    });
}

// ---- all the tests in one process, on one app and one database (test/all.mjs)
//
// Starting an app, a database and its users for each test file was most of a run's time. test/all.mjs runs every file
// in one process, each as a suite of its own (its before and after hooks around its own tests), and says so with
// TOGETHER. Then startWebApp() gives the one app, started by the first file that asks and stopped at the end; a file's
// `env` is set for its tests and put back by its stop(). Only what is about a start itself starts a second app, beside
// the one (on the same database and models): a remote engine, the host's user manager or settings, an .env of its own,
// the application's engine calls, no users, a setting read at start. `isolated: true`: a second app with a database and
// models of its own, for a file that still needs an app nobody else has touched (to be made to share, one by one).
// A file run by itself (node --test <file>) has its own app, as before.
const TOGETHER = Symbol.for('testSampleApp.together');
/** Whether this file runs by itself, not with the others in test/all.mjs. */
export const runsAlone = () => !globalThis[TOGETHER];
/** test/all.mjs: the files that follow run together. */
export const runTogether = () => { globalThis[TOGETHER] = true; };

/** A file's last step when it runs by itself: exit, so nothing left open keeps it alive. Together, the run goes on. */
export function exitIfAlone() {
    if (runsAlone()) setImmediate(() => process.exit(0));
}

/**
 * The key connector keys are encrypted with, as the tests set it in this process when they need it
 * (process.env.SECRETS_KEY ??= ...): an engine in a process of its own (TEST_REMOTE_ENGINE) is given it from its start,
 * since what a test sets later never reaches it. This process gets none, so the Settings page can still generate one.
 */
const TEST_SECRETS_KEY = 'a test encryption key';
/** What only a start of its own can test. */
const OWN_START = ['remoteEngine', 'userManager', 'hostSettings', 'envFile', 'engineCalls', 'users'];
/** Settings the app reads once, when it starts: another value needs a start of its own. */
const READ_AT_START = ['APP_ENV', 'API_RATE_LIMIT', 'API_TRACE', 'DISABLE_ADMIN', 'REQUIRE_AUTHENTICATION', 'ENFORCE_SECURITY', 'ENGINE_AT', 'ITSM_HOST'];
const needsOwnStart = (options) => OWN_START.some(o => o in options)
    || READ_AT_START.some(k => options.env && k in options.env && options.env[k] !== (process.env[k] ?? ''));
let shared;

export async function startWebApp(options = {}) {
    if (runsAlone()) return startOwnWebApp(options);
    shared ??= startOwnWebApp({}, { fresh: true });
    const web = await shared;
    const { isolated = false, ...rest } = options;
    const own = isolated || needsOwnStart(rest);
    const env = withEnv(rest.env);
    if (own) {
        // what bpmn-web has one of in a process, set by each WebApp as it starts: the second app takes it, and gives it
        // back when it stops. Users and sessions' store (else the one app's sessions are on a closed store), and the
        // folder of test sets and test cases (else the one app's are written in a folder removed)
        const { userStore, useUserStore } = await import(fileUrl(WEB, 'dist/userAccess/userStore.js'));
        const { useTestsFolder } = await import(fileUrl(WEB, 'dist/testing/scenarios.js'));
        const users = await userStore();
        const giveBack = () => {
            useUserStore(users.store, users.database);
            useTestsFolder(() => web.bpmnServer.configuration.definitionsPath);
        };
        // isolated: nothing another file left in the process's memory either (the Integration page's evidence of the
        // steps, and the application's calls received)
        if (isolated) (await import(fileUrl(WEB, 'dist/routes/integrationSteps.js'))).forgetEvidence();
        // beside the one app: on its database and models (its index of them is the database's), or, isolated, on its own
        const app = await startOwnWebApp(isolated ? rest : { ...rest, env: { ...rest.env, DEFINITIONS_PATH: web.definitionsPath } },
            { beside: web, sameData: !isolated });
        return Object.create(app, { stop: { value: async () => { await app.stop(); giveBack(); env.restore(); } } });
    }
    // the file's view of the one app: its stop puts back the file's settings, the app goes on
    return Object.create(web, { stop: { value: async () => env.restore() } });
}

/**
 * test/all.mjs, before any file: the one app started, so the environment each file finds (and gets back) has its
 * settings (API_KEY, MONGO_DB_URL, ...); started by a file, the file's put-back would take them away.
 */
export async function startSharedWebApp() {
    shared ??= startOwnWebApp({}, { fresh: true });
    await shared;
}

/** test/all.mjs, at the end: the one app stopped. */
export async function stopSharedWebApp() {
    const web = await shared;
    shared = undefined;
    await web?.stop();
}

/**
 * Sets these environment variables, and gives what puts the whole environment back as it was: what the file set, and
 * what its tests changed through the app (the Settings page saves to process.env as well as to .env).
 */
function withEnv(env = {}) {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    return {
        restore() {
            for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
            Object.assign(process.env, saved);
        },
    };
}

/**
 * An app of its own. `fresh`: the run's one app (its database emptied first). `beside`: a second app beside the one, in
 * the same process: its stop leaves the process's connections and the environment as they were; `sameData`, on the one
 * app's database and models (its stop leaves those), else on its own (its stop removes them).
 */
async function startOwnWebApp({ env = {}, remoteEngine = !!process.env.TEST_REMOTE_ENGINE && !env.ENGINE_AT, users = true, userManager, hostSettings, envFile, engineCalls } = {}, { fresh = false, beside = null, sameData = false } = {}) {
    const savedEnv = beside ? { ...process.env } : null;
    const keep = sameData ? beside : null;
    // the .env the Settings page writes: a file of this test's own, never the folder's
    const envDir = envFile ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-web-env-'));
    envFile ??= path.join(envDir, '.env');
    const dbUrl = keep ? keep.dbUrl : testDatabaseUrl({ ownDatabase: !!beside });
    // TEST_DATABASE=sqlite: the same tests on a SQLite file of this app's own (DATABASE=sqlite:<file>); beside the one app, its file
    const sqliteDir = !keep && process.env.TEST_DATABASE === 'sqlite' ? fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-web-sqlite-')) : null;
    const database = keep ? keep.database : sqliteDir ? `sqlite:${path.join(sqliteDir, 'bpmn.sqlite')}` : '';
    const definitionsPath = keep ? keep.definitionsPath : definitionsFolder();
    // the run's one database: what an earlier run left, gone
    if (fresh && !sqliteDir) await dropDatabase(dbUrl);
    // the app reads its settings from the environment; dotenv never overrides these
    Object.assign(process.env, {
        // no test reaches a real mail server, whatever the folder's .env says
        SMTP_USER: '', SMTP_PASSWORD: '',
        NODE_ENV: 'production',
        PORT: '0',
        MONGO_DB_URL: dbUrl,
        DEFINITIONS_PATH: definitionsPath,
        SESSION_SECRET: 'test-session-secret',
        API_KEY,
        ADMIN_API_KEY,
        API_SERVICE_USER_NAME: 'api-service',
        API_SERVICE_USER_GROUPS: 'staff,manager',
        REQUIRE_AUTHENTICATION: 'true',
        ENFORCE_SECURITY: 'true',
        AUTH_RATE_LIMIT: '1000',
        SAVE_LOGS: 'true',
        DATABASE: database,
    }, env);

    let engineProcess;
    if (remoteEngine) {
        process.env.ENGINE_KEY = `test-${randomUUID()}`;
        delete process.env.ENGINE_AT;
        engineProcess = await startEngineProcess();
        process.env.ENGINE_AT = engineProcess.at;
    }

    const quiet = !process.env.TEST_VERBOSE;
    const restoreConsole = quiet ? silenceConsole() : () => { };

    const { WebApp } = await import(fileUrl(WEB, 'dist/app.js'));
    const { webConfiguration } = await import(fileUrl(WEB, 'dist/start.js'));
    const { default: User } = await import(fileUrl(WEB, 'dist/userAccess/models/User.js'));
    const { config, connectorsPath } = await import(fileUrl(ROOT, 'settings/config.ts'));
    const { AppDelegate } = await import(fileUrl(ROOT, 'delegates/appDelegate.ts'));
    const mongoose = (await import('mongoose')).default;

    // what a test needs from inside the engine, as an application's delegate has it
    let embedded;
    class TestDelegate extends AppDelegate {
        constructor(server) { super(server); embedded = server; }
    }
    const webApp = new WebApp({
        // which add-ons are on: the test's own app-config.json, beside its .env (none: every one)
        // appContract: this run's own copy of the application's contract (its roles), so a test that adds or
        // removes a role does not write the repository's app-contract.json
        configuration: webConfiguration({ ...config(), appConfig: path.join(path.dirname(envFile), 'app-config.json'),
            appContract: path.join(definitionsPath, 'app-contract.json') }, TestDelegate),
        elementTemplatesPath: connectorsPath,
        // the application's own engine calls (start({ engineCalls })), added to bpmn-web's
        serverOptions: { cron: false, ...(engineCalls ? { calls: engineCalls } : {}) },
        // an application's own sign-in (IUserManager): bpmn-web then keeps no users of its own
        userManager,
        // the API's settings of this server (keys, service account), else .env's
        hostSettings,
        envFile,
    });
    const bpmnServer = webApp.bpmnServer;
    await bpmnServer.ready;
    // the engine sets up its own stores and its index of the models (docs/design/engine-isolation.md)
    if (bpmnServer.engine.running) await bpmnServer.engine.install({ rebuild: true });

    // users: false, a server's first start: no users at all
    for (const [userName, userGroups] of users && !userManager ? Object.entries(USERS) : [])
        // beside the one app, they are there already
        if (!keep || !(await User.findOne({ userName })))
            await User.create({ userName, email: `${userName}@test.local`, password: PASSWORD, userGroups });

    webApp.start();
    await new Promise((resolve, reject) => {
        if (webApp.server.listening) return resolve();
        webApp.server.once('listening', resolve);
        webApp.server.once('error', reject);
    });
    const base = `http://127.0.0.1:${webApp.server.address().port}`;

    const web = {
        base, webApp, bpmnServer, definitionsPath, dbUrl, database, embedded, envFile, appConfigFile: path.join(path.dirname(envFile), 'app-config.json'),
        engineAt: engineProcess?.at, enginePid: engineProcess?.child.pid,
        /** Killed, not asked to stop: what a crash leaves behind. */
        async killEngine() {
            engineProcess.child.removeAllListeners('exit');
            await new Promise(resolve => { engineProcess.child.once('exit', resolve); engineProcess.child.kill('SIGKILL'); });
        },
        /** Back on its port, where ENGINE_AT says it is. */
        async startEngineAgain() {
            engineProcess = await startEngineProcess(new URL(engineProcess.at).port);
            web.enginePid = engineProcess.child.pid;
        },
        async stopEngine() {
            // killed: on Windows it never gets an exit code
            if (!engineProcess || engineProcess.child.killed || engineProcess.child.exitCode !== null) return;
            engineProcess.child.removeAllListeners('exit');
            await new Promise(resolve => { engineProcess.child.once('exit', resolve); engineProcess.child.kill(); });
        },
        client: () => new WebClient(base),
        /** A client logged in as one of USERS. */
        async login(userName) {
            const client = new WebClient(base);
            await client.get('/login');
            const res = await client.post('/login', { userName, password: PASSWORD });
            if (res.status !== 302 || res.location.endsWith('/login'))
                throw new Error(`login as ${userName} failed: ${why(res)}`);
            client.userName = userName;
            return client;
        },
        /** Calls the API with a key (API_KEY unless given). */
        api: (method, url, body, key = API_KEY) => new WebClient(base).request(method, url, { json: body, headers: { 'x-api-key': key } }),
        async stop() {
            if (beside) {
                // beside the one app: this app stopped; the connections are the one app's, and with sameData the
                // database and the models too
                webApp.server.closeAllConnections?.();
                await new Promise(resolve => webApp.server.close(() => resolve()));
                await bpmnServer.shutdown?.();
                await web.stopEngine();
                if (!keep) {
                    if (!sqliteDir) await dropDatabase(dbUrl).catch(() => { });
                    fs.rmSync(definitionsPath, { recursive: true, force: true });
                    if (sqliteDir) { await new Promise(resolve => setTimeout(resolve, 200)); fs.rmSync(sqliteDir, { recursive: true, force: true }); }
                }
                if (envDir) fs.rmSync(envDir, { recursive: true, force: true });
                for (const k of Object.keys(process.env)) if (!(k in savedEnv)) delete process.env[k];
                Object.assign(process.env, savedEnv);
                return;
            }
            // close fetch's keep-alive connections first: exiting while they close crashes Node on
            // Windows ("Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)")
            const DISPATCHER = Symbol.for('undici.globalDispatcher.1');
            const closing = globalThis[DISPATCHER];
            await closing?.close?.().catch(() => { });
            // a new one in its place, of the same kind: a file that starts a second app (cors.test.mjs) still fetches
            if (closing?.constructor) try { globalThis[DISPATCHER] = new closing.constructor(); } catch { /* fetch makes its own */ }
            webApp.server.closeAllConnections?.();
            await new Promise(resolve => webApp.server.close(() => resolve()));
            await bpmnServer.shutdown?.();
            await web.stopEngine();
            try {
                await mongoose.connection.db?.dropDatabase();
            } catch { /* best effort */ }
            await mongoose.disconnect().catch(() => { });
            fs.rmSync(definitionsPath, { recursive: true, force: true });
            if (envDir) fs.rmSync(envDir, { recursive: true, force: true });
            if (sqliteDir) {
                // what the store's last writes started ends first: exiting on it crashes Node on Windows (UV_HANDLE_CLOSING)
                await new Promise(resolve => setTimeout(resolve, 200));
                fs.rmSync(sqliteDir, { recursive: true, force: true });
            }
            restoreConsole();
        },
    };
    return web;
}

function fileUrl(base, relative) {
    return 'file:///' + path.join(base, relative).replace(/\\/g, '/');
}

/** The app logs every request and engine step; keep the test output readable. */
function silenceConsole() {
    const saved = {};
    for (const name of ['log', 'info', 'debug', 'warn', 'error']) {
        saved[name] = console[name];
        console[name] = () => { };
    }
    return () => Object.assign(console, saved);
}

/** A short description of a response for assertion messages: the error page's message when it is one. */
export function why(res) {
    const message = /<th>message<\/th><td>([^<]*)<\/td>/.exec(res.text || '');
    const what = message ? message[1] : (res.location ? '-> ' + res.location : String(res.text || '').slice(0, 160));
    return `${res.status} ${what}`;
}

/** A cookie-keeping HTTP client that does not follow redirects. */
export class WebClient {
    constructor(base) {
        this.base = base;
        this.cookies = new Map();
    }
    get cookieHeader() {
        return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    async request(method, url, { form, json, multipart, headers = {} } = {}) {
        const init = { method, redirect: 'manual', headers: { ...headers } };
        if (this.cookies.size) init.headers.cookie = this.cookieHeader;
        const csrf = this.cookies.get('_csrf');
        // scripts send the CSRF token as a header (public/javascripts/csrf.js); forms also as _csrf
        if (csrf && !/^(GET|HEAD)$/i.test(method) && !('x-csrf-token' in init.headers) && this.sendCsrf !== false)
            init.headers['x-csrf-token'] = decodeURIComponent(csrf);
        if (form) {
            const params = new URLSearchParams();
            for (const [k, v] of Object.entries(form)) params.append(k, String(v));
            if (csrf && !('_csrf' in form) && this.sendCsrf !== false) params.append('_csrf', decodeURIComponent(csrf));
            init.body = params;
        }
        else if (multipart) {
            const data = new FormData();
            if (csrf && this.sendCsrf !== false) data.append('_csrf', decodeURIComponent(csrf));
            for (const [k, v] of Object.entries(multipart))
                if (v && v.content !== undefined) data.append(k, new Blob([v.content], { type: v.type || 'application/octet-stream' }), v.filename);
                else data.append(k, String(v));
            init.body = data;
        }
        else if (json !== undefined) {
            init.headers['content-type'] = 'application/json';
            init.body = JSON.stringify(json);
        }
        init.signal = AbortSignal.timeout(Number(process.env.TEST_REQUEST_TIMEOUT) || 15000);
        let response;
        try {
            response = await fetch(this.base + url, init);
        }
        catch (error) {
            // a page that never answers is a failure to report, not a hung test run
            return { status: 0, location: '', headers: new Headers(), text: `no response: ${error.name}`, body: null };
        }
        for (const cookie of response.headers.getSetCookie?.() || []) {
            const [pair] = cookie.split(';');
            const i = pair.indexOf('=');
            this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
        }
        const text = await response.text();
        let body = text;
        if ((response.headers.get('content-type') || '').includes('json')) {
            try { body = JSON.parse(text); } catch { /* keep text */ }
        }
        return { status: response.status, location: response.headers.get('location') || '', headers: response.headers, text, body };
    }
    get(url, options) { return this.request('GET', url, options); }
    post(url, form, options = {}) { return this.request('POST', url, { ...options, form }); }
    /** GET, following redirects within the app. */
    async follow(url, max = 5) {
        let res = await this.get(url);
        while (res.status >= 300 && res.status < 400 && res.location && max-- > 0)
            res = await this.get(res.location.replace(this.base, ''));
        return res;
    }
}
