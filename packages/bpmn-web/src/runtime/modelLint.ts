import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { IModelIssue } from 'bpmn-server';

/**
 * The editor's modeling rules (bpmnlint), run on the server: what the editor's Problems lists beside bpmn-server's
 * checks, for a client that has no editor (API v3's check and save; an AI agent). The same configuration as the
 * editor's: modeler/src/lint/bpmnlintrc.json (bpmnlint's recommended rules, changed), then the team's changes saved by
 * the editor's Rules dialog (bpmnlint.json in the models folder). Each finding is an issue coded bpmnlint/<rule>,
 * as the editor names it.
 */

const require = createRequire(import.meta.url);
/** bpmn-web's own folder: dist/runtime/ when built, src/runtime/ in the repository. */
const PACKAGE_ROOT = path.join(import.meta.dirname, '..', '..');
export const TEAM_RULES_FILE = 'bpmnlint.json';

let base: { extends?: string | string[], rules?: Record<string, string> } | null = null;
function baseConfig() {
    return base ??= JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'modeler', 'src', 'lint', 'bpmnlintrc.json'), 'utf8'));
}
function teamRules(definitionsPath?: string): Record<string, string> {
    if (!definitionsPath) return {};
    try { return JSON.parse(fs.readFileSync(path.join(definitionsPath, TEAM_RULES_FILE), 'utf8')).rules ?? {}; }
    catch { return {}; }
}

const SEVERITY = { error: 'error', warn: 'warning', warning: 'warning', info: 'info' } as const;

/**
 * The model's findings by the editor's rules: [] when it does not parse (bpmn-server's check says why), or when
 * bpmnlint can not be loaded. `definitionsPath`: where the team's changes are.
 */
export async function lintModel(source: string, definitionsPath?: string): Promise<IModelIssue[]> {
    let Linter, NodeResolver, BpmnModdle;
    try {
        ({ Linter } = require('bpmnlint'));
        NodeResolver = require('bpmnlint/lib/resolver/node-resolver');
        ({ BpmnModdle } = await import('bpmn-moddle'));
    }
    catch { return []; }
    let root;
    try { root = (await new BpmnModdle().fromXML(String(source ?? ''))).rootElement; }
    catch { return []; }
    // the rules read each element's <incoming> and <outgoing>, which BPMN does not require (a model written by hand or
    // by an AI often has only the flows): filled in from the flows, as the editor does when it opens a model
    const containers = [...(root.rootElements ?? []).filter(e => e.$type === 'bpmn:Process')];
    for (let i = 0; i < containers.length; i++)
        containers.push(...(containers[i].flowElements ?? []).filter(e => e.flowElements));
    for (const container of containers)
        for (const flow of (container.flowElements ?? []).filter(e => e.$type === 'bpmn:SequenceFlow')) {
            if (flow.sourceRef && !(flow.sourceRef.outgoing ??= []).includes(flow)) flow.sourceRef.outgoing.push(flow);
            if (flow.targetRef && !(flow.targetRef.incoming ??= []).includes(flow)) flow.targetRef.incoming.push(flow);
        }
    const config = baseConfig();
    const linter = new Linter({ config: { ...config, rules: { ...(config.rules ?? {}), ...teamRules(definitionsPath) } }, resolver: new NodeResolver({ require }) });
    let reports: Record<string, { id?: string, message: string, category?: string }[]>;
    try { reports = await linter.lint(root); }
    catch { return []; }
    const issues: IModelIssue[] = [];
    for (const [rule, found] of Object.entries(reports))
        for (const report of found) {
            const severity = SEVERITY[report.category ?? 'warn'] ?? 'warning';
            issues.push({ severity, code: `bpmnlint/${rule}`, message: report.message, ...(report.id ? { elementId: report.id } : {}) } as IModelIssue);
        }
    return issues;
}
