// Runs the Gherkin scenarios of test/services/*.feature: each one calls a service on its own, with no model and no case.
//
//   node --import tsx --test test/services.features.ts
//   node --import tsx --test --test-name-pattern managerOf test/services.features.ts      the scenarios whose name has it
//
// A scenario is a test; the step that failed is the message. The steps are in docs: @call, @login and @check
// (bpmn-server docs, "Tests as Gherkin").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { engineTests } from 'bpmn-web';
import { startApp } from './app.js';

const folder = path.join(import.meta.dirname, 'services');
let server;
before(async () => { server = await startApp(); });
after(async () => { await server?.shutdown(); setImmediate(() => process.exit(0)); });

for (const file of fs.readdirSync(folder).filter(f => f.endsWith('.feature')).sort()) {
    const source = fs.readFileSync(path.join(folder, file), 'utf8');
    // a scenario is a test: the file is run when the first of its scenarios is, and each is then reported by its own name
    let results: Promise<any[]> | undefined;
    const elements = () => results ??= engineTests(server).runFeature(source, file).then(r => r.flatMap(feature => feature.elements));
    const names = [...source.matchAll(/^\s*Scenario(?: Outline)?:\s*(.+)$/gm)].map(m => m[1].trim());
    for (const name of names) {
        test(`${file}: ${name}`, async () => {
            const element = (await elements()).find(e => e.name === name);
            assert.ok(element, `the scenario '${name}' did not run`);
            const failed = element.steps.find(step => step.result.status === 'failed');
            assert.equal(failed, undefined, failed ? `${failed.keyword}${failed.name}: ${failed.result.error_message}` : '');
            assert.ok(element.steps.every(step => step.result.status === 'passed' || step.result.status === 'skipped'));
        });
    }
}
