/**
 * The application's tests in one place (3.9's Testing page, /ui/#testing; the Design dashboard runs them too): every
 * model's scenarios (<model>.feature), every decision's tests, every rules policy's tests (<Name>.rules.feature),
 * each with its last result; and running a set of them. A model's scenarios keep their runs (their instances, as the
 * Test tab does); a decision's and a policy's results are kept in the session, as the dashboard keeps them.
 */
import FS from 'node:fs';
import path from 'node:path';
import { listScenarioSets, loadScenarios, withRuns, saveScenarios, saveRuns, runScenarioInEngine, listDecisionTestSets } from './scenarios.js';
import { loadDecisionTests, runDecisionTestsInEngine } from './decisionTests.js';
import { modelElements } from './modelCoverage.js';
import { reachedIn } from './coverage.js';
import { policySummaries, runPolicyTests } from '../routes/policyView.js';

const DMN_FILE = /\.dmn(\.xml)?$/i;

export type TestCategory = 'process' | 'decision' | 'policy';
export interface SuiteTest {
    /** category:artifact:name: the same test every time */
    id: string;
    category: TestCategory;
    name: string;
    artifact: { kind: 'model' | 'decision' | 'policy'; name: string; href: string };
    result: 'passed' | 'failed' | 'not-run';
    at?: string;
    /** why it failed: its failed step, else its failed checks */
    why?: string;
    /** a scenario's last run: its case */
    instanceId?: string;
}
export interface SuiteRun { at: string; scope: string; passed: number; failed: number; by?: string }
export interface Which { model?: string; decision?: string; policy?: string; test?: string }

/** Why a scenario or a decision's test failed: its failed step, else its failed checks. */
export function failedChecks(result): string {
    const step = result.steps?.find(s => !s.ok);
    if (step) return `step ${step.element}: ${step.error}`;
    return (result.checks ?? []).filter(c => !c.ok).map(c => `${c.what} (was ${JSON.stringify(c.actual)})`).join('; ');
}

const href = (kind: 'model' | 'decision' | 'policy', name: string) => kind === 'model' ? `/model/edit/${encodeURIComponent(name)}`
    : kind === 'decision' ? `/model/decision/${encodeURIComponent(name)}` : `/model/policy/${encodeURIComponent(name)}`;
const idOf = (category: TestCategory, artifact: string, name: string) => `${category}:${artifact}:${name}`;

/** The names of a rules policy's tests: its .rules.feature's scenarios. */
function policyTestNames(dir: string, name: string): string[] {
    const file = path.join(dir, 'policies', `${name}.rules.feature`);
    const alt = path.join(dir, `${name}.rules.feature`);
    const at = FS.existsSync(file) ? file : FS.existsSync(alt) ? alt : null;
    if (!at) return [];
    return FS.readFileSync(at, 'utf8').split(/\r?\n/).map(l => /^\s*Scenario(?: Outline)?:\s*(.+?)\s*$/.exec(l)?.[1]).filter(Boolean) as string[];
}

/** Every test with its last result. `kept`: the session's results of decisions and policies. */
export async function listSuite(server, dir: string, kept: any = {}, on: (addOn: string) => boolean = () => true): Promise<SuiteTest[]> {
    const files = FS.existsSync(dir) ? FS.readdirSync(dir) : [];
    const tests: SuiteTest[] = [];
    for (const set of await listScenarioSets()) {
        if (!set.count || !files.includes(set.model + '.bpmn')) continue;
        for (const scenario of await withRuns(server, set.model, await loadScenarios(set.model)) as any[]) {
            const run = (scenario.runs ?? [])[0];
            tests.push({ id: idOf('process', set.model, scenario.name), category: 'process', name: scenario.name,
                artifact: { kind: 'model', name: set.model, href: href('model', set.model) },
                result: !run ? 'not-run' : run.ok ? 'passed' : 'failed', at: run?.at, instanceId: run?.instanceId,
                why: run && !run.ok ? (run.error || failedChecks(run)) : undefined });
        }
    }
    for (const set of await listDecisionTestSets()) {
        if (!set.count || !files.some(f => DMN_FILE.test(f) && f.replace(DMN_FILE, '') === set.decision)) continue;
        const results = kept.decisions?.[set.decision];
        for (const test of await loadDecisionTests(set.decision)) {
            const r = results?.results?.find(x => x.name === test.name);
            tests.push({ id: idOf('decision', set.decision, test.name), category: 'decision', name: test.name,
                artifact: { kind: 'decision', name: set.decision, href: href('decision', set.decision) },
                result: !r ? 'not-run' : r.ok ? 'passed' : 'failed', at: results?.at, why: r && !r.ok ? r.why : undefined });
        }
    }
    if (on('policies'))
        for (const policy of policySummaries(dir)) {
            const results = kept.policies?.[policy.name];
            for (const name of policyTestNames(dir, policy.name)) {
                const r = results?.results?.find(x => x.name === name);
                tests.push({ id: idOf('policy', policy.name, name), category: 'policy', name,
                    artifact: { kind: 'policy', name: policy.name, href: href('policy', policy.name) },
                    result: !r ? 'not-run' : r.ok ? 'passed' : 'failed', at: results?.at, why: r && !r.ok ? r.why : undefined });
            }
        }
    return tests;
}

/**
 * Runs the tests `which` names: a model's scenarios (one of them: `test`), a decision's, a policy's; none named,
 * all of them. Keeps a decision's and a policy's results in `kept` (the session's), a scenario's run with it.
 * Its results by artifact, and the counts.
 */
export async function runSuite(server, dir: string, which: Which, userName: string | undefined, kept: any, on: (addOn: string) => boolean = () => true) {
    const files = FS.existsSync(dir) ? FS.readdirSync(dir) : [];
    const at = new Date().toISOString();
    kept.decisions ??= {}; kept.policies ??= {};
    const ran = { models: {} as Record<string, any>, decisions: {} as Record<string, any>, policies: {} as Record<string, any> };
    let passed = 0, failed = 0;
    const note = (into, name, results) => {
        const out = results.map(r => ({ name: r.name, ok: r.ok, why: r.ok ? undefined : (r.error || failedChecks(r)) }));
        const failures = out.filter(r => !r.ok).map(r => ({ name: r.name, why: r.why }));
        into[name] = { passed: out.length - failures.length, failed: failures.length, failures, results: out, at };
        passed += out.length - failures.length;
        failed += failures.length;
    };
    const all = !which.model && !which.decision && !which.policy;

    if (on('policies') && (which.policy || all)) {
        const names = which.policy ? [which.policy] : policySummaries(dir).filter(p => p.tests).map(p => p.name);
        for (const name of names) { note(ran.policies, name, await runPolicyTests(dir, name)); kept.policies[name] = ran.policies[name]; }
    }
    if (which.model || all) {
        const names = which.model ? [which.model] : (await listScenarioSets()).filter(s => s.count).map(s => s.model);
        for (const name of names) {
            if (!files.includes(name + '.bpmn')) continue;
            const results = [], scenarios = await withRuns(server, name, await loadScenarios(name));
            const { listeners } = await modelElements(FS.readFileSync(path.join(dir, name + '.bpmn'), 'utf8'));
            for (const scenario of scenarios as any[]) {      // one after another: they may share state
                if (which.test && scenario.name !== which.test) continue;
                const result = await runScenarioInEngine(server, name, scenario, userName);
                results.push(result);
                // this is the scenario's last run now, as in the Test tab: its instance replaces the one before
                for (const old of scenario.runs ?? [])
                    if (String(old.instanceId).startsWith('test-'))
                        await server.engine.deleteInstances({ id: old.instanceId }).catch(() => { });
                scenario.runs = result.instance ? [{
                    instanceId: result.instance.id, at, how: 'dashboard', ok: result.ok, error: result.error, checks: result.checks, steps: result.steps,
                    reached: [...reachedIn(result.instance.items, listeners)],
                }] : [];
            }
            await saveScenarios(name, scenarios, userName);
            await saveRuns(server, name, scenarios);
            note(ran.models, name, results);
        }
    }
    if (which.decision || all) {
        const names = which.decision ? [which.decision] : (await listDecisionTestSets()).filter(s => s.count).map(s => s.decision);
        for (const name of names) {
            const file = files.find(f => DMN_FILE.test(f) && f.replace(DMN_FILE, '') === name);
            if (!file) continue;
            note(ran.decisions, name, await runDecisionTestsInEngine(server, file, await loadDecisionTests(name)));
            kept.decisions[name] = ran.decisions[name];
        }
    }
    return { ran, passed, failed, at };
}
