import FS from 'node:fs';
import path from 'node:path';
import { DMNParser } from 'bpmn-server';
import { isSafeModelName } from '../middleware/modelName.js';
import { attachingModels } from '../policyView.js';
import { movePolicyFolder, rulePolicyNames, policyFileOf, testRules, compileRules, commonRules, POLICY_POOL } from '../../index.js';
import { policyNames, SecurityPolicy, notificationPolicyNames } from '../../index.js';
import type { PolicyKind } from '../../index.js';
import { loadDecisionTests, saveDecisionTests, checkDecisionTests, runDecisionTestsInEngine } from '../../testing/decisionTests.js';

/*
 * The policies, in API v3 (docs/design/roadmap-3.8.md, "Before the 3.8 release"): what the editor's routes under /model do
 * (routes/model.ts), for a client with a token or the service key: an AI agent, a script.
 *
 * Two kinds of file, by `kind`:
 * - `rules` (the default): the policies since 3.8, `policies/<Name>.rules`, with their tests `<Name>.rules.feature`,
 *   attached by `owf:policy`;
 * - `assignment`, `security`, `notification`: the decision tables before 3.8, `<kind>/<Name>.dmn.xml`, with their tests as
 *   a decision's (a list), attached by `owf:<kind>Policy`.
 * Each kind is the Policies add-on's: off, 404.
 */

export const POLICY_KINDS = ['rules', 'assignment', 'security', 'notification'] as const;
export type ApiPolicyKind = typeof POLICY_KINDS[number];

export class PolicyError extends Error {
    constructor(readonly status: number, message: string, readonly code: string, readonly details?: object) { super(message); }
}

/** What a kind is: where its files are, its tests, the attribute a model names it by. */
function kindOf(dir: string, kind: ApiPolicyKind) {
    if (kind === 'rules') {
        const file = (name: string) => policyFileOf(dir, name);
        return {
            names: () => rulePolicyNames(dir),
            file, relative: (name: string) => `${POLICY_POOL}/${name}.rules`,
            testsFile: (name: string) => file(name).replace(/\.rules$/, '.rules.feature'),
            attribute: 'policy',
        };
    }
    const folder = () => movePolicyFolder(dir, kind as PolicyKind);
    const names = { assignment: () => policyNames(dir), security: () => new SecurityPolicy(dir).names(), notification: () => notificationPolicyNames(dir) }[kind];
    return {
        names, file: (name: string) => path.join(folder(), `${name}.dmn.xml`), relative: (name: string) => `${kind}/${name}.dmn.xml`,
        // a decision's tests: under <name>.policy for assignment's (as the editor keeps them), <name>.<kind>-policy for the others
        testsKey: (name: string) => kind === 'assignment' ? `${name}.policy` : `${name}.${kind}-policy`,
        attribute: `${kind}Policy`,
    };
}

const read = (file: string) => FS.existsSync(file) ? FS.readFileSync(file, 'utf8') : null;

export class PolicyOperations {
    constructor(readonly server) { }

    private get dir(): string { return this.server.configuration.definitionsPath; }

    /** The kind asked for (`rules` when none), or a 400. */
    kind(value: unknown): ApiPolicyKind {
        const kind = value === undefined || value === '' ? 'rules' : String(value);
        if (!(POLICY_KINDS as readonly string[]).includes(kind))
            throw new PolicyError(400, `kind is ${POLICY_KINDS.join(', ')}`, 'BAD_KIND');
        return kind as ApiPolicyKind;
    }
    private assertName(name: string) {
        if (!isSafeModelName(name)) throw new PolicyError(400, 'Invalid policy name', 'BAD_NAME');
    }
    private assertExists(name: string, kind: ApiPolicyKind) {
        this.assertName(name);
        if (!FS.existsSync(kindOf(this.dir, kind).file(name)))
            throw new PolicyError(404, `No ${kind} policy ${name} (${kindOf(this.dir, kind).relative(name)})`, 'POLICY_NOT_FOUND');
    }

    /** The models that use a policy, and where (the process, or a task). */
    models(name: string, kind: ApiPolicyKind) {
        return attachingModels(this.dir, name, kindOf(this.dir, kind).attribute);
    }

    /** A policy's problems: a .rules' as compiled (line, severity, message), a DMN's as parsed and checked. */
    async problems(kind: ApiPolicyKind, name: string, source: string) {
        if (kind === 'rules')
            return compileRules(source, name, commonRules(this.dir), this.dir).problems
                .map(p => ({ line: p.line ?? null, severity: p.severity ?? 'error', message: p.message }));
        if (!/<(\w+:)?definitions[\s>]/.test(source)) return [{ line: null, severity: 'error', message: 'Not a DMN file: no <definitions>' }];
        try {
            const definitions = await DMNParser.parse(source);
            if (!definitions.decisions.length) return [{ line: null, severity: 'error', message: 'No decision in the file' }];
            return DMNParser.check(definitions).map(i => ({ line: null, severity: 'error', message: i.message, ...(i.decisionId ? { decision: i.decisionId } : {}), ...(i.ruleIndex !== undefined ? { rule: i.ruleIndex + 1 } : {}) }));
        }
        catch (error) { return [{ line: null, severity: 'error', message: `Not a DMN file: ${error?.message ?? error}` }]; }
    }

    /** Every policy of a kind, or of all of them: its name, kind, and the models using it. */
    list(kind?: ApiPolicyKind) {
        const kinds = kind ? [kind] : [...POLICY_KINDS];
        return kinds.flatMap(k => kindOf(this.dir, k).names().map(name => ({ name, kind: k, models: this.models(name, k).map(m => m.model) })));
    }

    /** One policy: its source (a .rules' text, a DMN's xml), its tests, the models using it, its problems. */
    async get(name: string, kind: ApiPolicyKind) {
        this.assertExists(name, kind);
        const k = kindOf(this.dir, kind);
        const source = read(k.file(name))!;
        const tests = kind === 'rules' ? { feature: read(k.testsFile!(name)) } : { tests: await loadDecisionTests(k.testsKey!(name)) };
        return { name, kind, file: k.relative(name), ...(kind === 'rules' ? { text: source } : { xml: source }), ...tests,
            models: this.models(name, kind), problems: await this.problems(kind, name, source) };
    }

    /**
     * Saves a policy, and its tests when given: a .rules' { text, feature? }, a DMN's { xml, tests? }. With base (the
     * source as it was read), only over that: someone else's change since is refused (409). A DMN that does not parse is
     * not saved; a .rules is saved with its problems, as the editor does, for them to be fixed.
     */
    async save(user, name: string, kind: ApiPolicyKind, body: any) {
        this.assertName(name);
        const k = kindOf(this.dir, kind);
        const source = kind === 'rules' ? body?.text : body?.xml;
        if (typeof source !== 'string') throw new PolicyError(400, kind === 'rules' ? 'text, the policy, is required' : 'xml, the decision table, is required', 'BAD_SOURCE');
        const current = read(k.file(name));
        if (typeof body?.base === 'string' && current !== null && current !== body.base)
            throw new PolicyError(409, `${k.relative(name)} changed since it was read: read it again`, 'POLICY_CHANGED');
        const problems = await this.problems(kind, name, source);
        if (kind !== 'rules' && problems.length && /^Not a DMN file|^No decision/.test(problems[0].message))
            throw new PolicyError(400, problems[0].message, 'BAD_DMN');
        if (kind === 'rules') {
            if (body?.feature !== undefined && typeof body.feature !== 'string') throw new PolicyError(400, 'feature, its tests, is a .feature text', 'BAD_FEATURE');
        }
        else if (body?.tests !== undefined) {
            const wrong = checkDecisionTests(body.tests);
            if (wrong.length) throw new PolicyError(400, wrong.join('; '), 'BAD_TESTS');
        }
        FS.mkdirSync(path.dirname(k.file(name)), { recursive: true });
        FS.writeFileSync(k.file(name), source);
        if (kind === 'rules' && typeof body?.feature === 'string') FS.writeFileSync(k.testsFile!(name), body.feature);
        if (kind !== 'rules' && body?.tests !== undefined) await saveDecisionTests(k.testsKey!(name), body.tests, user?.userName);
        return { name, kind, file: k.relative(name), created: current === null, problems };
    }

    /** A policy checked, saved or given (text or xml): its problems, and a .rules' rules by name. Changes nothing. */
    async check(name: string, kind: ApiPolicyKind, body: any) {
        this.assertName(name);
        const k = kindOf(this.dir, kind);
        const given = kind === 'rules' ? body?.text : body?.xml;
        const source = typeof given === 'string' ? given : read(k.file(name));
        if (source === null) throw new PolicyError(404, `No ${k.relative(name)}: give it (${kind === 'rules' ? 'text' : 'xml'}), or save it first`, 'POLICY_NOT_FOUND');
        const problems = await this.problems(kind, name, source);
        return { name, kind, valid: !problems.some(p => p.severity === 'error'), problems,
            ...(kind === 'rules' ? { rules: compileRules(source, name, commonRules(this.dir), this.dir).rules.map(r => r.name) } : {}) };
    }

    /**
     * Runs a policy's tests, saved or given: a .rules' scenarios ({ text?, feature?, scenario? }: one scenario by name),
     * a DMN's decision tests ({ tests? }, on the saved table).
     */
    async test(name: string, kind: ApiPolicyKind, body: any) {
        this.assertName(name);
        const k = kindOf(this.dir, kind);
        if (kind === 'rules') {
            const text = typeof body?.text === 'string' ? body.text : read(k.file(name));
            const feature = typeof body?.feature === 'string' ? body.feature : read(k.testsFile!(name));
            if (text === null || feature === null)
                throw new PolicyError(404, `No ${k.relative(name)} or its tests (.rules.feature): save them, or give them`, 'NO_TESTS');
            const only = typeof body?.scenario === 'string' && body.scenario.trim() ? body.scenario.trim() : null;
            const result = await testRules({ rules: text, feature, file: name, decisionsFolder: this.dir, only, common: read(path.join(this.dir, 'common.rules')) });
            if (only && !result.scenarios.length) throw new PolicyError(404, `No scenario "${only}" in its tests`, 'SCENARIO_NOT_FOUND');
            return { name, kind, ...result };
        }
        this.assertExists(name, kind);
        const tests = body?.tests ?? await loadDecisionTests(k.testsKey!(name));
        const wrong = checkDecisionTests(tests);
        if (wrong.length) throw new PolicyError(400, wrong.join('; '), 'BAD_TESTS');
        const results = await runDecisionTestsInEngine(this.server, k.relative(name), tests);
        return { name, kind, passed: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results };
    }

    /** Deletes a policy and its tests; one a model uses is refused (409, naming them) unless forced. */
    async remove(name: string, kind: ApiPolicyKind, { force = false } = {}) {
        this.assertExists(name, kind);
        const k = kindOf(this.dir, kind);
        const models = this.models(name, kind);
        if (models.length && !force)
            throw new PolicyError(409, `${name} is used by ${models.map(m => m.model).join(', ')}: detach it there first, or delete with force=true`, 'POLICY_IN_USE', { models });
        FS.rmSync(k.file(name), { force: true });
        if (kind === 'rules') FS.rmSync(k.testsFile!(name), { force: true });
        else await saveDecisionTests(k.testsKey!(name), [], undefined);
        return { name, kind, deleted: true, ...(models.length ? { usedBy: models.map(m => m.model) } : {}) };
    }
}
