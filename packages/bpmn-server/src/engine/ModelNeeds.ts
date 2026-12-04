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
