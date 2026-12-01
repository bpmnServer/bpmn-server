// Who a user task goes to and who may start a process, as bpmn-server reads them (Tasks.ts setAssignVal,
// Events.ts): a value starting with $ is an expression, # runs JavaScript, a comma-separated value is a list.
import { Group } from '@bpmn-io/properties-panel';
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { attributeEntry } from '../../properties/AttributeEntry.jsx';
import { policyEntries, kindPolicyEntries } from './PolicyEntries.jsx';
import { policiesEntries, namesOld } from './PoliciesEntry.jsx';

const VALUE_HELP = 'A name, a comma-separated list, or an expression such as $data.manager';
const DATE_HELP = 'An ISO date (2026-06-26T09:54:00) or an expression such as $data.dueDate';

export function UserAssignmentGroup(element, translate) {
    if (!is(element, 'bpmn:UserTask'))
        return null;
    const entry = (name, label, description) =>
        attributeEntry(element, { id: `assignment-${name}`, attribute: `camunda:${name}`, label, description });
    return {
        id: 'BpmnServer__UserAssignment',
        label: translate('User assignment'),
        component: Group,
        entries: [
            entry('assignee', 'Assignee', 'A user name or an expression such as $data.requester'),
            entry('candidateUsers', 'Candidate users', VALUE_HELP),
            entry('candidateGroups', 'Candidate groups', VALUE_HELP),
            // its policies (owf:policy): one kind since 3.8; a decision table of before only where the model still names one
            ...policiesEntries(element),
            ...(namesOld(element, 'owf:assignmentPolicy') ? policyEntries(element) : []),
            // an actor: the name for the user who completes it (docs/design/expressions.md)
            attributeEntry(element, { id: 'assignment-actor', attribute: 'owf:actor', label: 'Actor',
                description: 'The name for the user who completes it (approver): actors.approver in rules, conditions and scripts' }),
            ...(namesOld(element, 'owf:securityPolicy') ? kindPolicyEntries(element, { kind: 'security', attribute: 'owf:securityPolicy', idPrefix: 'assignment-security-policy',
                label: 'Security policy (before 3.8)', suggestion: 'TaskAccess',
                description: "A decision table of security/: who may claim, complete and assign it. A policy's allow and deny rules do this now" }) : []),
            ...(namesOld(element, 'owf:notificationPolicy') ? kindPolicyEntries(element, { kind: 'notification', attribute: 'owf:notificationPolicy', idPrefix: 'assignment-notification-policy',
                label: 'Notification policy (before 3.8)', suggestion: 'TaskNotices',
                description: "A decision table of notification/. A policy's tell and remind do this now" }) : []),
            entry('dueDate', 'Due date', DATE_HELP),
            entry('followUpDate', 'Follow up date', DATE_HELP),
            entry('priority', 'Priority', 'A number or an expression such as $data.priority')
        ]
    };
}

/**
 * A process's policies (owf:policy, docs/design/work-rules-syntax.md): for every task of it, its case's events and who may
 * see its cases. On the process, or on a pool: its process's. A decision table of before 3.8 (security/, notification/)
 * only where the model still names one.
 */
export function ProcessPoliciesGroup(element, translate) {
    const bo = getBusinessObject(element);
    if (!is(bo, 'bpmn:Process') && !(is(bo, 'bpmn:Participant') && bo.get('processRef')))
        return null;
    return {
        id: 'BpmnServer__ProcessPolicies',
        label: translate('Policies'),
        component: Group,
        entries: [
            ...policiesEntries(element),
            ...(namesOld(element, 'owf:securityPolicy') ? kindPolicyEntries(element, { kind: 'security', attribute: 'owf:securityPolicy', idPrefix: 'process-security-policy',
                label: 'Security policy (before 3.8)', suggestion: 'Cases',
                description: "A decision table of security/: who sees its instances, which of their data, what they may do. A policy's see rules do this now" }) : []),
            ...(namesOld(element, 'owf:notificationPolicy') ? kindPolicyEntries(element, { kind: 'notification', attribute: 'owf:notificationPolicy', idPrefix: 'process-notification-policy',
                label: 'Notification policy (before 3.8)', suggestion: 'Notices',
                description: "A decision table of notification/. A policy's tell and remind do this now" }) : []),
        ]
    };
}

export function StartAssignmentGroup(element, translate) {
    if (!is(element, 'bpmn:StartEvent'))
        return null;
    const entry = (name, label) =>
        attributeEntry(element, { id: `start-${name}`, attribute: `camunda:${name}`, label, description: VALUE_HELP });
    return {
        id: 'BpmnServer__StartAssignment',
        label: translate('Who can start'),
        component: Group,
        entries: [
            entry('candidateUsers', 'Candidate users'),
            entry('candidateGroups', 'Candidate groups'),
            // an actor: the name for the user who starts the process here (docs/design/expressions.md)
            attributeEntry(element, { id: 'start-actor', attribute: 'owf:actor', label: 'Actor',
                description: 'The name for the user who starts the process here (requester): actors.requester in rules, conditions and scripts' })
        ]
    };
}
