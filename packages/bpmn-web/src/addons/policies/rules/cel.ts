/**
 * A policy's `${…}` expressions are CEL (docs/design/policy-language.md §4), the language MDEX's business rules use: the
 * same library (@marcbachmann/cel-js) on Node, the cel crate on Rust. An expression always finishes and changes nothing;
 * it is checked when the policy is read, and its result is the value. What it sees: data, actors, task, user, caseId.
 * Model scripts and conditions stay JavaScript (or FEEL): only policies' expressions are CEL.
 */
import { Environment } from '@marcbachmann/cel-js';

/** The names an expression may read: the case's values, as plain copies. */
export const EXPRESSION_NAMES = ['data', 'actors', 'task', 'user', 'caseId'] as const;

const environment = new Environment({ homogeneousAggregateLiterals: false, limits: { maxAstNodes: 2000, maxDepth: 64 } });
for (const name of EXPRESSION_NAMES) environment.registerVariable(name, 'dyn');

const parsed = new Map<string, ReturnType<typeof environment.parse>>();
function compiled(code: string) {
    let run = parsed.get(code);
    if (!run) {
        run = environment.parse(code);
        if (parsed.size > 1000) parsed.clear();
        parsed.set(code, run);
    }
    return run;
}

/** What JavaScript written where CEL is wanted usually means, to say so. */
const JS_HINTS: [RegExp, string][] = [
    [/===|!==/, 'write == and !=, not === and !=='],
    [/\.length\b/, 'write size(x), not x.length'],
    [/\.includes\(/, 'write v in list, or text.contains(v), not includes'],
    [/=>|\bfunction\b|\bnew\s|\btypeof\b|\bundefined\b|\bvar\b|\blet\b|\bconst\b/, 'that is JavaScript'],
    [/hasOwnProperty/, 'write has(data.x), not hasOwnProperty'],
];

const summary = (error: any) => String(error?.message ?? error).split('\n')[0];

/** An expression's problem, as the policy is read (its syntax, the functions it calls); null when it is good CEL. */
export function expressionProblem(code: string): string | null {
    let problem: string | null = null;
    try {
        const checked: any = compiled(code).check();
        if (!checked.valid) problem = summary(checked.error);
    }
    catch (error) { problem = summary(error); }
    if (!problem) return null;
    const hint = JS_HINTS.find(([pattern]) => pattern.test(code))?.[1];
    return `\${${code}}: not a CEL expression (a policy's expressions are CEL since 3.9${hint ? `; ${hint}` : ''}): ${problem}`;
}

/** A value as CEL takes it: a whole number an int, a date a timestamp, lists and records copied. */
export function toCel(value: any, depth = 0): any {
    if (value == null || depth > 20) return null;
    if (typeof value === 'number') return Number.isInteger(value) ? BigInt(value) : value;
    if (typeof value === 'bigint' || typeof value === 'string' || typeof value === 'boolean' || value instanceof Date) return value;
    if (Array.isArray(value)) return value.map(v => toCel(v, depth + 1));
    if (typeof value === 'object') {
        // an ObjectId, a Decimal: as text
        if (value.constructor && value.constructor !== Object && typeof value.toString === 'function' && !(value instanceof Map)) return String(value);
        const out: Record<string, any> = {};
        for (const [k, v] of value instanceof Map ? value.entries() : Object.entries(value)) if (v !== undefined && typeof v !== 'function') out[k] = toCel(v, depth + 1);
        return out;
    }
    return null;
}

/** A CEL result as the policies use it: an int a number, lists and maps plain. */
export function fromCel(value: any): any {
    if (typeof value === 'bigint') return Number(value);
    if (Array.isArray(value)) return value.map(fromCel);
    if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [String(k), fromCel(v)]));
    if (value && typeof value === 'object' && !(value instanceof Date) && Object.getPrototypeOf(value) === Object.prototype)
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromCel(v)]));
    return value;
}

/** An expression's value for the given names (plain values: toCel makes them CEL's). Throws when it fails. */
export function evaluateCel(code: string, values: Record<string, any>): any {
    const context: Record<string, any> = {};
    for (const name of EXPRESSION_NAMES) context[name] = toCel(values[name]);
    return fromCel(compiled(code)(context));
}
