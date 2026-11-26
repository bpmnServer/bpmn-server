#!/usr/bin/env node
/*
 * bpmn-web-e2e [--config e2e.config.json] [--scenario <part of a name>] [--feature <model>] [--headed] [--strict]
 *
 * Replays the models' `.feature` scenarios in a browser, through the application's own pages (docs/docs/e2e.md), and writes
 * its evidence. Exit 0: nothing failed (and with --strict, nothing was left not run); 1: a scenario failed; 2: could not start.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runE2E } from './run.js';

const args = process.argv.slice(2);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
if (args.includes('--help') || args.includes('-h')) {
    console.log('usage: bpmn-web-e2e [--config e2e.config.json] [--scenario <text>] [--feature <model>] [--headed] [--strict]');
    process.exit(0);
}
const configFile = path.resolve(option('--config') ?? 'e2e.config.json');
if (!fs.existsSync(configFile)) { console.error(`no config at ${configFile} (see docs/docs/e2e.md)`); process.exit(2); }

try {
    const { results, evidence } = await runE2E({ configFile, scenario: option('--scenario'), feature: option('--feature'), headed: args.includes('--headed') });
    console.log(fs.readFileSync(path.join(evidence, 'run.log'), 'utf8'));
    console.log(`evidence: ${evidence}`);
    const failed = results.some(r => r.status === 'failed');
    const left = results.some(r => r.status === 'not run');
    process.exit(failed || (args.includes('--strict') && left) ? 1 : 0);
}
catch (error) {
    console.error('could not run the browser test:', error.message);
    process.exit(2);
}
