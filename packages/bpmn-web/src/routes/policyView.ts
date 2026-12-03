/**
 * The policies (policies/<Name>.rules, owf:policy) as the Design page shows them (docs/docs/add-ons/policies.md): what
 * each decides, its rules, its problems, its tests, the models that attach it, and its text laid out to read (the
 * viewer); its tests run as a model's and a decision's are.
 */
import FS from 'node:fs';
import path from 'node:path';
import { rulePolicyNames, policySet, policyFileOf, testRules, tokenize, termName, isLookup, isNotation, KEYWORD, vocabularyOf, type RuleSet, type Vocabulary } from '../index.js';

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

/**
 * A piece of a policy's line, marked by what it is: the DSL's own words (`dsl`, a keyword `kw`), the model's terms
 * (`term`: a case field, `"days"` where a field goes or `${days}`, and the policy's defined terms), a value (`value`:
 * `"HR"`, a message, a number, a table cell), a rule's or policy's name (`name`), a comment.
 */
export interface PolicyPiece { cls: 'kw' | 'dsl' | 'term' | 'value' | 'name' | 'comment' | 'construct' | 'var' | 'prop' | 'concept' | 'error'; text: string; title?: string }
/** A line of a policy, to read: its indent and its pieces. */
export interface PolicyLine { kind: 'header' | 'section' | 'rule' | 'step' | 'definition' | 'table' | 'comment' | 'blank'; indent: string; pieces: PolicyPiece[] }

const KEYWORDS = /^(Policy:|Rules:|Definitions:|Rule:|When|And|If|Then|But)(?=\s|$)/;
const ACTION_COLUMNS = ['assign to', 'offer to', 'give to', 'escalate to', 'assignee', 'candidategroups', 'candidateusers', 'due in', 'due by', 'priority', 'follow up in', 'tell', 'message', 'channel', 'set'];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A quoted text is a field where a field goes: `"days" is ...`, `set "x" to`, `the date in "x"`, `with "x" =`. */
function quotedIsField(before: string, after: string): boolean {
    // a condition's field: at the start of a sentence, or after when, and, if, or
    if (/^\s*(is|contains|changes)\b/i.test(after) && /(^|\bwhen|\band|\bif|\bor|,)\s*$/i.test(before)) return true;
    if (/\bset\s*$/i.test(before) && /^\s*to\b/i.test(after)) return true;
    if (/\bthe date in\s*$/i.test(before)) return true;
    if (/\bwith\s*$/i.test(before) && /^\s*=/.test(after)) return true;
    return false;
}

/** A sentence's pieces: fields and quoted values, defined terms, numbers; the rest the DSL's words. */
function piecesOf(text: string, terms: string[]): PolicyPiece[] {
    const spans: { start: number; end: number; cls: PolicyPiece['cls'] }[] = [];
    const add = (re: RegExp, cls: (m: RegExpExecArray) => PolicyPiece['cls']) => {
        for (const m of text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')))
            spans.push({ start: m.index!, end: m.index! + m[0].length, cls: cls(m as RegExpExecArray) });
    };
    add(/"[^"]*"/, m => /^"\$\{[^}]+\}"$/.test(m[0]) || quotedIsField(text.slice(0, m.index), text.slice(m.index! + m[0].length)) ? 'term' : 'value');
    add(/\$\{[^}]+\}/, () => 'term');
    for (const term of terms) add(new RegExp(`\\b${escape(term)}\\b`, 'i'), () => 'term');
    add(/\b\d+(?:[.:]\d+)?\b/, () => 'value');
    // the earliest first, the longest of those; what overlaps one taken is left
    spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const pieces: PolicyPiece[] = [];
    let at = 0;
    for (const s of spans) {
        if (s.start < at) continue;
        if (s.start > at) pieces.push({ cls: 'dsl', text: text.slice(at, s.start) });
        pieces.push({ cls: s.cls, text: text.slice(s.start, s.end) });
        at = s.end;
    }
    if (at < text.length) pieces.push({ cls: 'dsl', text: text.slice(at) });
    return pieces;
}

/** A table row's pieces: a header's field columns are terms, its action columns the DSL's; a cell a value (`-`, a test, people the DSL's). */
function rowPieces(line: string, header: string[] | null, terms: string[]): PolicyPiece[] {
    const cells = line.split('|');
    const pieces: PolicyPiece[] = [];
    cells.forEach((cell, i) => {
        if (i > 0) pieces.push({ cls: 'dsl', text: '|' });
        if (!cell.trim()) { if (cell) pieces.push({ cls: 'dsl', text: cell }); return; }
        const name = cell.trim().toLowerCase();
        if (!header) pieces.push({ cls: ACTION_COLUMNS.includes(name) ? 'dsl' : 'term', text: cell });
        else if (/^-$/.test(cell.trim())) pieces.push({ cls: 'dsl', text: cell });
        else if (/^\s*(the |someone |an? |whoever |user )/i.test(cell) && !/^\s*"/.test(cell)) pieces.push(...piecesOf(cell, terms));
        else pieces.push(...piecesOf(cell, terms).map(p => p.cls === 'dsl' && /[\w]/.test(p.text) && !/^(\s*(>=|<=|>|<|=|!=|between|and|not)\s*)+$/i.test(p.text) ? { ...p, cls: 'value' as const } : p));
    });
    return pieces;
}

/** A policy's text, line by line, each piece marked: the DSL's words, the model's terms, values. `terms`: its defined terms. */
export function policyLines(text: string, terms: string[] = []): PolicyLine[] {
    const sorted = [...terms].sort((a, b) => b.length - a.length);
    let header: string[] | null = null;
    return String(text ?? '').replace(/\r\n/g, '\n').split('\n').map(raw => {
        const indent = /^\s*/.exec(raw)![0];
        const line = raw.slice(indent.length);
        if (!line.startsWith('|')) header = null;
        if (!line) return { kind: 'blank', indent, pieces: [] };
        if (line.startsWith('#')) return { kind: 'comment', indent, pieces: [{ cls: 'comment', text: line }] };
        if (line.startsWith('|')) {
            const pieces = rowPieces(line, header, sorted);
            header ??= line.split('|').map(c => c.trim());
            return { kind: 'table', indent, pieces };
        }
        const m = KEYWORDS.exec(line);
        if (!m) return { kind: 'definition', indent, pieces: piecesOf(line, sorted) };
        const keyword = m[1], rest = line.slice(keyword.length);
        if (keyword === 'Policy:' || keyword === 'Rules:') return { kind: 'header', indent, pieces: [{ cls: 'kw', text: keyword }, { cls: 'name', text: rest }] };
        if (keyword === 'Rule:') return { kind: 'rule', indent, pieces: [{ cls: 'kw', text: keyword }, { cls: 'name', text: rest }] };
        if (keyword === 'Definitions:') return { kind: 'section', indent, pieces: [{ cls: 'kw', text: keyword }] };
        return { kind: 'step', indent, pieces: [{ cls: 'kw', text: keyword }, ...piecesOf(rest, sorted)] };
    }) as PolicyLine[];
}

const NOTATION_KEYWORD = KEYWORD;

/**
 * A policy in the notation (docs/design/policy-language.md), line by line, as a reader sees it: each element without its
 * mark (`<assign>` reads assign, `'approver'` approver, `"HR"` HR), styled by its category; its hover the stored form, its
 * kind and owner. The pieces come from the parser's own tokenizer, so what is shown is what runs.
 */
export function notationLines(text: string, vocabulary: Vocabulary): PolicyLine[] {
    const piece = (t: { t: string; v: string }): PolicyPiece => {
        switch (t.t) {
            case 'construct': {
                const c = vocabulary.constructs.get(t.v.slice(1, -1));
                return c ? { cls: 'construct', text: c.name, title: `${t.v}: ${c.kind}, ${c.owner}. ${c.help}` } : { cls: 'error', text: t.v, title: `${t.v} is not in the vocabulary` };
            }
            case 'var': return { cls: 'var', text: t.v.slice(2, -1), title: `${t.v}: a context variable` };
            case 'expr': return { cls: 'var', text: t.v.slice(2, -1), title: `${t.v}: an expression, run in the sandbox` };
            case 'prop': {
                const name = termName(t), lookup = isLookup(t);
                const prop = vocabulary.properties.get(name);
                return prop ? { cls: 'prop', text: lookup ? `${name} of` : name, title: `${t.v}: ${prop.help} (${prop.owner})` } : { cls: 'error', text: t.v, title: `${t.v} is not a resource term of the vocabulary` };
            }
            case 'concept': return { cls: 'concept', text: t.v.slice(1, -1), title: `${t.v}: a concept the policy defines` };
            case 'lit': return { cls: 'value', text: t.v.slice(1, -1), title: `${t.v}: a value` };
            case 'num': case 'dur': case 'time': return { cls: 'value', text: t.v, title: `${t.v}: a value` };
            case 'bad': return { cls: 'error', text: t.v, title: `"${t.v}" is not understood` };
            default: return { cls: 'dsl', text: t.v };
        }
    };
    const piecesOf = (rest: string): PolicyPiece[] => {
        const out: PolicyPiece[] = [];
        let at = 0;
        for (const t of tokenize(rest)) {
            if (t.col > at) out.push({ cls: 'dsl', text: rest.slice(at, t.col) });
            out.push(piece(t));
            at = t.col + t.v.length;
        }
        if (at < rest.length) out.push({ cls: 'dsl', text: rest.slice(at) });
        // the connectives and the spaces between them, one piece
        return out.reduce<PolicyPiece[]>((merged, x) => {
            const last = merged[merged.length - 1];
            if (last && last.cls === 'dsl' && x.cls === 'dsl' && !last.title && !x.title) last.text += x.text;
            else merged.push({ ...x });
            return merged;
        }, []);
    };
    return String(text ?? '').replace(/\r\n/g, '\n').split('\n').map(raw => {
        const indent = /^\s*/.exec(raw)![0];
        const line = raw.slice(indent.length);
        if (!line) return { kind: 'blank', indent, pieces: [] };
        if (line.startsWith('#')) return { kind: 'comment', indent, pieces: [{ cls: 'comment', text: line }] };
        if (line.startsWith('|')) return { kind: 'table', indent, pieces: piecesOf(line) };
        const k = NOTATION_KEYWORD.exec(line);
        if (!k) return { kind: 'definition', indent, pieces: piecesOf(line) };
        const rest = line.slice(k[1].length);
        const named = /^(Policy:|Rule:|Scope:)$/.test(k[1]);
        return { kind: named ? 'rule' : 'step', indent, pieces: [{ cls: 'kw', text: k[1] }, ...(named ? [{ cls: 'name' as const, text: rest }] : piecesOf(rest))] };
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

/**
 * The models of a folder that attach a policy, and where (the process, or a task's id): by `owf:policy` (a .rules
 * policy), or the attribute given (`assignmentPolicy`, `securityPolicy`, `notificationPolicy`: a decision table's).
 */
export function attachingModels(dir: string, name: string, attribute = 'policy'): { model: string; where: string[] }[] {
    const named = new RegExp(`\\sowf:${attribute}\\s*=\\s*"([^"]*)"`);
    let files: string[] = [];
    try { files = FS.readdirSync(dir).filter(f => f.endsWith('.bpmn')); } catch { return []; }
    const out: { model: string; where: string[] }[] = [];
    for (const file of files) {
        let xml = '';
        try { xml = FS.readFileSync(path.join(dir, file), 'utf8'); } catch { continue; }
        const where: string[] = [];
        for (const m of xml.matchAll(/<(?:[\w-]+:)?(\w+)\b([^>]*?)\/?>/g)) {
            const attr = named.exec(m[2])?.[1];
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
            tests: scenarioCount(feature), models: attachingModels(dir, name), lines: isNotation(text) ? notationLines(text, vocabularyOf(dir)) : policyLines(text, [...set.definitions.keys()]),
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
