/*
 * The flows of the models' `.feature` files (Gherkin), as steps a browser can replay (docs/docs/e2e.md). The same scenarios
 * `npm test` runs in the engine: a step is read, and mapped to what a person does in the application's pages; a step that
 * has no such mapping is not guessed at: the scenario is reported as not run.
 */
import { AstBuilder, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { IdGenerator } from '@cucumber/messages';

export interface FeatureStep { text: string; table: [string, string][]; line: number }
export interface FeatureScenario { feature: string; name: string; tags: string[]; steps: FeatureStep[] }

/** The scenarios of one `.feature` file (a Background's steps come first in each), with each step's two-column table. */
export function parseFeature(source: string, feature: string): FeatureScenario[] {
    const document: any = new Parser(new AstBuilder(IdGenerator.uuid()), new GherkinClassicTokenMatcher()).parse(source);
    const steps = (list: any[]): FeatureStep[] => (list ?? []).map(s => ({
        text: String(s.text).trim(),
        line: s.location?.line ?? 0,
        table: (s.dataTable?.rows ?? []).map(r => [String(r.cells[0]?.value ?? ''), String(r.cells[1]?.value ?? '')] as [string, string]),
    }));
    const children: any[] = document.feature?.children ?? [];
    const background = steps(children.find(c => c.background)?.background?.steps ?? []);
    const found: FeatureScenario[] = [];
    const add = (scenario: any) => found.push({ feature, name: scenario.name, tags: (scenario.tags ?? []).map(t => t.name), steps: [...background, ...steps(scenario.steps)] });
    for (const child of children) {
        if (child.scenario) add(child.scenario);
        for (const inner of child.rule?.children ?? []) if (inner.scenario) add(inner.scenario);
    }
    return found;
}

export type Action =
    | { kind: 'login'; user: string; role?: string }
    | { kind: 'start'; process: string; alias: string }
    | { kind: 'invoke'; element: string; alias: string; refused: boolean }
    | { kind: 'check'; alias: string; check: Check }
    | { kind: 'ignored'; why: string };

export type Check =
    | { type: 'status'; expected: any }
    | { type: 'data'; path: string; expected: any }
    | { type: 'passed'; element: string; times: number }
    | { type: 'count'; element: string; times: number }
    | { type: 'last'; element: string; field: 'status'; expected: any };

const NAME = '("[^"]+"|\\S+)';
const plain = (name: string) => name.replace(/^"|"$/g, '');
/** A value in a step: what it reads as in JSON ("end", 5, true), else the text itself. */
export function valueOf(text: string): any {
    const value = text.trim();
    try { return JSON.parse(value); } catch { return value; }
}

/** What a step means in the browser, or null when it has no mapping (the scenario is then not run). */
export function interpret(text: string): Action | null {
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^user:${NAME}\\s+@login(?:\\s+with role of ${NAME})?\\s*$`).exec(text))) return { kind: 'login', user: plain(m[1]), ...(m[2] ? { role: plain(m[2]) } : {}) };
    if ((m = new RegExp(`^@start process:${NAME}(?:\\s+as :(\\S+))?\\s*$`).exec(text))) return { kind: 'start', process: plain(m[1]), alias: m[2] ?? '' };
    if ((m = new RegExp(`^@invoke element:${NAME} in :(\\S+?)(\\s+is refused)?\\s*$`).exec(text))) return { kind: 'invoke', element: plain(m[1]), alias: m[2], refused: !!m[3] };
    if (/^@stub\b/.test(text)) return { kind: 'ignored', why: 'a stub belongs to the engine test: in the browser the real services answer' };
    if ((m = /^@check :(\S+)\s+(.+?)\s*$/.exec(text))) {
        const alias = m[1], what = m[2];
        let c: RegExpExecArray | null;
        if ((c = /^status is (.+)$/.exec(what))) return { kind: 'check', alias, check: { type: 'status', expected: valueOf(c[1]) } };
        if ((c = /^data\.(\S+) is (.+)$/.exec(what))) return { kind: 'check', alias, check: { type: 'data', path: c[1], expected: valueOf(c[2]) } };
        if ((c = new RegExp(`^passed element:${NAME} (\\d+) times?$`).exec(what))) return { kind: 'check', alias, check: { type: 'passed', element: plain(c[1]), times: Number(c[2]) } };
        if ((c = new RegExp(`^has (\\d+) items? of element:${NAME}$`).exec(what))) return { kind: 'check', alias, check: { type: 'count', element: plain(c[2]), times: Number(c[1]) } };
        if ((c = new RegExp(`^last element:${NAME} status is (.+)$`).exec(what))) return { kind: 'check', alias, check: { type: 'last', element: plain(c[1]), field: 'status', expected: valueOf(c[2]) } };
    }
    return null;
}

/** What a check finds in an instance as API v3 answers it ({ status, data, items: [{ elementId, status }] }): the answer, and the sentence for a failure. */
export function evaluate(check: Check, instance: any): { ok: boolean; found: any; says: string } {
    const items: any[] = instance?.items ?? [];
    const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b) || String(a) === String(b);
    switch (check.type) {
        case 'status': return { ok: same(instance?.status, check.expected), found: instance?.status, says: `status is ${JSON.stringify(check.expected)}` };
        case 'data': {
            const found = check.path.split('.').reduce((v, key) => (v == null ? undefined : v[key]), instance?.data);
            return { ok: same(found, check.expected), found, says: `data.${check.path} is ${JSON.stringify(check.expected)}` };
        }
        case 'passed': {
            const found = items.filter(i => i.elementId === check.element && i.status === 'end').length;
            return { ok: found === check.times, found, says: `${check.element} passed ${check.times} times` };
        }
        case 'count': {
            const found = items.filter(i => i.elementId === check.element).length;
            return { ok: found === check.times, found, says: `${check.times} items of ${check.element}` };
        }
        case 'last': {
            const last = [...items].reverse().find(i => i.elementId === check.element);
            return { ok: !!last && same(last[check.field], check.expected), found: last?.[check.field], says: `last ${check.element} ${check.field} is ${JSON.stringify(check.expected)}` };
        }
    }
}
