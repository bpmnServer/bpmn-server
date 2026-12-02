/**
 * A policy compiled, as JSON others read (docs/design/policy-json.md): what runs, without the language. Versioned by
 * `schema`: a field added keeps the version; a field changed or removed is a new one. The text (policies/<Name>.rules)
 * stays the only thing stored and edited; this is its output.
 */
import type { RuleSet, RuleDefinition, WorkRule, Problem } from './language.js';

export const POLICY_SCHEMA = 'owf.policy/1';

/** What a definition is, as its lead word says (policy-language.md §2). */
export type DefinitionForm = 'condition' | 'resource' | 'qualifier' | 'value' | 'table';

export interface CompiledDefinition extends Omit<RuleDefinition, 'kind'> { form: DefinitionForm }

/** A rule as it runs: a branch (if / else if / else) is a rule of its own, named `<rule>: <branch>`. */
export interface CompiledRule {
    name: string;
    /** the rule of the text it comes from, and its line */
    rule: string;
    line: number;
    /** a rule of common.rules */
    common: boolean;
    /** work (an event or a time) or access (a request) */
    kind: 'work' | 'access';
    on: WorkRule['when'];
    conditions: WorkRule['conditions'];
    /** the conditions as written, for a reader */
    conditionTexts: string[];
    actions: WorkRule['actions'];
}

export interface CompiledPolicy {
    schema: typeof POLICY_SCHEMA;
    name: string;
    file: string;
    /** no errors: what runs is all of it */
    ok: boolean;
    definitions: CompiledDefinition[];
    rules: CompiledRule[];
    problems: Problem[];
}

const formOf = (d: RuleDefinition): DefinitionForm => d.kind === 'people' ? (d.criteria ? 'qualifier' : 'resource') : d.kind;

/** Plain data: no Maps, no undefined, no properties of arrays. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** A compiled policy (compileRules) as its versioned JSON. */
export function compiledPolicy(set: RuleSet): CompiledPolicy {
    const own = set.rules.filter(r => !r.common);
    return plain({
        schema: POLICY_SCHEMA,
        name: set.name,
        file: set.file,
        ok: !set.problems.some(p => p.severity === 'error'),
        definitions: [...set.definitions.values()].map(d => { const { kind, ...rest } = d; return { ...rest, form: formOf(d) }; }),
        rules: own.map(r => ({
            name: r.name,
            rule: r.name.replace(/: (if|else if|else)\b.*$/, '').replace(/ \(on .*\)$/, ''),
            line: r.line,
            common: r.common,
            kind: r.when.on === 'request' ? 'access' as const : 'work' as const,
            on: r.when,
            conditions: r.conditions,
            conditionTexts: r.conditionTexts,
            actions: r.actions,
        })),
        problems: set.problems,
    });
}
