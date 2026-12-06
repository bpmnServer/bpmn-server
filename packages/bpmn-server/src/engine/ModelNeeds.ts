/**
 * What a model needs from the application and the server around it, read from its source text (no engine run): the
 * connector operations it calls, the services it names, the groups its lanes and tasks are given to, and the form keys
 * its tasks and start events name. It is what the contract card shows for each model chosen to implement, and what it
 * checks against the contract (its APIs, roles and pages).
 */
export interface IModelNeeds {
    /** the connectors its tasks call, each with the operations (`<connector>/<operationId>`) */
    connectors: { id: string; operations: string[] }[];
    /** the application's services it calls (`appServices.<name>`, a delegate expression) */
    services: string[];
    /** the groups a lane or a task is given to (candidateGroups, a lane's name), not the expressions */
    groups: string[];
    /** the form keys named, `app:<page>` (the application's page by id) or an address */
    formKeys: string[];
}

const unique = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b));
const decode = (text: string) => text.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** What a catalog shows of a model, from its source text: its first process's name and documentation, its category, keywords. */
export interface IModelSummary {
    /** its name; none when it has only an id */
    processName: string | null;
    description: string;
    /** `owf:category` on the process (Finance, HR): one, or none */
    category: string | null;
    /** `owf:keywords` on the process: comma separated, each trimmed, none empty */
    keywords: string[];
}

/**
 * A model's summary for a catalog (no engine run): the first process's `name`, its own `documentation` (not an element's),
 * and OWF's `owf:category` and `owf:keywords` on it (docs/design/owf-namespace.md: OWF's attributes are `owf:`).
 */
export function modelSummary(source: string): IModelSummary {
    const text = String(source ?? '');
    const open = /<(?:[\w-]+:)?process\b([^>]*?)(\/?)>/.exec(text);
    const attrs = open?.[1] ?? '';
    const attr = (name: string) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`).exec(attrs); return m ? decode(m[1]).trim() : null; };
    let description = '';
    if (open && !open[2]) {
        // the process's own: its documentation comes before any of its elements
        const after = text.slice(open.index + open[0].length);
        const doc = /^\s*<(?:[\w-]+:)?documentation\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?documentation>/.exec(after);
        if (doc) description = decode(doc[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
    }
    const keywords = (attr('owf:keywords') ?? '').split(',').map(k => k.trim()).filter(Boolean);
    return { processName: attr('name') || null, description, category: attr('owf:category') || null, keywords: [...new Set(keywords)] };
}

/** The scenarios of a model's `.feature` file (Gherkin): the names after `Scenario:` or `Scenario Outline:`, in order. */
export function featureScenarios(source: string): string[] {
    return [...String(source ?? '').matchAll(/^[ \t]*Scenario(?: Outline)?:[ \t]*(.+?)[ \t]*$/gm)].map(m => m[1]);
}

export function modelNeeds(source: string): IModelNeeds {
    const text = String(source ?? '');
    const all = (pattern: RegExp) => [...text.matchAll(pattern)].map(m => decode(m[1]).trim()).filter(Boolean);
    const operations = all(/<camunda:connectorId>([^<]+)<\/camunda:connectorId>/g);
    const byConnector = new Map<string, string[]>();
    for (const ref of operations) {
        const id = ref.split('/')[0];
        byConnector.set(id, [...(byConnector.get(id) ?? []), ref]);
    }
    const expression = (v: string) => v.startsWith('$') || v.startsWith('#');
    const groups = [
        ...all(/camunda:candidateGroups="([^"]*)"/g).flatMap(v => v.split(',')),
        // Camunda 8's: <zeebe:assignmentDefinition candidateGroups="legal"/>
        ...all(/<zeebe:assignmentDefinition[^>]*candidateGroups="([^"=][^"]*)"/g).flatMap(v => v.split(',')),
        ...all(/<(?:bpmn2?:)?lane\b[^>]*\bname="([^"]*)"/g),
    ].map(g => g.trim()).filter(g => g && !expression(g));
    const services = [
        ...all(/camunda:delegateExpression="([^"]*)"/g).map(v => v.replace(/^\$\{|\}$/g, '').replace(/^appServices\./, '')),
        ...all(/appServices\.(\w+)/g),
    ].filter(s => /^\w+$/.test(s));
    return {
        connectors: [...byConnector.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, ops]) => ({ id, operations: unique(ops) })),
        services: unique(services),
        groups: unique(groups),
        formKeys: unique(all(/camunda:formKey="([^"]*)"/g)),
    };
}
