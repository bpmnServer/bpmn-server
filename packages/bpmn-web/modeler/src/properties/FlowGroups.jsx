// Conditions, loops, forms, decisions and called processes as bpmn-server reads them:
//   a sequence flow's condition is a JavaScript expression (ScriptHandler.evaluateExpression; a leading $ is
//   optional), or FEEL when its language says so, a multi-instance loop runs once per entry of camunda:collection (engine/Loop.ts), a user task's
//   form is camunda:formKey plus its form fields, a business rule task evaluates the decision camunda:decisionRef
//   names (DMNEngine; its result saved by camunda:resultVariable, shaped by camunda:mapDecisionResult) and a call
//   activity starts the saved model named by calledElement.
import { Group, ListGroup, SelectEntry, TextAreaEntry, TextFieldEntry, isSelectEntryEdited, isTextAreaEntryEdited, isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { attributeEntry } from './AttributeEntry.jsx';
import { addExtensionElement } from './extensions.js';
import { codeEntry } from './code/CodeEntry.jsx';

// an event-based gateway too: the engine evaluates the conditions on its flows

/**
 * The language picked for a flow that has no condition yet: there is nowhere in the model to keep it until the
 * condition is written, so it waits here, and the condition is made in it.
 */
const pendingLanguage = new WeakMap();

/** A condition's language: JavaScript (no language attribute) or FEEL; another the model says is shown as it is. */
function ConditionLanguageField({ element, id }) {
    const commandStack = useService('commandStack');
    const eventBus = useService('eventBus');
    const translate = useService('translate');
    const bo = getBusinessObject(element);
    const said = () => String(bo.get('conditionExpression')?.get('language') ?? pendingLanguage.get(bo) ?? '');
    const value = () => /feel/i.test(said()) ? 'FEEL' : !said() || /^(javascript|js)$/i.test(said()) ? 'JavaScript' : said();
    return <SelectEntry
        element={element}
        id={id}
        label={translate('Language')}
        description={translate(value() === 'FEEL'
            ? "FEEL: names are the data's values (days > 5, status = \"new\")"
            : 'JavaScript: data.days > 5, or a leading $ for an expression')}
        getValue={value}
        setValue={choice => {
            const language = choice === 'FEEL' ? 'FEEL' : choice === 'JavaScript' ? undefined : choice;
            const condition = bo.get('conditionExpression');
            if (condition)
                return commandStack.execute('element.updateModdleProperties', { element, moddleElement: condition, properties: { language } });
            // no condition yet: kept for when it is written; the panel redrawn, so the field below follows the language
            if (language) pendingLanguage.set(bo, language); else pendingLanguage.delete(bo);
            eventBus.fire('elements.changed', { elements: [element] });
        }}
        getOptions={() => [
            { value: 'JavaScript', label: translate('JavaScript (default)') },
            { value: 'FEEL', label: 'FEEL' },
            ...(['JavaScript', 'FEEL'].includes(value()) ? [] : [{ value: value(), label: value() }]),
        ]}
    />;
}


/** The field camunda:variableName names: the condition is checked again only when that field of the data changes. */
function VariableNameField({ element, id, definition }) {
    const commandStack = useService('commandStack');
    const debounce = useService('debounceInput');
    const translate = useService('translate');
    return <TextFieldEntry
        element={element}
        id={id}
        label={translate('Checked when this field changes')}
        description={translate('A field of the case\'s data (camunda:variableName); empty: checked whenever the data changes')}
        debounce={debounce}
        getValue={() => definition.get('camunda:variableName') || ''}
        setValue={value => commandStack.execute('element.updateModdleProperties', { element, moddleElement: definition, properties: { 'camunda:variableName': value || undefined } })}
    />;
}

/** A conditional event's condition, and the field that narrows when it is checked (bpmn-server's conditional events). */
function EventConditionGroup(element, definition, translate) {
    const setCondition = (value, { commandStack, bpmnFactory }) => {
        const condition = definition.get('condition');
        if (value && condition)
            return commandStack.execute('element.updateModdleProperties', { element, moddleElement: condition, properties: { body: value } });
        let created;
        if (value) {
            created = bpmnFactory.create('bpmn:FormalExpression', { body: value });
            created.$parent = definition;
        }
        commandStack.execute('element.updateModdleProperties', { element, moddleElement: definition, properties: { condition: created } });
    };
    return {
        id: 'BpmnServer__Condition',
        label: translate('Condition'),
        component: Group,
        shouldOpen: Boolean(definition.get('condition')),
        entries: [codeEntry(element, {
            id: 'eventCondition', label: 'Condition', mode: 'expression', rows: 2,
            description: 'The event fires when this becomes true, checked as the case\'s data changes',
            getValue: () => definition.get('condition')?.get('body') || '',
            setValue: setCondition
        }),
        { id: 'eventConditionVariable', element, definition, component: VariableNameField, isEdited: isTextFieldEntryEdited }]
    };
}

export function ConditionGroup(element, translate) {
    const bo = getBusinessObject(element);
    const conditional = (bo.get('eventDefinitions') || []).find(definition => is(definition, 'bpmn:ConditionalEventDefinition'));
    if (conditional)
        return EventConditionGroup(element, conditional, translate);
    if (!is(element, 'bpmn:SequenceFlow'))
        return null;
    // every flow has the field: the engine evaluates a condition wherever the flow starts
    const condition = bo.get('conditionExpression');
    // the field follows the condition's language: FEEL is not JavaScript, and next(...) may be statements
    const language = String(condition?.get('language') ?? pendingLanguage.get(bo) ?? '');
    const feel = /feel/i.test(language);
    const statements = /javascript|^js$/i.test(language) && /(^|[^.\w$])next\s*\(/.test(condition?.get('body') ?? '');
    // the default flow is taken when no other condition holds, whatever it says
    const isDefault = element.source && getBusinessObject(element.source).default === bo;
    return {
        id: 'BpmnServer__Condition',
        label: translate('Condition'),
        component: Group,
        shouldOpen: true,     // what decides whether the flow is taken is not left folded away
        entries: [
            // the language first: FEEL can be picked before the condition is written
            // the language is a value of its own only when it is not the default (JavaScript): a flow with no
            // condition keeps its group shown as empty
            { id: 'conditionLanguage', element, component: ConditionLanguageField, isEdited: node => isSelectEntryEdited(node) && node.value !== 'JavaScript' },
            codeEntry(element, {
                id: 'conditionExpression', label: 'Condition', mode: feel ? 'feel' : statements ? 'script' : 'expression', rows: 2,
                description: isDefault
                    ? 'This is the default flow: it is taken when no other flow\'s condition holds, so a condition here is not used'
                    : feel
                    ? 'A FEEL expression, e.g. days > 5 (the data\'s values by name); the flow is taken when it is true'
                    : /^\s*=(?!=)/.test(condition?.get('body') ?? '')
                    ? 'Starts with =: read as FEEL (Camunda 8\'s way), e.g. =days > 5; the flow is taken when it is true'
                    : 'A JavaScript expression, e.g. data.days > 5; the flow is taken when it is true (=days > 5: FEEL, as in Camunda 8)',
                getValue: () => bo.get('conditionExpression')?.get('body') || '',
                setValue: (value, { commandStack, bpmnFactory }) => {
                    const condition = bo.get('conditionExpression');
                    if (!value)
                        commandStack.execute('element.updateModdleProperties', { element, moddleElement: bo, properties: { conditionExpression: undefined } });
                    else if (condition)
                        commandStack.execute('element.updateModdleProperties', { element, moddleElement: condition, properties: { body: value } });
                    else {
                        // in the language picked before it was written, if one was
                        const created = bpmnFactory.create('bpmn:FormalExpression', { body: value, ...(pendingLanguage.has(bo) ? { language: pendingLanguage.get(bo) } : {}) });
                        pendingLanguage.delete(bo);
                        created.$parent = bo;
                        commandStack.execute('element.updateModdleProperties', { element, moddleElement: bo, properties: { conditionExpression: created } });
                    }
                }
            })
        ]
    };
}


/** A loop setting bpmn-server ignores, shown when a model has it so it can be read and cleared. */
function UnusedLoopField({ element, id, property, label, expression }) {
    const commandStack = useService('commandStack');
    const bpmnFactory = useService('bpmnFactory');
    const debounce = useService('debounceInput');
    const translate = useService('translate');
    const loop = getBusinessObject(element).get('loopCharacteristics');
    const value = () => {
        const v = loop.get(property);
        return (expression ? v?.get('body') : v) || '';
    };
    const setValue = text => {
        const current = loop.get(property);
        if (expression && text && current) {
            commandStack.execute('element.updateModdleProperties', { element, moddleElement: current, properties: { body: text } });
            return;
        }
        let next = text || undefined;
        if (expression && text) {
            next = bpmnFactory.create('bpmn:FormalExpression', { body: text });
            next.$parent = loop;
        }
        commandStack.execute('element.updateModdleProperties', { element, moddleElement: loop, properties: { [property]: next } });
    };
    return <TextFieldEntry
        element={element}
        id={id}
        label={translate(label)}
        description={translate('Not used by bpmn-server, which loops over the collection; clear it')}
        debounce={debounce}
        getValue={value}
        setValue={setValue}
    />;
}

const UNUSED_LOOP = [
    ['loopCardinality', 'Loop cardinality', true],
    ['completionCondition', 'Completion condition', true],
    ['camunda:elementVariable', 'Element variable', false]
];

export function MultiInstanceGroup(element, translate) {
    const loop = getBusinessObject(element).get('loopCharacteristics');
    if (!is(loop, 'bpmn:MultiInstanceLoopCharacteristics'))
        return null;
    return {
        id: 'multiInstance',    // bpmn-js's id: shown on a task made from a template too
        label: translate('Multi-instance'),
        component: Group,
        entries: [
            codeEntry(element, {
                id: 'multiInstance-collection', label: 'Collection', mode: 'expression', rows: 1,
                description: 'An expression giving the list to run once per entry, e.g. $data.approvers, or a number of times',
                getValue: () => loop.get('camunda:collection') || '',
                setValue: (value, { commandStack }) => commandStack.execute('element.updateModdleProperties',
                    { element, moddleElement: loop, properties: { 'camunda:collection': value || undefined } })
            }),
            ...UNUSED_LOOP.filter(([property]) => loop.get(property)).map(([property, label, expression]) => ({
                id: `multiInstance-${property.replace(':', '-')}`, element, property, label, expression,
                component: UnusedLoopField, isEdited: isTextFieldEntryEdited
            }))
        ]
    };
}

export function FormGroup(element, translate) {
    if (!is(element, 'bpmn:UserTask') && !is(element, 'bpmn:StartEvent'))
        return null;
    return {
        id: 'BpmnServer__Form',
        label: translate('Form'),
        component: Group,
        entries: [attributeEntry(element, {
            id: 'formKey', attribute: 'camunda:formKey', label: 'Form key',
            description: 'A form your application shows for this task; without one, the form fields below are shown'
        })]
    };
}

/**
 * Form fields for a task or start event that has none yet: Camunda's list (CamundaPlatform__FormData) shows
 * only once the element has camunda:formData, so this one starts it with a first field.
 */
export function NewFormFieldsGroup(element, injector) {
    const bo = getBusinessObject(element);
    const formData = (bo.get('extensionElements')?.get('values') || []).find(value => is(value, 'camunda:FormData'));
    if (formData || !(is(element, 'bpmn:UserTask') || is(element, 'bpmn:StartEvent') && !is(element.parent, 'bpmn:SubProcess')))
        return null;
    const bpmnFactory = injector.get('bpmnFactory');
    const commandStack = injector.get('commandStack');
    const add = event => {
        event.stopPropagation();
        const field = bpmnFactory.create('camunda:FormField', { id: 'field1', label: '', type: 'string' });
        const created = bpmnFactory.create('camunda:FormData', { fields: [field] });
        field.$parent = created;
        addExtensionElement(element, bo, created, bpmnFactory, commandStack);
    };
    return { id: 'BpmnServer__NewFormFields', label: injector.get('translate')('Form fields'), component: ListGroup, items: [], add };
}

/** Re-render when the decision files have been read (again). */
function useDecisions() {
    const decisions = useService('decisions');
    const eventBus = useService('eventBus');
    const [, setVersion] = useState(0);
    useEffect(() => {
        const changed = () => setVersion(v => v + 1);
        eventBus.on('decisions.changed', changed);
        return () => eventBus.off('decisions.changed', changed);
    }, [eventBus]);
    return decisions;
}

function DecisionRefField({ element, id }) {
    const modeling = useService('modeling');
    const translate = useService('translate');
    const decisions = useDecisions();
    const bo = getBusinessObject(element);
    const getValue = () => bo.get('camunda:decisionRef') || '';
    return <SelectEntry
        element={element}
        id={id}
        label={translate('Decision')}
        description={translate('A decision file of the models folder (<name>.dmn.xml), or a decision id in one')}
        getValue={getValue}
        setValue={value => modeling.updateProperties(element, { 'camunda:decisionRef': value || undefined })}
        getOptions={() => {
            const choices = decisions.choices();
            const current = getValue();
            // the current value as written, when it is not one of the choices: a decision id, or a name not found
            const found = decisions.find(current);
            const own = current && !choices.some(c => c.value === current)
                ? [{ value: current, label: found ? `${current} (${found.decision?.name || current}, in ${found.file.name})` : `${current} (${decisions.loaded ? 'not found' : 'reading…'})` }]
                : [];
            return [{ value: '', label: translate('<none>') }, ...own, ...choices];
        }}
    />;
}

/** What the named decision reads and gives, and a link to it in the decision editor. */
function DecisionSummary({ element, id }) {
    const decisions = useDecisions();
    const modeling = useService('modeling');
    const ref = getBusinessObject(element).get('camunda:decisionRef') || '';
    const found = decisions.find(ref);
    const open = name => window.open(`/model/decision/${encodeURIComponent(name)}`, 'decision-' + name);
    const create = () => {
        const name = (window.prompt('Name of the new decision file (<name>.dmn.xml):', ref || slug(getBusinessObject(element).get('name'))) || '').trim();
        if (!name)
            return;
        if (name !== ref)
            modeling.updateProperties(element, { 'camunda:decisionRef': name });
        open(name);
    };
    let text;
    if (found?.decision?.table) {
        const t = found.decision.table;
        text = `${t.hitPolicy}${t.aggregation ? ' ' + t.aggregation : ''}, ${t.rules.length} rules. Reads ${t.inputs.map(i => i.expression).join(', ') || 'nothing'}; gives ${t.outputs.map(o => o.name).join(', ') || 'nothing'}.`;
    } else if (found?.decision?.literal) {
        text = `An expression; gives ${found.decision.literal.variable}.`;
    } else if (found?.file?.error) {
        text = `${found.file.file} can not be read: ${found.file.error}`;
    } else if (ref && decisions.loaded) {
        text = `No decision file ${ref}.dmn.xml and no decision with that id.`;
    }
    return <div class="bio-properties-panel-entry bpmn-server-decision-summary" data-entry-id={id}>
        {text && <div class="bio-properties-panel-description">{text}</div>}
        <div class="bpmn-server-decision-actions">
            {found && <button type="button" class="bio-properties-panel-add-entry-label" onClick={() => open(found.file.name)}>Open {found.file.file}</button>}
            {!found && <button type="button" class="bio-properties-panel-add-entry-label" onClick={create}>{ref && decisions.loaded ? `Create ${ref}.dmn.xml` : 'New decision table'}</button>}
        </div>
    </div>;
}

const slug = name => (name || 'decision').trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'decision';

const RESULT_MAPPINGS = [
    ['', 'As the table gives it'],
    ['singleEntry', 'singleEntry: the one output of the one rule'],
    ['singleResult', 'singleResult: the outputs of the one rule'],
    ['collectEntries', 'collectEntries: the first output of each rule'],
    ['resultList', 'resultList: the outputs of each rule']
];

function ResultMappingField({ element, id }) {
    const modeling = useService('modeling');
    const translate = useService('translate');
    const bo = getBusinessObject(element);
    return <SelectEntry
        element={element}
        id={id}
        label={translate('Result mapping')}
        description={translate('As the table gives it: one rule\'s outputs { name: value } (or null) for a single-hit policy, a list for COLLECT and RULE ORDER')}
        getValue={() => bo.get('camunda:mapDecisionResult') || ''}
        setValue={value => modeling.updateProperties(element, { 'camunda:mapDecisionResult': value || undefined })}
        getOptions={() => RESULT_MAPPINGS.map(([value, label]) => ({ value, label }))}
    />;
}

export function DecisionGroup(element, translate) {
    if (!is(element, 'bpmn:BusinessRuleTask'))
        return null;
    return {
        id: 'BpmnServer__Decision',
        label: translate('Decision'),
        component: Group,
        entries: [
            { id: 'decisionRef', element, component: DecisionRefField, isEdited: isSelectEntryEdited },
            { id: 'decision-summary', element, component: DecisionSummary },
            attributeEntry(element, {
                id: 'decision-resultVariable', attribute: 'camunda:resultVariable', label: 'Result variable',
                description: 'The data field the result is saved in (data.<name>); or save parts of it with output parameters'
            }),
            { id: 'decision-mapDecisionResult', element, component: ResultMappingField, isEdited: isSelectEntryEdited }
        ]
    };
}

export function CalledProcessGroup(element, translate) {
    if (!is(element, 'bpmn:CallActivity'))
        return null;
    return {
        id: 'BpmnServer__CalledProcess',
        label: translate('Called process'),
        component: Group,
        entries: [attributeEntry(element, {
            id: 'calledElement', attribute: 'calledElement', label: 'Process',
            description: 'The name of the saved model this task starts and waits for'
        })]
    };
}
