/**
 * The policy language's notation (docs/design/policy-language.md): every element marked by what it is: keywords and
 * connectives as they are, `<constructs>` from the vocabulary (vocabulary.ts), `${scope.name}` context variables,
 * `@properties`, `'concepts'` the policy defines, `"literals"`, numbers and durations. Read by a tokenizer first, so the
 * category of each word comes from the text, never from where it stands; then each statement is compiled to the rules
 * the runtime runs (language.ts's types). A word that is not a keyword, a connective or a marked element is an error on
 * its line, with the nearest construct when one is near.
 */
import { parseDuration, type Duration } from './time.js';
import type { ActionSpec, CondSpec, Criterion, EventSpec, PeopleSpec, Problem, RuleDefinition, RuleSet, WorkRule } from './language.js';
import { vocabularyOf, type Construct, type Vocabulary } from './vocabulary.js';

// ---- tokens (tokens.ts: the same in the editor's page)

import { tokenize, splitLookups, stepWord, termName, isLookup, CONNECTIVES, SIMPLE, KEYWORD, isNotation, type PolicyToken, type PolicyTokenType } from './tokens.js';
// a policy's expressions are CEL, checked as it is read (cel.ts: the server's; tokens.ts is the page's too)
import { expressionProblem } from './cel.js';
export { tokenize, splitLookups, stepWord, termName, isLookup, CONNECTIVES, SIMPLE, expressionProblem, KEYWORD, isNotation };
export type { PolicyToken, PolicyTokenType };

// ---- reading the text into statements

interface Statement { keyword: string; tokens: PolicyToken[]; text: string; line: number; table?: string[][]; tableLines?: number[] }

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

function statements(text: string, problems: Problem[], file: string) {
    let name = '', scope = '';
    const definitions: Statement[] = [];
    const rules: { name: string; line: number; steps: Statement[] }[] = [];
    let mode: 'none' | 'definitions' | 'rule' = 'none';
    let current: Statement | null = null;
    String(text ?? '').replace(/\r\n/g, '\n').split('\n').forEach((raw, index) => {
        const line = index + 1;
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        if (trimmed.startsWith('|')) {
            if (!current) { problems.push({ severity: 'error', line, message: 'a table with no sentence above it', file }); return; }
            (current.table ??= []).push(cells(trimmed));
            (current.tableLines ??= []).push(line);
            return;
        }
        const k = KEYWORD.exec(trimmed);
        if (k && k[1] === 'Policy:') { name = trimmed.slice(7).trim(); mode = 'none'; current = null; return; }
        // Scope: of before: where a policy is attached says it now
        if (k && k[1] === 'Scope:') { scope = trimmed.slice(6).trim(); problems.push({ severity: 'error', line, message: 'Scope: is not written: where the policy is attached says it (a task, or a process)', file }); return; }
        if (k && k[1] === 'Definitions:') { mode = 'definitions'; current = null; return; }
        if (k && k[1] === 'Rule:') { mode = 'rule'; current = null; rules.push({ name: trimmed.slice(5).trim(), line, steps: [] }); return; }
        if (mode === 'definitions') {
            if (trimmed.startsWith('-')) {
                current = { keyword: '-', tokens: tokenize(trimmed.slice(1)), text: trimmed.slice(1).trim(), line };
                definitions.push(current);
            }
            else if (current) { current.tokens.push(...tokenize(trimmed)); current.text += ' ' + trimmed; }
            else problems.push({ severity: 'error', line, message: `a definition starts with - 'term' : … ("${trimmed}")`, file });
            return;
        }
        if (mode === 'rule') {
            const rule = rules[rules.length - 1];
            const word = k ? stepWord(k[1]) : '';
            // and: an action after then; before it, the condition above goes on
            const continues = word === 'and' && !!current && ['if', 'else if'].includes(current.keyword);
            if (k && !continues) {
                const rest = trimmed.slice(k[1].length);
                current = { keyword: word === 'but' ? 'and' : word, tokens: tokenize(rest), text: rest.trim(), line };
                rule.steps.push(current);
            }
            else if (current) { current.tokens.push(...tokenize(trimmed)); current.text += ' ' + trimmed; }
            else problems.push({ severity: 'error', line, message: `a rule's line starts with on, if, else, then or and: "${trimmed}"`, file });
            return;
        }
        problems.push({ severity: 'error', line, message: `not part of a rule or a definition: "${trimmed}"`, file });
    });
    return { name, scope, definitions, rules };
}

// ---- the parser of one statement's tokens

/**
 * What a concept is, as its definition says (docs/design/policy-language.md §2): a condition (`when …`, true or false of
 * the case), a resource (`the …`, a lookup giving who), a qualifier (`a resource whose …`, a test each candidate passes),
 * a value; `people` where it is not known which (a table's cell).
 */
type Form = RuleDefinition['kind'] | 'resource' | 'qualifier';
const isResources = (form?: Form) => form === 'resource' || form === 'qualifier' || form === 'people';
const LEADS = "when … (a condition of the case), the … (a resource: who), a resource whose … (a qualifier: who qualifies)";

class Parse {
    i = 0;
    toks: PolicyToken[];
    // a lookup (@manager-of) read as its term and `of`
    constructor(toks: PolicyToken[], public vocabulary: Vocabulary, public terms: Map<string, Form>, public say: (message: string) => void) { this.toks = splitLookups(toks); }
    get done() { return this.i >= this.toks.length; }
    peek(k = 0) { return this.toks[this.i + k]; }
    next() { return this.toks[this.i++]; }
    isWord(v: string, k = 0) { const t = this.peek(k); return !!t && t.t === 'word' && t.v.toLowerCase() === v; }
    eatWord(...vs: string[]) { if (vs.every((v, k) => this.isWord(v, k))) { this.i += vs.length; return true; } return false; }
    expectWord(...vs: string[]) { if (!this.eatWord(...vs)) throw new Error(`"${vs.join(' ')}" expected${this.peek() ? `, not "${this.peek().v}"` : ''}`); }
    isConstruct(kind?: string, k = 0) {
        const t = this.peek(k);
        if (t?.t !== 'construct') return false;
        const c = this.vocabulary.constructs.get(t.v.slice(1, -1));
        return !!c && (!kind || c.kind === kind || (kind === 'event' && c.kind === 'request'));
    }
    construct(): Construct {
        const t = this.next();
        if (t?.t !== 'construct') throw new Error(`a <construct> expected${t ? `, not "${t.v}"` : ''}`);
        const c = this.vocabulary.constructs.get(t.v.slice(1, -1));
        if (!c) throw new Error(`${t.v} is not in the vocabulary${suggest(t.v.slice(1, -1), [...this.vocabulary.constructs.keys()], '<', '>')}`);
        return c;
    }
    end() { if (!this.done) throw new Error(`"${this.toks.slice(this.i).map(t => t.v).join(' ')}" is not understood here`); }
}

/** The nearest name, when one is near: `; did you mean <assign>?` */
function suggest(word: string, names: string[], open = '', close = ''): string {
    const distance = (a: string, b: string) => {
        const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
        for (let j = 1; j <= b.length; j++) d[0][j] = j;
        for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        return d[a.length][b.length];
    };
    const best = names.map(n => ({ n, d: distance(word.toLowerCase(), n.toLowerCase()) })).sort((a, b) => a.d - b.d)[0];
    return best && best.d <= Math.max(3, Math.floor(word.length / 2)) ? `; did you mean ${open}${best.n}${close}?` : '';
}

const varName = (t: PolicyToken) => t.v.slice(2, -1).trim();
/** The case's data: `${data.x}` (as the model's expressions say it), or `${case.x}`. */
const isData = (name: string) => /^(data|case)\./.test(name) && name !== 'case.id';
const stripCase = (name: string) => name.replace(/^(data|case)\./, '');

/** A context variable as the runtime's text: `${data.skill}` is `${skill}`; actors', task's and user's as they are. */
const varText = (t: PolicyToken) => { const n = varName(t); return isData(n) ? '${' + stripCase(n) + '}' : '${' + n + '}'; };
/** A literal as the runtime's text: `"x"` (its `${data.x}` as `${x}`). */
const litText = (t: PolicyToken) => t.v.replace(/\$\{(?:data|case)\.(?!id\})([A-Za-z_$][\w$.]*)\}/g, '${$1}');

function durationOf(t: PolicyToken): Duration {
    const d = parseDuration(t.v);
    if (!d) throw new Error(`"${t.v}" is not a duration`);
    return d;
}

/** Resources: typed (user, role, group), an actor or variable, a property of a resource, a concept. */
function people(p: Parse): PeopleSpec[] {
    const out: PeopleSpec[] = [one(p)];
    while (p.isWord('and') || (p.peek()?.t === 'punct' && p.peek().v === ',')) {
        // `and` is more resources only when resources follow (not a condition, a predicate or a criterion)
        const n = p.peek(1);
        const peopleNext = !!n && (['var', 'prop', 'concept'].includes(n.t) || (n.t === 'word' && ['user', 'role', 'group', 'the', 'a', 'an'].includes(n.v.toLowerCase())));
        if (!peopleNext || (n.t === 'var' && varName(n) === 'user')) break;
        p.next();
        out.push(one(p));
    }
    return out;
}

function one(p: Parse): PeopleSpec {
    const t = p.peek();
    if (!t) throw new Error('a resource expected: user …, role "…", group "…", ${actors.assignee}, @manager-of …, a \'concept\'');
    if (p.eatWord('user')) {
        const v = p.next();
        if (v?.t === 'var') return { kind: 'name', name: varText(v), user: true };
        if (v?.t === 'lit') return { kind: 'name', name: v.v.slice(1, -1), user: true };
        throw new Error('user takes a name: user "ann", user ${case.requester}');
    }
    if (p.eatWord('role') || p.eatWord('group')) {
        const v = p.next();
        if (v?.t !== 'lit') throw new Error('role and group take a name in quotes: role "HR"');
        return { kind: 'group', name: v.v.slice(1, -1) } as any;
    }
    if (t.t === 'expr') {
        p.next();
        const problem = expressionProblem(varName(t));
        if (problem) throw new Error(problem);
        return { kind: 'expr', code: varName(t) } as any;
    }
    if (t.t === 'var') {
        p.next();
        const n = varName(t);
        // the case's resources: its actors (actors.initiator, actors.assignee, actors.candidate, an owf:actor's name)
        if (n === 'task.assignee' || n === 'actors.assignee') return { kind: 'role', role: 'assignee' };
        if (n === 'task.candidates' || n === 'actors.candidate' || n === 'actors.candidates') return { kind: 'role', role: 'candidates' };
        if (/^actors\.\w+$/.test(n)) return { kind: 'actor', name: n.slice(7) } as any;
        if (n === 'user') return { kind: 'role', role: 'asker' };
        if (!isData(n)) throw new Error(`\${${n}} is not a resource: \${actors.<name>}, \${data.<field>}, \${user}`);
        return { kind: 'name', name: varText(t), user: true };
    }
    if (t.t === 'prop') {
        p.next();
        const prop = property(p, t);
        p.expectWord('of');
        const of = one(p);
        return prop.name === 'manager' || prop.name === 'deputy' ? { kind: 'of', rel: prop.name, of } : { kind: 'prop', prop: prop.field ?? prop.name, of } as any;
    }
    const article = p.eatWord('the') ? 'the' : (p.eatWord('a') || p.eatWord('an')) ? 'a' : null;
    const c = p.next();
    if (c?.t === 'concept') {
        const term = c.v.slice(1, -1).toLowerCase();
        const form = p.terms.get(term);
        if (!isResources(form)) throw new Error(`no resource concept ${c.v} in Definitions${form === 'condition' ? `: ${c.v} is a condition (if ${c.v})` : suggest(term, [...p.terms.keys()], "'", "'")}`);
        // the for a resource (who it is), a for a qualifier (one who qualifies)
        if (form === 'resource' && article !== 'the') throw new Error(`${c.v} is a resource: the ${c.v}`);
        if (form === 'qualifier' && article !== 'a') throw new Error(`${c.v} is a qualifier: a ${c.v} (one who qualifies)`);
        return { kind: 'term', term, extra: [] };
    }
    throw new Error(`a resource expected, not "${c?.v ?? 'nothing'}": user …, role "…", group "…", \${actors.assignee}, @manager-of …, a 'concept'`);
}

/** Selection criteria after resources (`<prefer previous handler>`, `<fewest open tasks>`, `<nearest to> X`). */
function selection(p: Parse, who: PeopleSpec[]) {
    while (p.isConstruct('criterion')) {
        const c = p.construct();
        const criterion: Criterion = c.name === 'prefer previous handler' ? { c: 'preferLast' } : c.name === 'fewest open tasks' ? { c: 'fewest' }
            : { c: 'nearest', v: argText(p) };
        const last = who[who.length - 1] as any;
        if (last?.kind === 'term') last.extra.push(criterion);
        else if (last?.kind === 'someone') last.criteria.push(criterion);
        else throw new Error(`<${c.name}> chooses among a concept's resources: a 'concept'`);
    }
}

/** A predicate's argument, as the runtime's value text. */
function argText(p: Parse): string {
    const t = p.next();
    if (t?.t === 'var') return `"${varText(t)}"`;
    if (t?.t === 'expr') { const problem = expressionProblem(varName(t)); if (problem) throw new Error(problem); return t.v; }
    if (t?.t === 'lit') return litText(t);
    if (t?.t === 'num') return t.v;
    throw new Error(`a value expected${t ? `, not "${t.v}"` : ''}`);
}

const ATTRIBUTE_CRITERION: Record<string, Criterion['c']> = { licensedIn: 'licensed', knows: 'knows', speaks: 'speaks', certifiedFor: 'certified', admittedTo: 'admitted', covers: 'covering' };

/** A predicate on a resource, as a criterion: the core's directory attributes, or the application's service. */
function criterionOf(c: Construct, arg: string): Criterion {
    if (c.name === 'member of role') return { c: 'in', v: arg.replace(/^"|"$/g, '') };
    if (c.name === 'available on') return { c: 'available', at: arg };
    if (!c.service && c.attribute && ATTRIBUTE_CRITERION[c.attribute]) return { c: ATTRIBUTE_CRITERION[c.attribute], v: arg } as Criterion;
    return { c: 'predicate', name: c.name, service: c.service, attribute: c.attribute, v: arg } as any;
}

/** A comparison's operator, read: is, is not, >, <, >=, <=, includes, does not include, is provided. */
function operator(p: Parse): string {
    if (p.peek()?.t === 'op') { const v = p.next().v; const op = OPS[v]; if (!op) throw new Error(`"${v}" is not a comparison`); return op; }
    if (p.eatWord('is', 'not', 'provided')) return 'notGiven';
    if (p.eatWord('is', 'provided')) return 'given';
    if (p.eatWord('is', 'not')) return 'is not';
    if (p.eatWord('is')) return 'is';
    if (p.eatWord('includes')) return 'contains';
    if (p.eatWord('does', 'not', 'include')) return 'notContains';
    throw new Error(`a comparison expected (is, is not, >, <, >=, <=, includes, does not include, is provided)${p.peek() ? `, not "${p.peek().v}"` : ''}`);
}

/** A resource term of the vocabulary, or its error with the nearest. */
function property(p: Parse, t: PolicyToken) {
    const prop = p.vocabulary.properties.get(t.v.slice(1));
    if (!prop) throw new Error(`${t.v} is not a resource term of the vocabulary${suggest(t.v.slice(1), [...p.vocabulary.properties.keys()], '@')}`);
    return prop;
}

/**
 * A resource term compared, for a candidate (a concept's criteria): `@licensedStates includes ${data.state}`, answered by
 * the directory's field or the application's service; `@groups includes "X"` as the role it is.
 */
function propertyCriterion(p: Parse): Criterion {
    const t = p.next();
    const prop = property(p, t);
    const op = operator(p);
    const v = op === 'given' || op === 'notGiven' ? '' : argText(p);
    if (prop.name === 'groups' && op === 'contains' && !prop.service) return { c: 'in', v: v.replace(/^"|"$/g, '') };
    return { c: 'prop', prop: prop.name, field: prop.field ?? prop.name, service: prop.source === 'directory' ? undefined : prop.service ?? prop.name, op, v } as any;
}

/** Criteria: `@term <comparison> value (and|with|,) …` (or an application's `<predicate> value`), an `if <condition>` applying to the one before. */
function criteria(p: Parse): Criterion[] {
    const out: Criterion[] = [];
    while (!p.done) {
        if (p.eatWord('and') || p.eatWord('with') || (p.peek()?.t === 'punct' && p.peek().v === ',' && p.next())) continue;
        if (p.isWord('if')) {
            p.next();
            if (!out.length) throw new Error('if applies to the predicate before it');
            out[out.length - 1].if = condition(p);
            continue;
        }
        if (p.peek()?.t === 'prop' && !p.isWord('of', 1)) { out.push(propertyCriterion(p)); continue; }
        if (p.isConstruct('predicate')) { const c = p.construct(); out.push(criterionOf(c, argText(p))); continue; }
        if (p.isConstruct('criterion')) { const c = p.construct(); out.push(c.name === 'prefer previous handler' ? { c: 'preferLast' } : c.name === 'fewest open tasks' ? { c: 'fewest' } : { c: 'nearest', v: argText(p) }); continue; }
        throw new Error(`a resource term expected (@groups includes "…", @skills includes \${data.skill}), not "${p.peek().v}"`);
    }
    return out;
}

// ---- conditions: or of ands of (not) atoms, parentheses

function condition(p: Parse): CondSpec {
    const parts = [conjunction(p)];
    while (p.isWord('or')) { p.next(); parts.push(conjunction(p)); }
    return parts.length === 1 ? parts[0] : { is: 'any', parts };
}

function conjunction(p: Parse): CondSpec {
    const parts = [unary(p)];
    while (p.isWord('and') && !p.isWord('if', 1)) { p.next(); parts.push(unary(p)); }
    return parts.length === 1 ? parts[0] : { is: 'all', parts };
}

function unary(p: Parse): CondSpec {
    if (p.isWord('not')) { p.next(); return { is: 'not', part: unary(p) } as any; }
    if (p.peek()?.t === 'punct' && p.peek().v === '(') {
        p.next();
        const inner = condition(p);
        if (!(p.peek()?.t === 'punct' && p.peek().v === ')')) throw new Error('")" expected');
        p.next();
        return inner;
    }
    return atom(p);
}

/** A list in brackets, `[a, b, c]`: each by `item`. */
function bracketList<T>(p: Parse, item: (p: Parse) => T): T[] {
    const open = p.next();
    if (!(open?.t === 'punct' && open.v === '[')) throw new Error(`in takes a list in brackets: in [${'$'}{actors.assignee}, ${'$'}{actors.candidate}], in ["Sales", "HR"]`);
    const out: T[] = [];
    for (;;) {
        out.push(item(p));
        const t = p.next();
        if (t?.t === 'punct' && t.v === ']') return out;
        if (!(t?.t === 'punct' && t.v === ',')) throw new Error(`"," or "]" expected${t ? `, not "${t.v}"` : ''}`);
    }
}
const inList = (p: Parse) => p.isWord('in') || (p.isWord('not') && p.isWord('in', 1));

type Ref = { var: string } | { expr: string } | { lit: string } | { num: number } | { prop: string; of: PeopleSpec };

function ref(p: Parse): Ref {
    const t = p.next();
    if (!t) throw new Error('a value expected');
    if (t.t === 'var') return { var: varName(t) };
    if (t.t === 'expr') { const problem = expressionProblem(varName(t)); if (problem) throw new Error(problem); return { expr: varName(t) } as any; }
    if (t.t === 'lit') return { lit: litText(t) };
    if (t.t === 'num') return { num: Number(t.v) };
    if (t.t === 'dur') return { num: durationOf(t).amount };
    if (t.t === 'prop') {
        p.i--;
        const prop = property(p, t);
        const spec = one(p) as any;
        return { prop: spec.prop ?? spec.rel, of: spec.of, term: prop.name, ...(prop.source !== 'directory' ? { service: prop.service ?? prop.name } : {}) } as any;
    }
    throw new Error(`a value expected, not "${t.v}"`);
}

const OPS: Record<string, string> = { '>': 'more', '<': 'less', '>=': 'atLeast', '<=': 'atMost', '=': 'is', '!=': 'is not' };

function atom(p: Parse): CondSpec {
    // a concept: a defined condition, or resources that exist
    const t = p.peek();
    const existing = (c: PolicyToken, article: string) => {
        const term = c.v.slice(1, -1).toLowerCase();
        const form = p.terms.get(term);
        if (!isResources(form)) throw new Error(`no resource concept ${c.v} in Definitions${suggest(term, [...p.terms.keys()], "'", "'")}`);
        if (form === 'resource' && article === 'a') throw new Error(`${c.v} is a resource: the ${c.v} exists`);
        if (form === 'qualifier' && article === 'the') throw new Error(`${c.v} is a qualifier: a ${c.v} exists`);
        return term;
    };
    if (p.isWord('no') && p.peek(1)?.t === 'concept') {
        p.next();
        const c = p.next(); p.expectWord('exists');
        return { is: 'noOne', people: { kind: 'term', term: existing(c, 'no'), extra: [] } };
    }
    if ((p.isWord('a') || p.isWord('an') || p.isWord('the')) && p.peek(1)?.t === 'concept' && p.isWord('exists', 2)) {
        const article = p.next().v.toLowerCase() === 'the' ? 'the' : 'a';
        const c = p.next(); p.next();
        return { is: 'not', part: { is: 'noOne', people: { kind: 'term', term: existing(c, article), extra: [] } } } as any;
    }
    if (t?.t === 'concept') {
        p.next();
        const term = t.v.slice(1, -1).toLowerCase();
        const kind = p.terms.get(term);
        if (kind === 'condition') return { is: 'defined', key: term };
        if (kind === 'resource') throw new Error(`${t.v} is a resource, not a condition: the ${t.v} exists, \${user} is the ${t.v}`);
        if (kind === 'qualifier') throw new Error(`${t.v} is a qualifier, not a condition: a ${t.v} exists, \${user} is a ${t.v}`);
        throw new Error(`no condition concept ${t.v} in Definitions${suggest(term, [...p.terms.keys()], "'", "'")}`);
    }
    // the person asking: ${user} is (not) …, ${user} <member of role> "X"
    if (t?.t === 'var' && varName(t) === 'user') {
        p.next();
        // ${user} in [${actors.assignee}, ${actors.candidate}]: one of them
        if (inList(p)) {
            const not = p.eatWord('not'); p.expectWord('in');
            return { is: 'askerIs', who: bracketList(p, one), not };
        }
        if (p.isConstruct('predicate')) {
            const c = p.construct();
            const arg = argText(p);
            if (c.name === 'member of role') return { is: 'inGroup', who: { kind: 'role', role: 'asker' }, group: arg.replace(/^"|"$/g, '') };
            return { is: 'askerIs', who: [{ kind: 'someone', criteria: [criterionOf(c, arg)] }] };
        }
        p.expectWord('is');
        const not = p.eatWord('not');
        if (p.isConstruct('predicate')) {
            const c = p.construct();
            const arg = argText(p);
            if (c.name === 'member of role') return { is: 'inGroup', who: { kind: 'role', role: 'asker' }, group: arg.replace(/^"|"$/g, ''), not };
            return { is: 'askerIs', who: [{ kind: 'someone', criteria: [criterionOf(c, arg)] }], not };
        }
        return { is: 'askerIs', who: people(p), not };
    }
    if (t?.t === 'expr' && (p.done || p.peek(1) === undefined || p.isWord('and', 1) || p.isWord('or', 1) || (p.peek(1)?.t === 'punct' && p.peek(1).v === ')'))) {
        p.next();
        const problem = expressionProblem(varName(t)); if (problem) throw new Error(problem);
        return { is: 'compare', left: { expr: varName(t) }, op: 'truthy', right: null } as any;
    }
    const left = ref(p);
    // a value in [values]: one of them
    if (inList(p)) {
        const not = p.eatWord('not'); p.expectWord('in');
        const values = bracketList(p, ref);
        if ('var' in left && isData(left.var) && values.every(v => 'lit' in v || 'num' in v))
            return { is: 'field', field: stripCase(left.var), op: not ? 'is not' : 'is', values: values.map(v => 'lit' in v ? v.lit : String((v as any).num)) };
        const parts = values.map(v => ({ is: 'compare', left, op: not ? 'is not' : 'is', right: v }) as any);
        return { is: not ? 'all' : 'any', parts };
    }
    const op = operator(p);
    const right = op === 'given' || op === 'notGiven' ? null : ref(p);
    if ('term' in (left as any) && (left as any).term === 'groups' && !(left as any).service && (op === 'contains' || op === 'notContains') && right && 'lit' in right)
        return { is: 'inGroup', who: (left as any).of, group: String(right.lit).replace(/^"|"$/g, ''), not: op === 'notContains' };
    // a case field compared with a literal: the form the store's query can say too
    if ('var' in left && isData(left.var) && (!right || 'lit' in right || 'num' in right))
        return { is: 'field', field: stripCase(left.var), op: op as any, values: right ? ['lit' in right ? right.lit : String((right as any).num)] : [] };
    return { is: 'compare', left, op, right } as any;
}

// ---- events, actions, definitions

const UNTIL: Record<string, string> = { 'case completed': 'case.ended', 'case cancelled': 'case.cancelled' };

function event(p: Parse): EventSpec {
    let spec: EventSpec;
    const t = p.peek();
    if (p.isConstruct('event')) {
        const c = p.construct();
        if (c.kind === 'request') spec = { on: 'request', action: c.request as any };
        else if (c.task) spec = { on: 'task', task: null, what: c.task };
        else spec = { on: 'case', what: c.case as any };
    }
    else if (p.isConstruct('calendar')) {
        const c = p.construct();
        let at = '00:00';
        if (p.eatWord('at')) { const time = p.next(); if (time?.t !== 'time') throw new Error('at takes a time: 17:00'); at = time.v; }
        spec = { on: 'time', task: null, kind: 'schedule', schedule: { every: c.every as any, weekday: c.weekday, at, text: `<${c.name}> at ${at}` } };
    }
    else if (t?.t === 'dur') {
        const duration = durationOf(p.next());
        const before = p.eatWord('before');
        if (!before) p.expectWord('after');
        const what = p.peek();
        if (what?.t === 'var') {
            p.next();
            if (!isData(varName(what))) throw new Error('a date of the case: ${data.<field>}');
            spec = { on: 'time', task: null, kind: 'date', duration, before, field: stripCase(varName(what)) };
        }
        else {
            const c = p.construct();
            if (c.kind === 'date' && c.date === 'due') spec = before ? { on: 'time', task: null, kind: 'dueIn', duration } : { on: 'time', task: null, kind: 'overdue', duration };
            else if (c.kind === 'event' && c.task && !before) spec = { on: 'time', task: null, kind: 'after', duration, after: { on: 'task', what: c.task } };
            else if (c.kind === 'event' && c.case === 'starts' && !before) spec = { on: 'time', task: null, kind: 'after', duration, after: { on: 'case', what: 'starts' } };
            else throw new Error(`${before ? 'before' : 'after'} <${c.name}>: a time is counted after an event of the task or <case started>, or before or after <due date>`);
        }
    }
    else if (t?.t === 'construct' && !p.vocabulary.constructs.has(t.v.slice(1, -1))) p.construct();   // not in the vocabulary: its error
    else if (p.isConstruct('date')) throw new Error(`<${p.peek().v.slice(1, -1)}> is a date, not an event: When 0 days before ${p.peek().v}`);
    else throw new Error(`an event, a time or a <calendar time> expected${t ? `, not "${t.v}"` : ''}`);
    if (p.eatWord('until')) {
        if (spec.on !== 'time') throw new Error('until follows a time: 2 days after <task created> until <task claimed>');
        const c = p.construct();
        const cancel = c.task ? `task.${c.task}` : UNTIL[c.name];
        if (!cancel) throw new Error(`until takes an event of the task, <case completed> or <case cancelled>, not <${c.name}>`);
        spec.until = [cancel];
    }
    p.end();
    return spec;
}

const TABLE_COLUMNS: Record<string, string> = { assign: 'assign to', escalate: 'escalate to', 'set due date': 'due in', 'set priority': 'priority', 'set follow-up date': 'follow up in', notify: 'tell' };

function action(p: Parse, text: string, line: number, table?: string[][]): ActionSpec {
    const base = { text, line };
    // a table: by the first row that matches, for every row that matches
    if (p.eatWord('by', 'the', 'first', 'row', 'that', 'matches') || p.eatWord('for', 'every', 'row', 'that', 'matches')) {
        const first = p.toks[1]?.v === 'the';
        if (p.peek()?.v === ':') p.next();
        p.end();
        if (!table?.length) throw new Error('a table below it');
        const [header, ...rows] = table;
        const columns = header.map(h => {
            const v = /^\$\{(?:data|case)\.([^}]+)\}$/.exec(h);
            if (v) return v[1];
            const c = /^<([^>]+)>$/.exec(h);
            if (c && TABLE_COLUMNS[c[1]]) return TABLE_COLUMNS[c[1]];
            if (h === 'with') return 'message';
            throw new Error(`a column is \${data.<field>}, an action (${Object.keys(TABLE_COLUMNS).map(n => `<${n}>`).join(', ')}) or with: not "${h}"`);
        });
        return { ...base, verb: 'table', first, lead: '', header: columns, rows };
    }
    const c = p.construct();
    if (c.kind !== 'action') throw new Error(`<${c.name}> is a ${c.kind}, not an action`);
    switch (c.name) {
        case 'assign': case 'escalate': {
            p.expectWord('to');
            const who = people(p);
            selection(p, who);
            let orElse: PeopleSpec[] | undefined;
            if (p.eatWord('or', 'to')) {
                orElse = people(p);
                p.expectWord('if', 'there', 'is', 'none');
            }
            p.end();
            return { ...base, verb: c.name as any, who, ...(orElse ? { orElse } : {}) } as ActionSpec;
        }
        case 'set due date': case 'set follow-up date': {
            p.expectWord('to');
            const t = p.next();
            p.end();
            if (t?.t === 'dur') return c.name === 'set due date' ? { ...base, verb: 'due', in: durationOf(t) } : { ...base, verb: 'followUp', in: durationOf(t) };
            if (t?.t === 'var' && c.name === 'set due date') return { ...base, verb: 'due', by: `\${${stripCase(varName(t))}}` };
            throw new Error(`<${c.name}> to a duration: 2 working days`);
        }
        case 'set priority': {
            p.expectWord('to');
            const t = p.next();
            p.end();
            const v = t?.t === 'lit' ? t.v.slice(1, -1).toLowerCase() : '';
            if (!['urgent', 'high', 'normal', 'low'].includes(v)) throw new Error('<set priority> to "urgent", "high", "normal" or "low"');
            return { ...base, verb: 'priority', value: v };
        }
        case 'notify': {
            const who = people(p);
            p.expectWord('with');
            const m = p.next();
            if (m?.t !== 'lit') throw new Error('<notify> … with "a text"');
            p.end();
            return { ...base, verb: 'tell', who, message: litText(m).slice(1, -1) };
        }
        case 'remind': { const who = people(p); p.end(); return { ...base, verb: 'remind', who }; }
        case 'set': {
            const v = p.next();
            if (v?.t !== 'var' || !isData(varName(v))) throw new Error('<set> ${data.<field>} to a value');
            p.expectWord('to');
            const value = p.next();
            p.end();
            return { ...base, verb: 'set', field: stripCase(varName(v)), value: value?.t === 'var' ? `"${varText(value)}"` : value?.t === 'lit' ? litText(value) : value?.v ?? '' };   // an expression as written: run when it applies
        }
        case 'record': { const m = p.next(); if (m?.t !== 'lit') throw new Error('<record> "a text"'); p.end(); return { ...base, verb: 'record', message: litText(m).slice(1, -1) }; }
        case 'allow': p.end(); return { ...base, verb: 'allow' };
        case 'deny': p.end(); return { ...base, verb: 'deny' };
    }
    throw new Error(`<${c.name}> is registered, and not carried out by the Policies add-on`);
}

/** A definition: `'term' : meaning`: resources by predicates, resources by a lookup, a condition, or a value. */
function definition(st: Statement, vocabulary: Vocabulary, terms: Map<string, Form>, say: (m: string) => void): RuleDefinition | null {
    const p = new Parse(st.tokens, vocabulary, terms, say);
    const c = p.next();
    if (c?.t !== 'concept') throw new Error(`a definition is - 'term' : its meaning`);
    if (!(p.peek()?.t === 'punct' && p.peek().v === ':')) throw new Error(`":" after ${c.v}`);
    p.next();
    const term = c.v.slice(1, -1).toLowerCase();
    const kind = terms.get(term)!;
    if (kind === ('unmarked' as any)) return null;   // said already, with how to write it
    if (kind === 'qualifier') {
        p.next(); p.next(); p.next();   // a resource whose
        return { term, line: st.line, kind: 'people', criteria: criteria(p) };
    }
    if (kind === 'resource') {
        p.next();   // the
        const who = people(p); p.end();
        return { term, line: st.line, kind: 'people', who } as any;
    }
    if (kind === 'condition') {
        p.next();   // when
        // a condition is of the case: a resource term of a candidate (@skills includes …) belongs in a qualifier
        const bare = p.toks.slice(p.i).find((t, k, all) => t.t === 'prop' && !(all[k + 1]?.t === 'word' && all[k + 1].v.toLowerCase() === 'of'));
        if (bare) throw new Error(`${bare.v} is a resource's: of whom (${bare.v}-of \${user}), or a qualifier (a resource whose ${bare.v} …)`);
        const condition_ = condition(p); p.end();
        return { term, line: st.line, kind: 'condition', condition: condition_ };
    }
    // a value: as the runtime writes one
    const expr = st.tokens.slice(2).map(t => t.t === 'var' ? varText(t) : t.t === 'lit' ? litText(t) : t.v).join(' ');
    return { term, line: st.line, kind: 'value', expr };
}

/**
 * What a definition says it is, before any is compiled (definitions may use each other): by its lead word, when (a
 * condition), the (a resource), a resource whose (a qualifier); a value or a table as it is; else unmarked, an error.
 */
function kindOf(st: Statement, vocabulary: Vocabulary): Form | 'unmarked' {
    const toks = splitLookups(st.tokens).slice(2);
    const first = toks[0];
    const word = (t: PolicyToken | undefined, v: string) => t?.t === 'word' && t.v.toLowerCase() === v;
    if (word(first, 'when')) return 'condition';
    if (word(first, 'the')) return 'resource';
    if ((word(first, 'a') || word(first, 'an')) && word(toks[1], 'resource') && word(toks[2], 'whose')) return 'qualifier';
    // a value: one value alone (a number, a text, a duration, an expression)
    if (toks.length === 1 && ['num', 'lit', 'dur', 'expr', 'time'].includes(first.t)) return 'value';
    if (!toks.length) return 'value';
    return 'unmarked';
}

/** What a definition's meaning was inferred to be, before the lead words (kept for the hint of an unmarked one). */
function inferredKindOf(st: Statement, vocabulary: Vocabulary): RuleDefinition['kind'] {
    const toks = splitLookups(st.tokens).slice(2);
    const first = toks[0];
    if (first?.t === 'construct' && vocabulary.constructs.get(first.v.slice(1, -1))?.kind === 'predicate') return 'people';
    if (first?.t === 'prop' && !(toks[1]?.t === 'word' && toks[1].v.toLowerCase() === 'of')) return 'people';
    if (toks.some(t => t.t === 'op' && /^(>=|<=|!=|>|<|=)$/.test(t.v)) || toks.some(t => t.t === 'word' && ['is', 'includes', 'not', 'exists', 'provided'].includes(t.v.toLowerCase()))
        || (first?.t === 'var' && varName(first) === 'user')) return 'condition';
    if (first?.t === 'prop' || (first?.t === 'word' && ['user', 'role', 'group'].includes(first.v.toLowerCase())) || (first?.t === 'var' && /^(task\.(assignee|candidates)|actors\.\w+)$/.test(varName(first)))) return 'people';
    return 'value';
}

/** The words that are neither a keyword, a connective nor a marked element: each an error, with its nearest construct. */
function strayWords(st: Statement, vocabulary: Vocabulary, say: (m: string) => void) {
    for (const t of st.tokens) {
        if (t.t === 'bad') say(`"${t.v}" is not closed or not understood`);
        else if (t.t === 'word' && !CONNECTIVES.has(t.v.toLowerCase()))
            say(`"${t.v}" is not a keyword, a connective or a marked element${suggest(t.v, [...vocabulary.constructs.keys()], '<', '>')}`);
    }
}

/**
 * A policy in the notation, compiled: its rules (a rule with if / else if / else, one rule a branch), definitions and
 * problems. `common`: common.rules, whose definitions it may use; `folder`: the models folder, for its vocabulary.
 */
export function compileNotation(text: string, file = 'policy', common?: RuleSet | null, folder?: string | null): RuleSet {
    const vocabulary = vocabularyOf(folder);
    const problems: Problem[] = [];
    const say = (line: number, message: string, severity: Problem['severity'] = 'error') => problems.push({ severity, line, message, file });
    const read = statements(text, problems, file);

    // definitions: every term first (they may refer to each other), then each compiled
    const formOf = (d: RuleDefinition): Form => d.kind !== 'people' ? d.kind : (d as any).criteria ? 'qualifier' : 'resource';
    const terms = new Map<string, Form>(common ? [...common.definitions.values()].map(d => [d.term, formOf(d)]) : []);
    const unmarked = new Set<string>();
    for (const st of read.definitions) {
        const c = st.tokens[0];
        if (c?.t !== 'concept') continue;
        const form = kindOf(st, vocabulary);
        if (form === 'unmarked') {
            // what it would be, said as it should be written
            const was = inferredKindOf(st, vocabulary);
            const toks = splitLookups(st.tokens).slice(2);
            const lead = was === 'condition' ? 'when' : was === 'people' && toks[0]?.t === 'prop' && !(toks[1]?.t === 'word' && toks[1].v.toLowerCase() === 'of') ? 'a resource whose' : was === 'people' ? 'the' : null;
            say(st.line, `say what ${c.v} is: ${lead ? `${c.v} : ${lead} …` : LEADS}`);
            // its uses checked as what it would be: one error, on its own line
            unmarked.add(c.v.slice(1, -1).toLowerCase());
            terms.set(c.v.slice(1, -1).toLowerCase(), lead === 'when' ? 'condition' : lead === 'the' ? 'resource' : lead ? 'qualifier' : 'value');
            continue;
        }
        terms.set(c.v.slice(1, -1).toLowerCase(), form as Form);
    }
    const definitions = new Map<string, RuleDefinition>(common ? [...common.definitions] : []);
    const own = new Set<string>();
    for (const st of read.definitions) {
        strayWords(st, vocabulary, m => say(st.line, m));
        if (st.tokens[0]?.t === 'concept' && unmarked.has(st.tokens[0].v.slice(1, -1).toLowerCase())) continue;
        try {
            const made = definition(st, vocabulary, terms, m => say(st.line, m));
            if (!made) continue;
            if (own.has(made.term)) say(st.line, `'${made.term}' is defined twice`);
            own.add(made.term);
            definitions.set(made.term, made);
        }
        catch (error) { say(st.line, error.message); }
    }

    const rules: WorkRule[] = [];
    const names = new Set<string>();
    for (const r of read.rules) {
        if (names.has(r.name)) say(r.line, `two rules are named "${r.name}"`);
        names.add(r.name);
        const [first, ...rest] = r.steps;
        if (first?.keyword === 'when') { say(first.line, `rule "${r.name}": write on, not When: on ${first.text}`); continue; }
        if (!first || first.keyword !== 'on') { say(r.line, `rule "${r.name}": it starts with on <event>`); continue; }
        let ok = true;
        const fail = (st: Statement, message: string) => { say(st.line, `rule "${r.name}": ${message}`); ok = false; };
        for (const st of r.steps) strayWords(st, vocabulary, m => fail(st, m));
        // on <event>[, <event> …]: the rule for each
        const whens: EventSpec[] = [];
        const parts: PolicyToken[][] = [[]];
        for (const t of first.tokens) if (t.t === 'punct' && t.v === ',') parts.push([]); else parts[parts.length - 1].push(t);
        try { for (const part of parts) whens.push(event(new Parse(part, vocabulary, terms, m => fail(first, m)))); }
        catch (error) { fail(first, error.message); continue; }
        if (new Set(whens.map(w => w.on === 'request')).size > 1) { fail(first, 'a request and an event are not answered by one rule: a rule each'); continue; }
        const when = whens[0];
        const isRequest = when.on === 'request';
        // ${user} is the person asking: a request's only
        for (const st of r.steps)
            if (!isRequest && st.tokens.some(t => t.t === 'var' && varName(t) === 'user')) fail(st, '${user} exists only in a request (on <… requested>)');

        const common_: CondSpec[] = [], commonTexts: string[] = [];
        const branches: { cond?: CondSpec; text: string; label: string; actions: ActionSpec[] }[] = [];
        let actions: ActionSpec[] | null = null;
        for (const st of rest) {
            const p = new Parse(st.tokens, vocabulary, terms, m => fail(st, m));
            try {
                if (st.keyword === 'if' || st.keyword === 'else if') {
                    if ((st.keyword === 'else if') !== (branches.length > 0)) throw new Error(st.keyword === 'else if' ? 'else if follows an if' : 'one if per rule; then else if');
                    const cond = condition(p); p.end();
                    branches.push({ cond, text: st.text, label: `${st.keyword.toLowerCase()} ${st.text}`, actions: [] });
                    actions = null;
                }
                else if (st.keyword === 'else') {
                    if (!branches.length) throw new Error('else follows an if');
                    p.end();
                    branches.push({ text: '', label: 'else', actions: [] });
                    actions = null;
                }
                else if (st.keyword === 'then') {
                    actions = branches.length ? branches[branches.length - 1].actions : (actions ?? []);
                    if (!branches.length && !rules.some(() => false)) (actions as any).__top = true;
                    actions.push(action(p, st.text, st.line, st.table));
                    if (!branches.length) (branches as any).top = actions;
                }
                else if (st.keyword === 'and') {
                    if (actions) { actions.push(action(p, st.text, st.line, st.table)); continue; }
                    throw new Error('and adds an action after then; a condition goes on an if: if … and …');
                }
                else throw new Error(`"${st.keyword}" is not expected here`);
            }
            catch (error) { fail(st, error.message); }
        }
        if (!ok) continue;
        const top: ActionSpec[] | undefined = (branches as any).top;
        const made: { name: string; conditions: CondSpec[]; texts: string[]; actions: ActionSpec[] }[] = [];
        if (branches.length) {
            branches.forEach((b, i) => {
                const before = branches.slice(0, i).filter(x => x.cond).map(x => ({ is: 'not', part: x.cond }) as any);
                made.push({ name: branches.length === 1 ? r.name : `${r.name}: ${b.label}`, conditions: [...common_, ...before, ...(b.cond ? [b.cond] : [])],
                    texts: [...commonTexts, ...branches.slice(0, i).map(x => `not (${x.text})`), ...(b.cond ? [b.text] : [])], actions: b.actions });
            });
        }
        else made.push({ name: r.name, conditions: common_, texts: commonTexts, actions: top ?? [] });
        for (const m of made) {
            if (!m.actions.length) { say(r.line, `rule "${m.name}": it does nothing (no then)`); continue; }
            const answers = m.actions.filter(a => a.verb === 'allow' || a.verb === 'deny');
            if (isRequest && !answers.length) { say(r.line, `rule "${m.name}": a request is answered with <allow> or <deny>`); continue; }
            if (!isRequest && answers.length) { say(answers[0].line, `rule "${m.name}": <allow> and <deny> answer a request (on <… requested>)`); continue; }
            whens.forEach((w, i) => rules.push({ name: whens.length > 1 && i ? `${m.name} (on ${parts[i].map(t => t.v).join(' ')})` : m.name, line: r.line, file,
                common: /(^|[\\/])common\.rules$/i.test(file), when: w, conditions: m.conditions, conditionTexts: m.texts, actions: m.actions }));
        }
    }
    // a ${data.x} that none of the models attaching the policy knows (a typo, most often): a warning on its line
    const known = folder ? vocabularyOf(folder, file).caseFields : new Map();
    if (known.size) {
        const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
        lines.forEach((line, i) => {
            for (const t of tokenize(line))
                if (t.t === 'var' && /^(data|case)\.\w+/.test(varName(t)) && !/^case\.id$/.test(varName(t))) {
                    const name = varName(t).replace(/^(data|case)\./, '').split('.')[0];
                    if (!known.has(name)) say(i + 1, `\${data.${name}} is in none of the models that attach this policy, nor declared${suggest(name, [...known.keys()], '${data.', '}')}`, 'warning');
                }
        });
    }
    // a definition no rule uses (its own)
    const used = JSON.stringify(rules) + JSON.stringify([...definitions.values()].map(d => ({ ...d, term: undefined })));
    for (const term of own)
        if (!used.includes(`"term":"${term}"`) && !used.includes(`"key":"${term}"`) && !used.toLowerCase().includes(`'${term}'`)) say(definitions.get(term)!.line, `'${term}' is defined and not used`, 'warning');
    return { name: read.name || file, file, rules, definitions, problems, scope: read.scope.toLowerCase() } as RuleSet;
}

/** Resources written in a table's cell in the notation: `role "HR"`, `the 'approver'`, `user ${case.requester}`. */
export function peopleOfCell(text: string, terms: Set<string>, folder?: string | null): PeopleSpec[] | null {
    const kinds = new Map<string, Form>([...terms].map(t => [t, 'people']));
    try {
        const p = new Parse(tokenize(text), vocabularyOf(folder), kinds, () => { });
        const who = people(p);
        p.end();
        return who;
    }
    catch { return null; }
}
