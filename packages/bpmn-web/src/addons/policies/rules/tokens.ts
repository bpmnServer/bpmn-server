/**
 * The policy language's tokens (docs/design/policy-language.md §1): what each word of a policy is, by its mark. Pure: the
 * parser (notation.ts) reads policies with it on the server, the policy editor shows and edits them with it in the page.
 */

export type PolicyTokenType = 'kw' | 'construct' | 'var' | 'expr' | 'prop' | 'concept' | 'lit' | 'dur' | 'time' | 'num' | 'op' | 'punct' | 'word' | 'pipe' | 'bad';
export interface PolicyToken { t: PolicyTokenType; v: string; col: number }

/** The words a policy may use unmarked, besides its keywords (§6). */
export const CONNECTIVES = new Set(['to', 'a', 'an', 'the', 'is', 'not', 'and', 'or', 'if', 'else', 'with', 'of', 'until', 'at', 'after', 'before',
    'by', 'exists', 'no', 'provided', 'includes', 'does', 'include', 'there', 'none', 'first', 'every', 'row', 'that', 'matches', 'for', 'user', 'role',
    'group', 'one', 'when', 'resource', 'whose', 'in']);

const TOKEN = /(\$\{[^}]*\}?)|(<[a-z][^<>]*>)|(@[A-Za-z]\w*(?:-of\b)?)|("[^"]*"?)|('[^']*'?)|(\d+(?:\.\d+)?\s+(?:working\s+)?(?:minute|hour|day|week)s?\b)|(\d{1,2}:\d{2})|(-?\d+(?:\.\d+)?)|(>=|<=|!=|>|<|=|×|\*|\+|\/)|([,:()\-\[\]])|(\|)|([A-Za-z][A-Za-z]*)|(\S)/g;

/** A line's tokens (its keyword first when it starts with one). */
export function tokenize(text: string): PolicyToken[] {
    const out: PolicyToken[] = [];
    let m: RegExpExecArray | null;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
        const [all, v, c, p, l, q, d, ti, n, op, pu, pipe, w] = m;
        const col = m.index;
        // ${data.x}, ${actors.x}, ${task.x}, ${case.id}, ${user}: a variable; anything else a JavaScript expression (the sandbox's)
        if (v) out.push({ t: !all.endsWith('}') ? 'bad' : SIMPLE.test(all.slice(2, -1).trim()) ? 'var' : 'expr', v: all, col });
        else if (c) out.push({ t: 'construct', v: all, col });
        else if (p) out.push({ t: 'prop', v: all, col });
        else if (l) out.push({ t: all.length > 1 && all.endsWith('"') ? 'lit' : 'bad', v: all, col });
        else if (q) out.push({ t: all.length > 1 && all.endsWith("'") ? 'concept' : 'bad', v: all, col });
        else if (d) out.push({ t: 'dur', v: all, col });
        else if (ti) out.push({ t: 'time', v: all, col });
        else if (n) out.push({ t: 'num', v: all, col });
        else if (op) out.push({ t: 'op', v: all, col });
        else if (pu) out.push({ t: 'punct', v: all, col });
        else if (pipe) out.push({ t: 'pipe', v: all, col });
        else if (w) out.push({ t: 'word', v: all, col });
        else out.push({ t: 'bad', v: all, col });
    }
    return out;
}

/** A lookup, `@manager-of`: one token, written with its hyphen, read as the term and `of` (the parser's). */
export const isLookup = (t?: { t: string; v: string }) => !!t && t.t === 'prop' && t.v.endsWith('-of');
/** A term's name, without its @ and a lookup's -of. */
export const termName = (t: { v: string }) => t.v.slice(1).replace(/-of$/, '');
/** The tokens with each lookup split: `@manager-of` as `@manager` and `of`. */
export function splitLookups(toks: PolicyToken[]): PolicyToken[] {
    return toks.flatMap(t => isLookup(t) ? [{ t: 'prop' as const, v: t.v.slice(0, -3), col: t.col }, { t: 'word' as const, v: 'of', col: t.col + t.v.length - 2 }] : [t]);
}

/** A context variable's path: what is read directly, not run. */
export const SIMPLE = /^(?:(?:data|case|actors|task)\.[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*|user)$/;

/** An expression's syntax, checked as the policy is read (not run: it runs in the sandbox, case by case). */
export function expressionProblem(code: string): string | null {
    try { new Function('data', 'actors', 'task', 'user', 'item', `return (${code});`); return null; }
    catch (error) { return `\${${code}}: ${error?.message ?? error}`; }
}

/** A line's keyword: the policy's headings, and a rule's steps, in any case (on, if, else if, else, then, and; When and Scope: of before, to say so). */
export const KEYWORD = /^(Policy:|Scope:|Definitions:|Rule:|[Oo]n|[Ww]hen|[Aa]nd|[Tt]hen|[Bb]ut|[Ii]f|[Ee]lse\s+if|[Ee]lse)(?=\s|$)/;
/** A rule step's keyword, as written lower case: on, if, else if, else, then, and. */
export const stepWord = (keyword: string) => keyword.toLowerCase().replace(/\s+/g, ' ');

/** Whether a policy's text is written in the notation (it says its Scope), or in the first plain sentences. */
export const isNotation = (text: string) => /^\s*(on\s|Scope:|When\s+<)|<[a-z][^<>]*>/m.test(String(text ?? ''));
