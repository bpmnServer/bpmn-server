/**
 * Camunda 8's extensions (the `zeebe:` namespace, http://camunda.org/schema/zeebe/1.0), read as their Camunda 7
 * counterparts are, so a model made for Camunda 8 runs as written. OWF loads no descriptor for them: each is a generic
 * element of the extension elements, its attributes plain properties, its parts `$children`.
 *
 * - zeebe:assignmentDefinition: assignee, candidateGroups, candidateUsers
 * - zeebe:taskSchedule: dueDate, followUpDate
 * - zeebe:priorityDefinition: priority
 * - zeebe:ioMapping: zeebe:input and zeebe:output, each a source (FEEL, `=x`) and a target (elements/behaviours/IOBehaviour.ts)
 * - zeebe:taskDefinition: the job type, the service's name (Tasks.ts, jobType)
 * - zeebe:script: a script task's FEEL expression and its resultVariable (Tasks.ts, ScriptTask)
 */

/** The Camunda 8 element that holds each attribute of a task. */
const HOLDER: Record<string, string> = {
    assignee: 'assignmentDefinition', candidateGroups: 'assignmentDefinition', candidateUsers: 'assignmentDefinition',
    dueDate: 'taskSchedule', followUpDate: 'taskSchedule',
    priority: 'priorityDefinition',
};

/** An element's Camunda 8 extension of this local name (`assignmentDefinition`), or undefined. */
export function zeebeExtension(def: any, localName: string): any {
    const values: any[] = def?.extensionElements?.values ?? [];
    return values.find(v => new RegExp(`(^|:)${localName}$`).test(String(v?.$type ?? '')) && String(v.$type).startsWith('zeebe:'));
}

/** A task's attribute as Camunda 8 writes it (zeebe:assignmentDefinition candidateGroups="legal"), or undefined. */
export function camunda8Attribute(def: any, attr: string): string | undefined {
    const holder = HOLDER[attr] && zeebeExtension(def, HOLDER[attr]);
    const value = holder && (holder[attr] ?? holder.$attrs?.[attr]);
    return typeof value === 'string' && value.trim() ? value : undefined;
}
