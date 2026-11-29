/**
 * A form field's condition (docs/docs/form-fields.md): `owf:showIf` on a camunda:formField says when the field is
 * there at all. When it is not, the field is left out, with its label, and its rules (`required`) are not asked of
 * the person. It is read from the case's data, the values the person may read.
 *
 *     <camunda:formField id="reason" label="Reason" type="string" owf:showIf="data.reason">
 *
 * - A path alone (`data.reason`) is there when it has a value: not missing, null, empty text or an empty list.
 *   `0` and `false` are values.
 * - A comparison (`data.days > 5`, `data.kind == 'sick'`), joined with `&&`, `||`, `!` and parentheses.
 *   Text is in single or double quotes; `true`, `false`, `null` and numbers are as they are written.
 * - Paths start with `data` or `assignee` (the same safe paths a label reads: own fields only).
 *
 * It is parsed here and nothing is run: no script, no `eval`. A condition that does not parse is a model's mistake
 * (verifyModel: `field-showif`); at run time it leaves the field shown, as no condition would.
 */
import { pathProblem, pathValue } from './DataPaths.js';

export const SHOWIF_ROOTS = ['data', 'assignee'] as const;

type Node =
    | { op: 'path'; path: string }
    | { op: 'lit'; value: string | number | boolean | null }
    | { op: 'not'; arg: Node }
    | { op: 'and' | 'or'; left: Node; right: Node }
    | { op: '==' | '!=' | '<' | '<=' | '>' | '>='; left: Node; right: Node };

class ShowIfSyntaxError extends Error { }

type Token = { t: 'path' | 'str' | 'num' | 'op' | 'word'; v: string };

function tokenize(text: string): Token[] {
    const tokens: Token[] = [];
    const s = text;
    let i = 0;
    while (i < s.length) {
        const c = s[i];
        if (/\s/.test(c)) { i++; continue; }
        const two = s.slice(i, i + 2);
        if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) { tokens.push({ t: 'op', v: two }); i += 2; continue; }
        if ('<>!()'.includes(c)) { tokens.push({ t: 'op', v: c }); i++; continue; }
        if (c === '"' || c === "'") {
            const end = s.indexOf(c, i + 1);
            if (end < 0) throw new ShowIfSyntaxError('a text is not closed');
            tokens.push({ t: 'str', v: s.slice(i + 1, end) });
            i = end + 1;
            continue;
        }
        const number = /^-?\d+(\.\d+)?/.exec(s.slice(i));
        if (number) { tokens.push({ t: 'num', v: number[0] }); i += number[0].length; continue; }
        const word = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*/.exec(s.slice(i));
        if (word) { tokens.push({ t: /^(true|false|null)$/.test(word[0]) ? 'word' : 'path', v: word[0] }); i += word[0].length; continue; }
        throw new ShowIfSyntaxError(`'${c}' is not understood`);
    }
    return tokens;
}

function parse(text: string): Node {
    const tokens = tokenize(text);
    let at = 0;
    const peek = () => tokens[at];
    const take = () => tokens[at++];
    const isOp = (v: string) => peek()?.t === 'op' && peek().v === v;

    const primary = (): Node => {
        const token = take();
        if (!token) throw new ShowIfSyntaxError('the condition ends too soon');
        if (token.t === 'op' && token.v === '(') {
            const inner = or();
            if (!isOp(')')) throw new ShowIfSyntaxError("a '(' is not closed");
            take();
            return inner;
        }
        if (token.t === 'op' && token.v === '!') return { op: 'not', arg: primary() };
        if (token.t === 'str') return { op: 'lit', value: token.v };
        if (token.t === 'num') return { op: 'lit', value: Number(token.v) };
        if (token.t === 'word') return { op: 'lit', value: token.v === 'null' ? null : token.v === 'true' };
        if (token.t === 'path') {
            const problem = pathProblem(token.v);
            if (problem) throw new ShowIfSyntaxError(problem);
            if (!(SHOWIF_ROOTS as readonly string[]).includes(token.v.split('.')[0]))
                throw new ShowIfSyntaxError(`'${token.v}' does not start with ${SHOWIF_ROOTS.join(' or ')}`);
            return { op: 'path', path: token.v };
        }
        throw new ShowIfSyntaxError(`'${token.v}' is not expected`);
    };
    const comparison = (): Node => {
        const left = primary();
        const next = peek();
        if (next?.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(next.v)) {
            take();
            return { op: next.v as any, left, right: primary() };
        }
        return left;
    };
    const and = (): Node => { let n = comparison(); while (isOp('&&')) { take(); n = { op: 'and', left: n, right: comparison() }; } return n; };
    const or = (): Node => { let n = and(); while (isOp('||')) { take(); n = { op: 'or', left: n, right: and() }; } return n; };

    const root = or();
    if (at < tokens.length) throw new ShowIfSyntaxError(`'${tokens[at].v}' is not expected`);
    return root;
}

/** Why a condition can't be used, or null. */
export function showIfProblem(text: string | undefined): string | null {
    if (text === undefined || String(text).trim() === '') return null;
    try { parse(String(text)); return null; }
    catch (e) { return e instanceof ShowIfSyntaxError ? e.message : String(e); }
}

const hasValue = (v: unknown) => !(v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0));
const numeric = (v: unknown) => typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : NaN);

function compare(op: string, a: any, b: any): boolean {
    const na = numeric(a), nb = numeric(b);
    const bothNumbers = !isNaN(na) && !isNaN(nb);
    const x = bothNumbers ? na : (a == null ? a : String(a));
    const y = bothNumbers ? nb : (b == null ? b : String(b));
    switch (op) {
        case '==': return x === y || (x == null && y == null);
        case '!=': return !(x === y || (x == null && y == null));
        case '<': return x != null && y != null && x < y;
        case '<=': return x != null && y != null && x <= y;
        case '>': return x != null && y != null && x > y;
        default: return x != null && y != null && x >= y;
    }
}

function run(node: Node, scope: Record<string, any>): any {
    switch (node.op) {
        case 'path': return pathValue(scope, node.path);
        case 'lit': return node.value;
        case 'not': return !truthy(node.arg, scope);
        case 'and': return truthy(node.left, scope) && truthy(node.right, scope);
        case 'or': return truthy(node.left, scope) || truthy(node.right, scope);
        default: return compare(node.op, run(node.left, scope), run(node.right, scope));
    }
}
/** A path alone is true when it has a value; anything else by what it came to. */
function truthy(node: Node, scope: Record<string, any>): boolean {
    const value = run(node, scope);
    return node.op === 'path' ? hasValue(value) : (typeof value === 'boolean' ? value : hasValue(value));
}

/** What a condition's field is told: the case's data, who the task is given to. */
export interface ShowIfScope { data?: Record<string, any>; assignee?: string | null }

/** Whether the field is there: its condition's answer; no condition, or one that doesn't parse, is yes. */
export function showIfHolds(text: string | undefined, scope: ShowIfScope): boolean {
    if (text === undefined || String(text).trim() === '') return true;
    let tree: Node;
    try { tree = parse(String(text)); } catch { return true; }
    return truthy(tree, scope as Record<string, any>);
}

/** A form field's `owf:showIf`, as written, or undefined. From the parsed model or the editor's moddle object. */
export function showIfOf(field): string | undefined {
    const value = field?.$attrs?.['owf:showIf'] ?? field?.['owf:showIf'] ?? field?.get?.('owf:showIf');
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** The fields that are there, by their conditions and the data. */
export function visibleFields(fields: any[] | undefined, scope: ShowIfScope): any[] {
    return (fields ?? []).filter(field => showIfHolds(showIfOf(field), scope));
}
