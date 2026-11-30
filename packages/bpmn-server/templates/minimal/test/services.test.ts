// Your services, one at a time, with no model and no case: each scenario calls ONE service with an input, as a person
// (or as nobody: SYSTEM), and says what must come back. Try a service here before a model calls it, and again when it changes.
//
//   node --import tsx --test test/services.test.ts                      all the scenarios
//   node --import tsx --test --test-name-pattern managerOf test/services.test.ts      those of one service
//
// The application runs in memory (no database, no timers). A service is one of two things:
//   - a method of your services (src/appDelegate.ts), by name: 'greet', or 'hr.managerOf' for one inside an object;
//   - a connector's operation (an API in processes/connectors, see Settings, Contract), as 'connector/operationId':
//     'hr/listEmployees'. That one calls the real application, so use a test environment: what it writes is test data.
// A call answers { ok, output } or { ok: false, error: { code, message } }; a service that raises a BPMN error
// ({ bpmnError: 'RecordFailed' }) is failed, with that code, not passed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { callService } from 'bpmn-server';
import { BPMNServer, Logger, MemoryDocumentStore, webConfiguration } from 'bpmn-web';
import { config } from '../src/config.js';
import { AppDelegate } from '../src/appDelegate.js';

interface Scenario {
    /** What it shows, in a sentence: it is the test's name. */
    name: string;
    /** A method of your services ('greet', 'hr.managerOf'), or a connector's operation ('hr/listEmployees'). */
    service: string;
    /** The input, as a model's service task would give it. */
    input?: Record<string, any>;
    /** Who the call is for: their userName (the one they sign in with). None: SYSTEM, as a timer's call is. */
    as?: string;
    /** What must come back. `ok` (default true); `error` the code of a failure, `output` what the answer must hold (an object: those fields; a function: a check). */
    expect?: { ok?: boolean; error?: string; output?: Record<string, any> | ((output: any) => boolean) };
}

// ---- the scenarios: change these, add yours ------------------------------------------------------------------------
const scenarios: Scenario[] = [
    { name: 'greets a person by name', service: 'greet', input: { name: 'Ada' }, expect: { output: out => String(out).startsWith('Hello Ada') } },
    { name: 'greets nobody when there is no name', service: 'greet', input: {}, expect: { output: out => String(out).startsWith('Hello there') } },
    { name: 'a service that does not exist is said, not passed', service: 'nope', expect: { ok: false, error: 'NO_SERVICE' } },

    // An integration point, once its connector is made (Settings, Contract). The first as the person it is for:
    // { name: 'a manager reads their people', service: 'hr/listEmployees', as: 'sarah.chen@example.test', expect: { output: out => Array.isArray(out) } },
    // { name: 'a stranger is refused', service: 'hr/listEmployees', as: 'nobody', expect: { ok: false, error: 'HTTP_403' } },
    // { name: 'the manager of an employee', service: 'managerOf', input: { userName: 'david.kim@example.test' }, expect: { output: { userName: 'sarah.chen@example.test' } } },
];
// ---------------------------------------------------------------------------------------------------------------------

let server: BPMNServer;
before(async () => {
    const store = new MemoryDocumentStore();
    const logger = () => new Logger({ toConsole: false });
    const configuration = webConfiguration({ ...config, timers: { precision: 1000, pollInterval: 0 }, documentStore: () => store, logger }, AppDelegate);
    server = new BPMNServer(configuration, logger(), { cron: false });
    await server.ready;
    await server.dataStore.install();
    await server.definitions.rebuild();
});
after(async () => { await server?.shutdown(); setImmediate(() => process.exit(0)); });

for (const scenario of scenarios) {
    test(`${scenario.service}: ${scenario.name}`, async () => {
        const answer = await callService(server, scenario.service, scenario.input ?? {}, scenario.as);
        const want = scenario.expect ?? {};
        const shown = answer.ok ? `ok: ${JSON.stringify(answer.output)}` : `${answer.error.code}: ${answer.error.message}`;
        assert.equal(answer.ok, want.ok ?? true, `${scenario.service} answered ${shown}`);
        if (want.error) assert.equal(answer.error?.code, want.error, shown);
        if (typeof want.output === 'function') assert.ok(want.output(answer.output), `the output is not what is expected: ${shown}`);
        else if (want.output) assert.deepEqual(Object.fromEntries(Object.keys(want.output).map(k => [k, answer.output?.[k]])), want.output, shown);
    });
}
