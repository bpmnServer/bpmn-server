// The descriptors the editor reads models with (docs/design/owf-namespace.md):
//  - camunda: Camunda 7's own, as bpmn-server models use it, plus camunda:candidateUsers and camunda:candidateGroups
//    on start events (who may start the process: Camunda defines them, on other elements);
//  - owf: OmniWorkflow's own attributes, which Camunda does not define. Four were written as camunda: before;
//    upgradeToOwf moves them when a model is opened, so the editor saves them as owf:.
import camunda from 'camunda-bpmn-moddle/resources/camunda.json';

// owf: is published at its namespace, as Camunda's descriptor is on npm (PUBLISHING.md, scripts/owf-schema.mjs): owf.json is
// the one copy, its descriptions the published page's
import owfDescriptor from './owf.json';

export const OWF_NAMESPACE = owfDescriptor.uri;

/** OWF's attributes once written as camunda: (engine: elements/owfAttributes.ts). */
export const LEGACY_CAMUNDA = ['assignmentPolicy', 'label', 'endLabel', 'exceptionsAsErrors'];

export const owf = owfDescriptor;

const camundaExtended = {
    ...camunda,
    types: [
        ...camunda.types,
        {
            name: 'AssignableStart',
            isAbstract: true,
            extends: ['bpmn:StartEvent'],
            properties: [
                { name: 'candidateUsers', isAttr: true, type: 'String' },
                { name: 'candidateGroups', isAttr: true, type: 'String' }
            ]
        }
    ]
};

/** The editor's and the viewers' moddle extensions. */
export const moddleExtensions = { camunda: camundaExtended, owf };

/**
 * A model's OWF attributes still under their old camunda: names, moved to owf: (a value already under owf: wins).
 * `definitions`: the model's root, as read. Returns how many it moved.
 */
export function upgradeToOwf(definitions) {
    let moved = 0;
    const seen = new Set();
    const visit = element => {
        if (!element || typeof element !== 'object' || seen.has(element)) return;
        seen.add(element);
        const attrs = element.$attrs;
        if (attrs && element.$type)
            for (const name of LEGACY_CAMUNDA) {
                const old = `camunda:${name}`;
                if (!(old in attrs)) continue;
                if (element.get(`owf:${name}`) === undefined) {
                    const value = attrs[old];
                    element.set(`owf:${name}`, name === 'exceptionsAsErrors' ? String(value) === 'true' : value);
                }
                delete attrs[old];
                moved++;
            }
        for (const key of ['rootElements', 'flowElements', 'participants'])
            (element.get?.(key) ?? []).forEach(visit);
    };
    visit(definitions);
    return moved;
}

export default camundaExtended;
