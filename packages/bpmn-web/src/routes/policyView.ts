/**
 * The policies (policies/<Name>.rules, owf:policy) as the Design page shows them (docs/docs/add-ons/policies.md): what
 * each decides, its rules, its problems, its tests, the models that attach it, and its text laid out to read (the
 * viewer); its tests run as a model's and a decision's are.
 */
import FS from 'node:fs';
import path from 'node:path';
import { rulePolicyNames, policySet, policyFileOf, testRules, type RuleSet } from '../index.js';

/** A line of a policy, to read: its keyword set apart, a comment muted, a table row as it is. */
export interface PolicyLine { kind: 'header' | 'section' | 'rule' | 'step' | 'definition' | 'table' | 'comment' | 'blank' | 'text'; indent: string; keyword?: string; text: string }

export interface PolicySummary {
    name: string;
    /** the rules, the definitions */
    rules: number;
    definitions: number;
    /** what it decides, in a few words: who, when, told, times, access, case */
    decides: string[];
    errors: number;
    warnings: number;
    problems: { line: number; severity: string; message: string }[];
    /** scenarios in its .rules.feature (an outline's examples each one) */
    tests: number;
    /** the models that attach it (owf:policy), each with where: the process, or a task's id */
    models: { model: string; where: string[] }[];
    lines: PolicyLine[];
}

const KEYWORDS = /^(Policy:|Rules:|Definitions:|Rule:|When|And|If|Then|But)(?=\s|$)/;

/** A policy's text, line by line, to read. */
export function policyLines(text: string): PolicyLine[] {
    return String(text ?? '').replace(/\r\n/g, '\n').split('\n').map(raw => {
        const indent = /^\s*/.exec(raw)![0];
        const line = raw.slice(indent.length);
        if (!line) return { kind: 'blank', indent, text: '' };
        if (line.startsWith('#')) return { kind: 'comment', indent, text: line };
        if (line.startsWith('|')) return { kind: 'table', indent, text: line };
        const m = KEYWORDS.exec(line);
        if (!m) return { kind: 'definition', indent, text: line };
        const keyword = m[1];
        const kind = keyword === 'Policy:' || keyword === 'Rules:' ? 'header' : keyword === 'Definitions:' ? 'section' : keyword === 'Rule:' ? 'rule' : 'step';
        return { kind, indent, keyword, text: line.slice(keyword.length) };
    }) as PolicyLine[];
}

/** What a policy decides, from its rules' actions and events. */
function decidesOf(set: RuleSet): string[] {
    const verbs = new Set(set.rules.flatMap(r => r.actions.map(a => a.verb)));
    const out: string[] = [];
    if (['assign', 'offer', 'give', 'escalate', 'takeBack', 'decision', 'table'].some(v => verbs.has(v as any))) out.push('who');
    if (verbs.has('due') || verbs.has('priority') || verbs.has('followUp')) out.push('when');
    if (verbs.has('tell') || verbs.has('remind')) out.push('told');
    if (verbs.has('escalate')) out.push('escalation');
    if (set.rules.some(r => r.when.on === 'time')) out.push('times');
    if (set.rules.some(r => r.when.on === 'case')) out.push('case');
    if (verbs.has('allow') || verbs.has('deny')) out.push('access');
    return out;
}

/** Scenarios in a feature: each Scenario, an outline once for each of its examples. */
export function scenarioCount(feature: string): number {
    let count = 0, outline = false, rows = -1;
    for (const raw of String(feature ?? '').split(/\r?\n/)) {
        const line = raw.trim();
        if (/^Scenario Outline:/.test(line)) { outline = true; rows = -1; continue; }
        if (/^Scenario:/.test(line)) { count++; outline = false; continue; }
        if (outline && /^Examples:/.test(line)) { rows = 0; continue; }
        if (outline && rows >= 0 && line.startsWith('|')) { if (rows > 0) count++; rows++; }
    }
    return count;
}

/** The models of a folder that attach a policy, and where (the process, or a task's id). */
export function attachingModels(dir: string, name: string): { model: string; where: string[] }[] {
    let files: string[] = [];
    try { files = FS.readdirSync(dir).filter(f => f.endsWith('.bpmn')); } catch { return []; }
    const out: { model: string; where: string[] }[] = [];
    for (const file of files) {
        let xml = '';
        try { xml = FS.readFileSync(path.join(dir, file), 'utf8'); } catch { continue; }
        const where: string[] = [];
        for (const m of xml.matchAll(/<(?:[\w-]+:)?(\w+)\b([^>]*?)\/?>/g)) {
            const attr = /\sowf:policy\s*=\s*"([^"]*)"/.exec(m[2])?.[1];
            if (!attr || !attr.split(',').map(v => v.trim()).includes(name)) continue;
            where.push(m[1] === 'process' ? 'the process' : (/\sname\s*=\s*"([^"]*)"/.exec(m[2])?.[1] || /\sid\s*=\s*"([^"]*)"/.exec(m[2])?.[1] || m[1]));
        }
        if (where.length) out.push({ model: file.slice(0, -'.bpmn'.length), where });
    }
    return out;
}

/** Every policy of a models folder, as the Design page shows it. */
export function policySummaries(dir: string): PolicySummary[] {
    return rulePolicyNames(dir).map(name => {
        const file = policyFileOf(dir, name);
        const text = FS.readFileSync(file, 'utf8');
        const set = policySet(dir, name)!;
        const featureFile = file.replace(/\.rules$/, '.rules.feature');
        const feature = FS.existsSync(featureFile) ? FS.readFileSync(featureFile, 'utf8') : '';
        return {
            name, rules: set.rules.length, definitions: [...set.definitions.values()].length, decides: decidesOf(set),
            errors: set.problems.filter(p => p.severity === 'error').length, warnings: set.problems.filter(p => p.severity === 'warning').length,
            problems: set.problems.map(p => ({ line: p.line, severity: p.severity, message: p.message })),
            tests: scenarioCount(feature), models: attachingModels(dir, name), lines: policyLines(text),
        };
    });
}

/** A policy's tests run (its .rules.feature): as the Design page's runs keep them, a result for each scenario. */
export async function runPolicyTests(dir: string, name: string): Promise<{ name: string; ok: boolean; error?: string }[]> {
    const file = policyFileOf(dir, name);
    const featureFile = file.replace(/\.rules$/, '.rules.feature');
    if (!FS.existsSync(file) || !FS.existsSync(featureFile)) return [];
    const commonFile = path.join(dir, 'common.rules');
    const result = await testRules({
        rules: FS.readFileSync(file, 'utf8'), feature: FS.readFileSync(featureFile, 'utf8'), file: name, decisionsFolder: dir,
        common: FS.existsSync(commonFile) ? FS.readFileSync(commonFile, 'utf8') : null,
    });
    return result.scenarios.map(s => ({ name: s.name, ok: s.passed, error: s.failures.join('; ') || (s.passed ? undefined : 'the policy has errors') }));
}
