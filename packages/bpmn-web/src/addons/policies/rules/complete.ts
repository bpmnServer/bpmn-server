/**
 * What may come next in a policy (docs/design/policy-language.md): at a place in its text, the elements the grammar allows
 * there, from the vocabulary; on an empty line, the next whole step. The editor's completion and its + menus ask it, so
 * they offer nothing the parser would refuse.
 */
import { tokenize, splitLookups, stepWord, KEYWORD, type PolicyToken } from './tokens.js';
import type { RuleSet } from './language.js';
import type { Vocabulary } from './vocabulary.js';

export interface Option { label: string; insert: string; kind: string; help?: string; group?: string }

const word = (t?: PolicyToken, ...vs: string[]) => !!t && t.t === 'word' && vs.includes(t.v.toLowerCase());
const constructName = (t?: PolicyToken) => t?.t === 'construct' ? t.v.slice(1, -1) : '';

/** The element being typed at the end of a line: an unclosed <…>, ${…}, '…' or "…", an @term, or a word. */
export function partialAt(line: string): string {
    const open = (o: string, c: string) => { const i = line.lastIndexOf(o); return i >= 0 && line.indexOf(c, i + o.length) < 0 ? line.slice(i) : null; };
    const quoted = (q: string) => (line.split(q).length - 1) % 2 === 1 ? line.slice(line.lastIndexOf(q)) : null;
    const candidates = [open('<', '>'), open('${', '}'), quoted("'"), quoted('"')].filter((x): x is string => x != null);
    if (candidates.length) return candidates.sort((a, b) => b.length - a.length)[0];
    return /(?:@\w*(?:-o?f?)?|[A-Za-z]+)$/.exec(line)?.[0] ?? '';
}

/** The context of a place: the section, the statement's keyword, its tokens before the place. */
function contextAt(text: string, offset: number) {
    const before = text.slice(0, offset);
    const lines = before.split('\n');
    const current = lines[lines.length - 1];
    // the element being typed is replaced by the choice: not part of the context
    const partial = partialAt(current);
    let section: 'top' | 'definitions' | 'rule' = 'top';
    let keyword = '';
    let statement = '';
    const steps: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const trimmed = (i === lines.length - 1 ? current.slice(0, current.length - partial.length) : lines[i]).trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('|')) continue;
        const k = KEYWORD.exec(trimmed);
        if (k?.[1] === 'Definitions:') { section = 'definitions'; keyword = ''; statement = ''; steps.length = 0; continue; }
        if (k?.[1] === 'Rule:') { section = 'rule'; keyword = ''; statement = ''; steps.length = 0; continue; }
        if (k?.[1] === 'Policy:' || k?.[1] === 'Scope:') { keyword = ''; statement = ''; continue; }
        if (section === 'definitions' && trimmed.startsWith('-')) { keyword = '-'; statement = trimmed.slice(1); continue; }
        if (k) {
            const w = stepWord(k[1]);
            // and before then: the condition above goes on
            if (w === 'and' && ['if', 'else if'].includes(keyword)) { statement += ' ' + trimmed; continue; }
            keyword = w === 'but' ? 'and' : w; statement = trimmed.slice(k[1].length); steps.push(keyword); continue;
        }
        statement += ' ' + trimmed;
    }
    const lineEmpty = !current.slice(0, current.length - partial.length).trim();
    return { section, keyword, tokens: splitLookups(tokenize(statement)), steps, lineEmpty, partial };
}

/** The options at a place of a policy's text. `set`: the policy as it compiles now (its concepts); `actors`: the models' owf:actor names. */
export function completionsAt(text: string, offset: number, vocabulary: Vocabulary, set: RuleSet | null, more: string[] = []): { options: Option[]; partial: string } {
    const actorList = [...(vocabulary.actors?.values() ?? [])];
    for (const name of more) if (!actorList.some(a => a.name === name)) actorList.push({ name, owner: 'a model', help: `the model's actor ${name} (owf:actor)`, where: [] });
    const ctx = contextAt(text, offset);
    const concepts = [...(set?.definitions.values() ?? [])];
    const isRequest = /\bon\s+<[^>]*requested>/.test(lastRule(text.slice(0, offset)));
    const opt = (label: string, insert: string, kind: string, help?: string, group?: string): Option => ({ label, insert, kind, help, group });
    const constructs = (kinds: string[], filter: (name: string) => boolean = () => true) => [...vocabulary.constructs.values()]
        .filter(c => kinds.includes(c.kind) && filter(c.name)).map(c => opt(c.name, c.kind === 'calendar' ? `<${c.name}> at 9:00` : `<${c.name}>`, c.kind, c.help, c.group));
    const data = () => [...vocabulary.caseFields.values()].map(f => opt('${data.' + f.name + '}', '${data.' + f.name + '}', 'data', f.where.join('; '), 'Case data'))
        .concat(vocabulary.caseFields.size ? [] : [opt('${data.…}', '${data.', 'data', 'a field of the case', 'Case data')]);
    const resources = () => [
        opt('user "…"', 'user "', 'resource', 'a user, by name', 'Resources'), opt('role "…"', 'role "', 'resource', 'a role: offered to its members', 'Resources'),
        opt('group "…"', 'group "', 'resource', 'a group', 'Resources'),
        ...actorList.map(a => opt('${actors.' + a.name + '}', '${actors.' + a.name + '}', 'actor', a.help, 'Actors')),
        ...[...vocabulary.properties.values()].filter(p => p.resources).map(p => opt(`@${p.name}-of …`, `@${p.name}-of `, 'property', p.help, 'Resources')),
        // the for a resource, a for a qualifier (one who qualifies)
        ...concepts.filter(d => d.kind === 'people').map(d => (d as any).criteria
            ? opt(`a '${d.term}'`, `a '${d.term}'`, 'concept', 'one who qualifies (a qualifier of this policy)', 'Concepts')
            : opt(`the '${d.term}'`, `the '${d.term}'`, 'concept', 'a resource of this policy', 'Concepts')),
        ...(isRequest ? [opt('${user}', '${user}', 'resource', 'the resource asking', 'Resources')] : []),
    ];
    const comparisons = () => [['is', 'is '], ['is not', 'is not '], ['in […]', 'in ['], ['not in […]', 'not in ['], ['>', '> '], ['<', '< '], ['>=', '>= '], ['<=', '<= '], ['includes', 'includes '], ['does not include', 'does not include '], ['is provided', 'is provided'], ['is not provided', 'is not provided']]
        .map(([l, i]) => opt(l, i, 'comparison', 'a comparison', 'Comparisons'));
    const values = () => [opt('"…"', '"', 'value', 'a text', 'Values'), opt('a number', '10', 'value', 'a number', 'Values'), opt('a duration', '2 working days', 'value', 'a number and a unit: minute, hour, day, week, working day', 'Values'), ...data()];
    const conditionStarts = () => [
        ...data(),
        ...[...vocabulary.properties.values()].map(p => opt(`@${p.name}-of …`, `@${p.name}-of `, 'property', p.help, 'Resource terms')),
        ...concepts.filter(d => d.kind === 'condition').map(d => opt(`'${d.term}'`, `'${d.term}'`, 'concept', 'a condition this policy defines', 'Concepts')),
        ...concepts.filter(d => d.kind === 'people').flatMap(d => [(d as any).criteria
            ? opt(`a '${d.term}' exists`, `a '${d.term}' exists`, 'concept', 'someone qualifies', 'Concepts')
            : opt(`the '${d.term}' exists`, `the '${d.term}' exists`, 'concept', 'the lookup gives someone', 'Concepts'),
            opt(`no '${d.term}' exists`, `no '${d.term}' exists`, 'concept', 'no one', 'Concepts')]),
        ...(isRequest ? [opt('${user}', '${user} ', 'resource', 'the resource asking', 'Resources')] : []),
        ...actorList.filter(a => a.name !== 'candidate').map(a => opt('${actors.' + a.name + '}', '${actors.' + a.name + '} ', 'actor', a.help, 'Actors')),
        opt('not', 'not ', 'connective', 'the opposite of what follows', 'Connectives'), opt('${ an expression }', '${', 'expression', 'a CEL expression over data, actors, task, user, caseId', 'Expressions'),
    ];
    const t = ctx.tokens, last = t[t.length - 1], prev = t[t.length - 2];
    let options: Option[] = [];
    // in a list, in [a, b]: an item (resources when it is who asks, values else), then , or ]
    const opened = t.map(x => x.t === 'punct' ? x.v : '').filter(v => v === '[' || v === ']');
    const inside = opened.length && opened[opened.length - 1] === '[';
    const listOfUser = inside && (() => { const i = t.map(x => x.v).lastIndexOf('['); return t.slice(0, i).some(x => x.t === 'var' && x.v === '${user}'); })();

    if (inside && !ctx.lineEmpty) {
        options = last.t === 'punct' && (last.v === '[' || last.v === ',')
            ? (listOfUser ? resources() : values())
            : [opt(', …', ', ', 'connective', 'another'), opt(']', ']', 'connective', 'the list ends')];
    }
    else if (ctx.lineEmpty) {
        options = lineOptions(ctx.section, ctx.steps, text.slice(0, offset), concepts.length > 0);
        // an assignment goes on, on the next line: how one is chosen, who if there is none
        const action = constructName(t.find(x => x.t === 'construct'));
        if (['then', 'and'].includes(ctx.keyword) && ['assign', 'escalate'].includes(action) && t.some(x => word(x, 'to')) && !word(last, 'to', 'or'))
            options = [...constructs(['criterion']).map(o => o.label === 'nearest to' ? { ...o, insert: o.insert + ' ' } : o),
                ...(t.some(x => word(x, 'none')) ? [] : [opt('or to … if there is none', 'or to ', 'connective', 'when the lookup gives no one', 'Fallback')]), ...options];
    }
    else if (ctx.keyword === 'on') {
        if (!last || (last.t === 'punct' && last.v === ',')) options = [...constructs(['event', 'request']), ...constructs(['calendar']),
            opt('2 working days after <…>', '2 working days after ', 'time', 'a time after an event', 'Times'), opt('1 day before <due date>', '1 day before <due date>', 'time', 'a time before a date', 'Times')];
        else if (last.t === 'dur') options = [opt('after', 'after ', 'connective', 'counted after an event'), opt('before', 'before ', 'connective', 'counted before a date')];
        else if (word(last, 'after')) options = [...constructs(['event'], n => n.startsWith('task ') || n === 'case started'), ...data().filter(o => /date/i.test(o.label))];
        else if (word(last, 'before')) options = [...constructs(['date']), ...data()];
        else if (word(last, 'until')) options = constructs(['event'], n => n.startsWith('task ') || n === 'case completed' || n === 'case cancelled');
        else if (vocabulary.constructs.get(constructName(last))?.kind === 'calendar') options = [opt('at 9:00', 'at 9:00', 'time', 'at a time of day')];
        else options = [opt(', <…> (another event)', ', ', 'connective', 'the rule for this event too'), opt('until <…>', 'until ', 'connective', 'cancelled if this event happens first')];
    }
    else if (ctx.keyword === '-') {
        // a definition: after ':', what the concept is (its lead word); then what that kind of meaning may hold
        const colon = t.findIndex(x => x.t === 'punct' && x.v === ':');
        if (colon < 0) options = [opt(": meaning", ': ', 'connective', "the concept's meaning follows")];
        else {
            const after = t.slice(colon + 1);
            const lead = word(after[0], 'when') ? 'condition' : word(after[0], 'the') ? 'resource'
                : word(after[0], 'a', 'an') && word(after[1], 'resource') && word(after[2], 'whose') ? 'qualifier' : null;
            const body = after.slice(lead === 'qualifier' ? 3 : lead ? 1 : 0);
            const l = body[body.length - 1], before = body[body.length - 2];
            const joins = [opt('and', 'and ', 'connective'), opt('or', 'or ', 'connective')];
            if (!lead) options = after.length ? [] : [
                opt('when … (a condition)', 'when ', 'kind', 'true or false of the case: if \'concept\'', 'What it is'),
                opt('the … (a resource)', 'the ', 'kind', 'a lookup that gives who: to the \'concept\'', 'What it is'),
                opt('a resource whose … (a qualifier)', 'a resource whose ', 'kind', 'a test each candidate passes: to a \'concept\'', 'What it is')];
            else if (lead === 'resource') options = !l || word(l, 'of', 'or') ? resources().map(o => ({ ...o, insert: o.insert.replace(/^the /, '') })) : [opt('or', 'or ', 'connective')];
            else if (lead === 'qualifier') {
                // terms of the candidate: @skills includes …
                if (!l || word(l, 'and', 'or')) options = [...[...vocabulary.properties.values()].filter(p => !p.resources).map(p => opt(`@${p.name} includes …`, `@${p.name} includes `, 'property', p.help, 'Resource terms')),
                    opt('not', 'not ', 'connective')];
                else if (l.t === 'prop' && !word(before, 'of')) options = comparisons();
                else if (l.t === 'op' || word(l, 'is', 'includes', 'include', 'not')) options = values();
                else if (word(l, 'of')) options = resources();
                else options = [...joins, opt('if', 'if ', 'connective', 'applies to the term before it only when')];
            }
            else {
                // a condition of the case: no term of a candidate
                if (!l || word(l, 'and', 'or', 'not') || (l.t === 'punct' && l.v === '(')) options = conditionStarts();
                else if (word(l, 'of')) options = resources();
                else if (l.t === 'op' || word(l, 'is', 'includes', 'include')) options = values();
                else if (l.t === 'concept' || (l.t === 'word' && word(l, 'provided', 'exists'))) options = joins;
                else options = body.some(x => x.t === 'op' || word(x, 'is', 'includes')) && !(l.t === 'var' && word(before, 'of')) ? joins : comparisons();
            }
        }
    }
    else if (['if', 'else if'].includes(ctx.keyword)) {
        if (!last || word(last, 'and', 'or', 'not') || (last.t === 'punct' && last.v === '(')) options = conditionStarts();
        else if (word(last, 'of')) options = resources();
        else if (last.t === 'op' || word(last, 'is', 'includes', 'include')) options = [...values(), ...(word(last, 'is') ? [opt('not', 'not ', 'connective'), opt('provided', 'provided', 'connective')] : [])];
        else if (last.t === 'concept') options = word(prev, 'a', 'no') ? [opt('exists', 'exists', 'connective')] : [opt('and', 'and ', 'connective'), opt('or', 'or ', 'connective')];
        else if (last.t === 'var' || last.t === 'expr' || last.t === 'lit' || last.t === 'num') {
            const compared = t.some(x => x.t === 'op' || word(x, 'is', 'includes', 'exists', 'provided'));
            options = compared && !(last.t === 'var' && word(prev, 'of')) ? [opt('and', 'and ', 'connective'), opt('or', 'or ', 'connective')] : comparisons();
        }
        else options = [opt('and', 'and ', 'connective'), opt('or', 'or ', 'connective')];
    }
    else if (ctx.keyword === 'then' || ctx.keyword === 'and') {
        const action = t.find(x => x.t === 'construct');
        const name = constructName(action);
        // an action that takes more (all but allow and deny) leaves a space: what follows is asked next
        if (action && word(last, 'of')) options = resources();   // after a lookup (@manager-of): whose
        else if (!action) options = [...constructs(['action'], n => isRequest ? ['allow', 'deny', 'notify', 'remind', 'record'].includes(n) : !['allow', 'deny'].includes(n))
                .map(o => ['allow', 'deny'].includes(o.label) ? o : { ...o, insert: o.insert + ' ' }),
            opt('by the first row that matches:', 'by the first row that matches:', 'table', 'a table below: its first matching row', 'Tables'),
            opt('for every row that matches:', 'for every row that matches:', 'table', 'a table below: each matching row', 'Tables')];
        else if (['assign', 'escalate'].includes(name)) {
            if (last === action) options = [opt('to', 'to ', 'connective')];
            else if (word(last, 'to') && !t.some(x => word(x, 'or'))) options = resources();
            else if (word(last, 'to')) options = resources();
            else options = [...constructs(['criterion']).map(o => o.label === 'nearest to' ? { ...o, insert: o.insert + ' ' } : o), opt('or to … if there is none', 'or to ', 'connective', 'when the lookup gives no one', 'Fallback')];
        }
        else if (['set due date', 'set follow-up date'].includes(name)) options = last === action ? [opt('to', 'to ', 'connective')] : [opt('2 working days', '2 working days', 'value'), opt('1 day', '1 day', 'value'), ...data()];
        else if (name === 'set priority') options = last === action ? [opt('to', 'to ', 'connective')] : ['urgent', 'high', 'normal', 'low'].map(v => opt(`"${v}"`, `"${v}"`, 'value'));
        else if (name === 'notify') options = last === action || word(last, 'and') ? resources() : word(last, 'with') ? [opt('"…"', '"', 'value', 'the text; ${…} filled in')] : [opt('with "…"', 'with "', 'connective', 'the text'), opt('and', 'and ', 'connective')];
        else if (name === 'remind') options = resources();
        else if (name === 'set') options = last === action ? data() : word(last, 'to') ? values() : [opt('to', 'to ', 'connective')];
    }
    return { options, partial: ctx.partial };
}

/** The last rule's text before a place (its When says whether it answers a request). */
function lastRule(before: string): string {
    const i = before.lastIndexOf('Rule:');
    return i < 0 ? '' : before.slice(i);
}

/** On an empty line: the next whole step there. */
function lineOptions(section: string, steps: string[], before: string, hasConcepts: boolean): Option[] {
    const opt = (label: string, insert: string, help: string): Option => ({ label, insert, kind: 'step', help, group: 'Steps' });
    const rule = opt('Rule: …', 'Rule: ', 'a new rule: its name, then on, then then');
    if (section === 'top') {
        if (!/^\s*Policy:/m.test(before)) return [opt('Policy: …', 'Policy: ', "the policy's name")];
        return [opt('Definitions:', 'Definitions:\n  - \'', 'the policy\'s concepts'), rule];
    }
    if (section === 'definitions') return [opt("- 'concept' : …", "- '", 'a concept: its name, then its meaning'), rule];
    const out: Option[] = [];
    const hasOn = steps.includes('on');
    // a branch (if / else if / else): its own then; the steps since the last one say where the rule is
    const lastBranch = Math.max(...['if', 'else if', 'else'].map(k => steps.lastIndexOf(k)));
    const branching = lastBranch >= 0, hadElse = steps.includes('else');
    const since = branching ? steps.slice(lastBranch + 1) : steps;
    const hasThen = since.includes('then');
    const lastStep = steps[steps.length - 1];
    if (!hasOn) out.push(opt('on …', 'on ', 'the event, the time or the request'));
    else {
        if (lastStep === 'on' && /(after|before)\s+<[^>]+>\s*$|<[^>]*>\s+at\s+\d/.test(before.trimEnd())) out.push(opt('until …', 'until ', 'cancelled if this event happens first'));
        if (lastStep === 'if' || lastStep === 'else if') out.push(opt('and … (more of the condition)', 'and ', 'the condition goes on'));
        if (!branching && !hasThen) out.push(opt('if …', 'if ', 'a decision: its own then'), opt('then …', 'then ', 'the action'));
        else if (branching && !hasThen) out.push(opt('then …', 'then ', "the branch's action"));
        else {
            out.push(opt('and … (an action)', 'and ', 'another action'));
            if (branching && !hadElse) out.push(opt('else if …', 'else if ', 'another branch'), opt('else', 'else', 'the branch when no other holds'));
        }
    }
    out.push(rule);
    return out;
}
