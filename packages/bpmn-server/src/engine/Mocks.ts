/**
 * Mocks (docs/design/model-mocks.md): a service answered by JavaScript kept beside the model, so a model runs, is tested
 * and is simulated before its real service exists, with no delegate code.
 *
 * - `<model>.mocks.js`: the model's own mocks; `common.mocks.js`: mocks every model of the folder may use.
 * - A mock is a top-level function named as the service (`function lookupBalance(input, data) { ... }`); a dotted name
 *   (`hr.lookupEmployee`) is reached through objects (`const hr = { lookupEmployee(input, data) { ... } }`); any name at
 *   all, a Camunda job type too, through an object of that name: `const mocks = { 'io.camunda:http-json:1': ... }`.
 * - A service call is answered by the first of: the scenario's `@stub`, the model's mock, the host's service (the
 *   delegate's, or a connector), the common mock.
 * - A mock is given JSON copies of the call's input and the case's data, and its answer is the task's output, as a
 *   service's is. What it keeps between calls (a balance, the bookings made) goes in its own data file, a JSON object in
 *   the folder `mock-data/`: `mock-data/<model>.json` for the model's mocks, `mock-data/common.json` for the common
 *   ones. The mock gets it as its third argument, `store`, and what it changes there is written back when it returns;
 *   calls to one file wait for each other, so none loses another's change.
 * - Mocks answer only outside production: APP_ENV development or test (as a connector's testing answers), and not when
 *   the configuration says `mocks: false`. Elsewhere every mock file is ignored, and the server says so once.
 * - A mock runs in the script sandbox (QuickJS: no Node.js, files, network or timers; a time and a memory limit), so a
 *   mock written by anyone is safe to run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runSandboxed } from './SandboxScriptHandler.js';
import { connectorsTesting } from '../connectors/Connectors.js';

export const MOCKS_SUFFIX = '.mocks.js';
export const COMMON_MOCKS = 'common' + MOCKS_SUFFIX;
/** The folder, in the models folder, of the mocks' data files. */
export const MOCK_DATA_FOLDER = 'mock-data';

/** A mock's answer: `found` false when the file has no mock of that name. */
export interface MockAnswer { found: boolean; output?: any; file?: string }

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * The expression a mock file's function of a service's name is found by: `mocks['<name>']`, else the name as a path of
 * identifiers (`hr.lookupEmployee`). Undefined when neither is there.
 */
export function mockLookup(serviceName: string): string {
    const byName = `(typeof mocks === 'object' && mocks !== null && Object.prototype.hasOwnProperty.call(mocks, ${JSON.stringify(serviceName)}) ? mocks[${JSON.stringify(serviceName)}] : undefined)`;
    const parts = serviceName.split('.');
    if (!parts.length || !parts.every(part => IDENTIFIER.test(part)))
        return byName;
    const [root, ...rest] = parts;
    const byPath = `(typeof ${root} === 'undefined' ? undefined : ${[root, ...rest].join('?.')})`;
    return `(${byName} ?? ${byPath})`;
}

export class Mocks {
    /** A file's source, read again when it changes. */
    private readonly sources = new Map<string, { mtimeMs: number; source: string }>();
    private toldIgnored = false;
    /** The last call to each data file: the next one waits for it. */
    private readonly queues = new Map<string, Promise<unknown>>();

    constructor(private readonly server: { configuration?: any; logger?: any }) { }

    /** Whether mocks answer here: outside production (APP_ENV development or test), and not turned off. */
    get active(): boolean {
        return this.server.configuration?.mocks !== false && connectorsTesting() !== null;
    }

    private get folder(): string | undefined {
        return this.server.configuration?.definitionsPath;
    }

    /** A mock file's source, or null when there is none. */
    private source(file: string): string | null {
        const folder = this.folder;
        if (!folder) return null;
        const full = path.join(folder, file);
        let stat: fs.Stats;
        try { stat = fs.statSync(full); }
        catch { this.sources.delete(full); return null; }
        const known = this.sources.get(full);
        if (known && known.mtimeMs === stat.mtimeMs) return known.source;
        const source = fs.readFileSync(full, 'utf8');
        this.sources.set(full, { mtimeMs: stat.mtimeMs, source });
        return source;
    }

    /** The model's mock file's name. */
    static modelFile(model: string): string {
        return `${model}${MOCKS_SUFFIX}`;
    }

    /** A mock file's data file, in the models folder: `mock-data/<model>.json`, `mock-data/common.json`. */
    static dataFile(file: string): string {
        const base = file.endsWith(MOCKS_SUFFIX) ? file.slice(0, -MOCKS_SUFFIX.length) : file;
        return path.posix.join(MOCK_DATA_FOLDER, `${base}.json`);
    }

    /** A data file's object: `{}` when there is no file yet. */
    private static readStore(full: string, file: string): Record<string, any> {
        let text: string;
        try { text = fs.readFileSync(full, 'utf8'); }
        catch (error) { if (error?.code === 'ENOENT') return {}; throw error; }
        if (!text.trim()) return {};
        let store: any;
        try { store = JSON.parse(text); }
        catch (error) { throw new Error(`Mock data ${file} is not JSON: ${error.message}`); }
        if (!store || typeof store !== 'object' || Array.isArray(store))
            throw new Error(`Mock data ${file} must hold a JSON object`);
        return store;
    }

    /** Writes a data file whole: to a file beside it, then renamed over it. */
    private static writeStore(full: string, store: Record<string, any>) {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        const temporary = `${full}.${process.pid}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify(store, null, 2) + '\n');
        fs.renameSync(temporary, full);
    }

    /** Runs `work` after the last call to the same data file has ended. */
    private queued<T>(full: string, work: () => Promise<T>): Promise<T> {
        const run = (this.queues.get(full) ?? Promise.resolve()).then(work, work);
        const settled = run.catch(() => { });
        this.queues.set(full, settled);
        settled.then(() => { if (this.queues.get(full) === settled) this.queues.delete(full); });
        return run;
    }

    /** Production (or mocks turned off) with mock files there: said once, as the server's warning. */
    private tellIgnored(file: string) {
        if (this.toldIgnored || this.source(file) === null) return;
        this.toldIgnored = true;
        const why = this.server.configuration?.mocks === false ? 'mocks are turned off (mocks: false)' : 'mocks answer only where APP_ENV is development or test';
        const text = `Mocks ignored: ${why}; ${file} and any other .mocks.js file are not used`;
        if (this.server.logger?.warn) this.server.logger.warn(text); else console.warn(text);
    }

    /**
     * The mock of `serviceName` in `file` (the model's, or common.mocks.js), called with copies of the input and the
     * case's data, and the file's data (`mock-data/`), written back when the mock changed it. `found` false when there
     * is no such file or mock, or mocks do not answer here.
     */
    async answer(file: string, serviceName: string, input: any, data: any, options: { log?: (text: string) => void; timeLimit?: number } = {}): Promise<MockAnswer> {
        if (!serviceName) return { found: false };
        if (!this.active) {
            this.tellIgnored(file);
            return { found: false };
        }
        const source = this.source(file);
        if (source === null) return { found: false };
        const dataFile = Mocks.dataFile(file);
        const full = path.join(this.folder, dataFile);
        return this.queued(full, async () => {
            const store = Mocks.readStore(full, dataFile);
            const before = JSON.stringify(store);
            const body = `${source}
;const __mock = ${mockLookup(serviceName)};
if (typeof __mock !== 'function') return { found: false };
return { found: true, output: await __mock(input, data, __store) };`;
            const { result, back } = await runSandboxed({ input: input ?? {}, data: data ?? {}, __store: store }, body, {
                name: `${file}: ${serviceName}`, timeLimit: options.timeLimit ?? 200, log: options.log, returned: '{ store: __store }',
            });
            if (!result?.found) return { found: false };
            const after = back?.store;
            if (after && typeof after === 'object' && !Array.isArray(after) && JSON.stringify(after) !== before)
                Mocks.writeStore(full, after);
            return { found: true, output: result.output === null ? undefined : result.output, file };
        });
    }

    /** The model's mock files there are: `<model>.mocks.js`, and common.mocks.js. */
    files(model: string): string[] {
        return [Mocks.modelFile(model), COMMON_MOCKS].filter(file => this.source(file) !== null);
    }
}
