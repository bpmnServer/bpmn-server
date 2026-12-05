/**
 * The Playground (3.9): a JavaScript or FEEL expression, or a JavaScript script, evaluated on a copy of some data,
 * a case's or one of its items': what it gives, and what it would change in the data. Nothing is applied: the case
 * is never changed, nothing is saved. JavaScript runs in the sandbox (QuickJS: no Node.js, no file system or
 * network, a time limit); a service it calls (appServices.x) is not called, and the answer says so. FEEL is
 * evaluated as conditions and inputs are (feelin), on the same names.
 *
 * The names are those of the place: given data, a case's data, or an item's: its scope and, for a name it does not
 * have, the scopes above it (the scope chain, DataHandler.visible).
 */
import { evaluate as feelEvaluate } from 'feelin';
import { runSandboxed } from './SandboxScriptHandler.js';
import { DataHandler } from './DataHandler.js';
import { dataPathOf } from './DecisionContext.js';
import { scriptOf, feelExpression } from './Expressions.js';

export interface IPlaygroundRequest {
    /** the expression (`data.days > 5`, `=days > 5`) or the script's statements */
    expression: string;
    /** 'javascript' (the default) or 'feel'; an expression starting with = is FEEL */
    language?: 'javascript' | 'feel';
    /** 'expression' (its value) or 'script' (statements: what they change); FEEL has expressions only */
    kind?: 'expression' | 'script';
    /** the data: with no case, all of it; with a case, a working copy of its data to use in place of the stored one
     *  (what earlier scripts changed there), the case giving the place (its step's scope) */
    data?: Record<string, any>;
    /** a case (an instance as the data store reads it): its data, or one of its items' */
    instance?: any;
    /** an item of the case: its scope's names */
    itemId?: string;
    /** milliseconds JavaScript may run (default 500) */
    timeLimit?: number;
}

/** Whether JavaScript text is one expression (compiled, not run). */
function isExpression(text: string): boolean {
    try { new Function(`return (${scriptOf(text)});`); return true; } catch { return false; }
}
/** Whether JavaScript text is statements (compiled, not run). */
function isScript(text: string): boolean {
    try { new Function(text); return true; } catch { return false; }
}

export interface IPlaygroundResult {
    ok: boolean;
    /** the expression's value; a script's returned value, if any */
    value?: any;
    error?: string;
    language: 'javascript' | 'feel';
    kind: 'expression' | 'script';
    /** run as a script though an expression was asked: it is not one expression (if, several statements) */
    asScript?: boolean;
    /** what a script would change in the data: not applied */
    changes: { name: string; before: any; after: any }[];
    /** when it changed something: the data (all of it, the case's) with its changes, for a working copy to go on from; not saved */
    data?: Record<string, any>;
    /** what it said, in order: console.log(...), or log(...), alert(...), debug(...) (the same, shorter) */
    logs: string[];
    /** services the JavaScript called: not called here */
    servicesNotCalled: string[];
    /** the names the expression could read */
    names: string[];
    /** where it ran: 'data', 'case 123', 'item 45 of case 123 (scope Sub.0)' */
    place: string;
    ms: number;
}

/** A value as JSON has it (a Date as its text, a function left out). */
const plain = (value: any) => value === undefined ? undefined : JSON.parse(JSON.stringify(value) ?? 'null');
const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

/** Evaluates on a copy: see the file's comment. */
export async function evaluateInPlayground(request: IPlaygroundRequest): Promise<IPlaygroundResult> {
    const started = performance.now();
    const text = String(request.expression ?? '');
    const feel = request.language === 'feel' ? (feelExpression(text, 'feel') ?? text.trim()) : feelExpression(text, undefined);
    const language = feel !== null ? 'feel' : 'javascript';
    // JavaScript that is not one expression (if, several statements) is a script, whatever was asked: it is compiled,
    // never run, to tell
    const kind = request.kind === 'script' || (feel === null && !isExpression(text) && isScript(text)) ? 'script' : 'expression';
    const result: IPlaygroundResult = { ok: false, language, kind, ...(kind === 'script' && request.kind !== 'script' ? { asScript: true } : {}), changes: [], logs: [], servicesNotCalled: [], names: [], place: 'data', ms: 0 };
    const done = () => { result.ms = Math.round((performance.now() - started) * 100) / 100; return result; };

    // the place: a copy of its data, and the names read there
    const instance = request.instance;
    const base = plain(request.data ?? (instance ? instance.data : null) ?? {}) ?? {};
    let path = '', item: any = null;
    if (instance && request.itemId) {
        item = (instance.items ?? []).find(i => i.id === request.itemId);
        if (!item) { result.error = `case ${instance.id} has no item ${request.itemId}`; return done(); }
        path = dataPathOf(item, instance.tokens);
    }
    result.place = !instance ? 'data' : item ? `item ${item.elementId}${item.name ? ` '${item.name}'` : ''} of case ${instance.id}${path ? ` (scope ${path})` : ''}` : `case ${instance.id}`;
    const names = plain(DataHandler.visible(base, path)) ?? {};
    result.names = Object.keys(names);
    // the step as a model's script has it, `this` (`item` kept for older scripts): its fields, its data (the working copy)
    const itemSeen = item ? { id: item.id, elementId: item.elementId, name: item.name, type: item.type, status: item.status,
        assignee: item.assignee ?? null, candidateGroups: item.candidateGroups ?? [], candidateUsers: item.candidateUsers ?? [],
        dueDate: item.dueDate ?? null, followUpDate: item.followUpDate ?? null, priority: item.priority ?? null,
        startedAt: item.startedAt ?? null, endedAt: item.endedAt ?? null, userName: item.userName ?? null, itemKey: item.itemKey ?? null,
        vars: plain(item.vars) ?? {}, input: plain(item.input) ?? {}, output: plain(item.output) ?? {}, data: names } : null;
    const instanceSeen = instance ? { id: instance.id, name: instance.name, status: instance.status, data: base } : null;

    try {
        if (language === 'feel') {
            if (kind === 'script') throw new Error('FEEL has expressions, not scripts: use JavaScript for a script');
            const context = { ...names, data: names, item: itemSeen, this: itemSeen, instance: instanceSeen,
                input: itemSeen?.input ?? {}, output: itemSeen?.output ?? {}, appServices: {} };
            const { value } = feelEvaluate(scriptOf(feel.trim()), context);
            result.value = plain(value instanceof Promise ? null : value ?? null);
        }
        else {
            const body = kind === 'script' ? text : `return (${scriptOf(text)});`;
            const before = plain(names);
            const { result: value, back, calls } = await runSandboxed(
                { data: names, item: itemSeen, instance: instanceSeen, input: itemSeen?.input ?? {}, output: itemSeen?.output ?? {} },
                body, { name: 'playground', timeLimit: request.timeLimit ?? 500, self: 'item ?? instance', returned: '{ data }',
                    // feedback: what it says, shown in order (alert and debug are log here: nothing waits for a click)
                    // `this.data` is `data` (one working copy, as in the engine), this.input and this.output the same
                    prelude: 'var log = console.log, alert = console.log, debug = console.log; if (item) { item.data = data; item.input = input; item.output = output; }', log: line => { if (result.logs.length < 200) result.logs.push(String(line).slice(0, 2000)); } });
            result.value = plain(value);
            result.servicesNotCalled = [...new Set(calls)];
            const after = back?.data ?? {};
            for (const name of new Set([...Object.keys(before), ...Object.keys(after)]))
                if (!same(before[name], after[name]))
                    result.changes.push({ name, before: before[name], after: after[name] });
            if (result.changes.length) {
                // the data with the changes (an expression may change it too: data.x = 1), at the scope they were made in (the step's, or the top)
                const out = plain(base) ?? {};
                const scope = path ? DataHandler.getAndCreateData(out, path) : out;
                for (const c of result.changes) { if (c.after === undefined) delete scope[c.name]; else scope[c.name] = c.after; }
                result.data = out;
            }
        }
        result.ok = true;
    }
    catch (error) {
        result.error = String(error?.message ?? error);
    }
    return done();
}
