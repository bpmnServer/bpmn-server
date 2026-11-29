/**
 * An element's documentation as the three things it says (docs/docs/documentation.md): what it is (general documentation),
 * what to do before (Instructions) and what happened after (Confirmation). Read from the one `bpmn:documentation` the
 * model already has, written in Markdown, the two reserved headings `## Instructions` and `## Confirmation` starting
 * the last two. Nothing is stored: this is derived from the model every time, and a model with plain documentation is
 * read as it always was (all of it general). It depends on the data paths only, not on any add-on.
 *
 *     Review vacation requests according to the policy.
 *     ## Instructions
 *     Review the request of **${data.employeeName}**.
 *     ## Confirmation
 *     Your decision was recorded as **${data.decision}**.
 *
 * Instructions and Confirmation may hold `${path}` placeholders, read from the data the person may see (own fields only,
 * the same safe paths a label reads): `data.…`, `assignee`, `completedBy`. A value that is not there is left out.
 */
import { pathProblem, pathValue, valueText } from './DataPaths.js';

/** What a documentation says, each part when it has one. A derived view of the model's documentation, not a model. */
export interface DocumentationSections {
    documentation?: string;
    instructions?: string;
    confirmation?: string;
}

/** What a placeholder may start with: the case's data, who the task is given to, who completed it. */
export const DOCUMENTATION_ROOTS = ['data', 'assignee', 'completedBy'] as const;

/** What a placeholder is filled in from. Only these are read. */
export interface DocumentationScope {
    data?: Record<string, any>;
    assignee?: string | null;
    completedBy?: string | null;
}

/** The elements that have instructions and a confirmation; the others (and a process) have documentation only. */
const GUIDED = new Set(['bpmn:StartEvent', 'bpmn:UserTask']);
export const hasGuidance = (type: string | undefined): boolean => GUIDED.has(String(type ?? ''));

const RESERVED = /^ {0,3}##[ \t]+(instructions|confirmation)[ \t]*#*[ \t]*$/i;
const FENCE = /^ {0,3}(```|~~~)/;
const PLACEHOLDER = /\$\{([^}]*)\}/g;

/** The text of an element's documentation (a model element's `documentation`, one or several), or ''. */
export function documentationText(def: any): string {
    return (def?.documentation ?? []).map(d => d?.text).filter(Boolean).join('\n').replace(/\r\n?/g, '\n').trim();
}

interface Found { sections: Record<'documentation' | 'instructions' | 'confirmation', string[]>; repeated: string[]; }

function split(text: string): Found {
    const sections = { documentation: [] as string[], instructions: [] as string[], confirmation: [] as string[] };
    const seen = new Set<string>();
    const repeated: string[] = [];
    let current: keyof typeof sections = 'documentation';
    let fenced = false;
    for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
        if (FENCE.test(line)) fenced = !fenced;
        const heading = fenced ? null : RESERVED.exec(line);
        if (heading) {
            current = heading[1].toLowerCase() as 'instructions' | 'confirmation';
            if (seen.has(current)) repeated.push(current);
            seen.add(current);
            continue;
        }
        sections[current].push(line);
    }
    return { sections, repeated };
}

/**
 * A documentation's parts. Text before the first reserved heading is the general documentation; each reserved heading's
 * runs to the next one. A heading of any other kind stays in the part it is in; a reserved heading in a code fence is code.
 * A part with nothing in it is left out.
 */
export function parseDocumentation(text: string): DocumentationSections {
    const { sections } = split(text);
    const out: DocumentationSections = {};
    for (const key of ['documentation', 'instructions', 'confirmation'] as const) {
        const value = sections[key].join('\n').trim();
        if (value) out[key] = value;
    }
    return out;
}

/**
 * An element's parts, by what it is: a process or an element other than a start event and a user task has its
 * documentation only (a reserved heading there is just text of it, as it always was).
 */
export function documentationOf(def: any, type?: string): DocumentationSections {
    const text = documentationText(def);
    if (!hasGuidance(type)) return text ? { documentation: text } : {};
    return parseDocumentation(text);
}

/** The placeholders of a text: what is inside each `${ }`, trimmed. */
export function placeholdersOf(text: string): string[] {
    return [...String(text ?? '').matchAll(PLACEHOLDER)].map(m => m[1].trim());
}

/** What is wrong with a documentation: a placeholder that is no data path, or starts with what is not read; a part written twice. */
export interface DocumentationProblem { severity: 'error' | 'warning'; code: string; message: string; }

export function documentationProblems(text: string, type?: string): DocumentationProblem[] {
    const problems: DocumentationProblem[] = [];
    const { sections, repeated } = split(text);
    const guided = hasGuidance(type);
    if (!guided && (/^ {0,3}##[ \t]+(instructions|confirmation)\b/im.test(text ?? '')))
        problems.push({ severity: 'warning', code: 'documentation-section-ignored',
            message: 'Instructions and Confirmation are read for a start event and a user task only: here they are part of the documentation.' });
    if (!guided) return problems;
    for (const name of new Set(repeated))
        problems.push({ severity: 'warning', code: 'documentation-section-twice', message: `'## ${name[0].toUpperCase()}${name.slice(1)}' is written more than once: they are read as one.` });
    for (const key of ['instructions', 'confirmation'] as const)
        for (const path of placeholdersOf(sections[key].join('\n'))) {
            const problem = pathProblem(path);
            if (problem) problems.push({ severity: 'error', code: 'documentation-placeholder', message: `${key[0].toUpperCase()}${key.slice(1)}: \${${path}}: ${problem}.` });
            else if (!(DOCUMENTATION_ROOTS as readonly string[]).includes(path.split('.')[0]))
                problems.push({ severity: 'error', code: 'documentation-placeholder',
                    message: `${key[0].toUpperCase()}${key.slice(1)}: \${${path}} starts with '${path.split('.')[0]}': a placeholder reads ${DOCUMENTATION_ROOTS.join(', ')}.` });
        }
    return problems;
}

/**
 * A text with its placeholders filled in from `scope`, the Markdown around them as it is. A value that is missing (not
 * there, null, empty) or a placeholder that is not a safe path is left out; never `undefined`, never the placeholder.
 * Values go in as text: a host that shows Markdown as HTML escapes them as it does any text it did not write.
 */
export function fillDocumentation(text: string, scope: DocumentationScope = {}): string {
    const read: Record<string, unknown> = { data: scope.data ?? {}, assignee: scope.assignee ?? undefined, completedBy: scope.completedBy ?? undefined };
    return String(text ?? '').replace(PLACEHOLDER, (_all, inside: string) => {
        const path = inside.trim();
        if (pathProblem(path) || !(DOCUMENTATION_ROOTS as readonly string[]).includes(path.split('.')[0])) return '';
        return valueText(pathValue(read, path)).replace(/\r?\n/g, ' ');
    });
}
