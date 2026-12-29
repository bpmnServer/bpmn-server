/**
 * The notification add-on: a process's or user task's notification policy (`owf:notificationPolicy`) says who is told
 * what when a task waits, a task is completed, or the instance ends (NotificationPolicy.ts). It plugs into the engine's
 * hooks (engine/AddOns.ts) and depends on nothing else of ours.
 */
import path from 'node:path';
import { DMNEngine } from 'bpmn-server';
import { DMNParser } from 'bpmn-server';
// part of the Policies add-on (../addon.json): its own manifest kept for what named it before 3.8
const manifest = {"name": "notification", "title": "Notifications", "brief": "Who is told what, as work starts and ends.", "description": "Who is told what as tasks start and end: notification policies, decision tables whose rules say whom and with what message; kept, and delivered by the application's notify or by email.", "docs": "add-ons/notification/", "attributes": ["owf:notificationPolicy"], "settings": [{"name": "NOTIFICATIONS", "label": "Delivery", "main": true}, {"name": "EMAIL", "label": "Email: off, log or send", "main": true}, {"name": "EMAIL_FROM", "label": "Sender", "main": true}, {"name": "SMTP_URL", "label": "Mail server and account", "main": true}, {"name": "SMTP_PASSWORD", "label": "Mail password", "main": true}, {"name": "EMAIL_LOG", "label": "Email log"}]};
import { registerPolicyBasics } from '../basics/index.js';
import type { IAddOnManifest } from 'bpmn-server';
import type { IAddOn, IAddOnModelCheck, IAddOnDecisionFile, IModelCheck } from 'bpmn-server';
import { notifyEvent, notificationHandler, notificationPolicyFile, notificationTemplateFile, NOTIFICATION_FOLDER, NOTIFICATION_TEMPLATES, NOTIFICATION_OUTPUTS } from './NotificationPolicy.js';
import { movePolicyFolder } from '../basics/folders.js';

export * from './NotificationPolicy.js';

const policyOf = (def): string | null => {
    const name = def?.$attrs?.['owf:notificationPolicy'];
    return typeof name == 'string' && name.trim() ? name.trim() : null;
};

/**
 * A process's or user task's notification policy: in policies/notification/, a readable decision whose outputs are
 * notify, template, channel; a template cell that is a name, a template file.
 */
async function checkPolicy(check: IAddOnModelCheck, policy: string, def) {
    const folder = check.folder;
    if (!folder) return;
    const file = notificationPolicyFile(folder, policy);
    if (!file) {
        check.add('error', 'notification-policy-not-found', `Notification policy '${policy}': there is no ${NOTIFICATION_FOLDER}/${policy}.dmn.xml.`, def);
        return;
    }
    let definitions;
    try { definitions = await DMNParser.loadFile(file); }
    catch (exc) {
        check.add('error', 'notification-policy-invalid', `Notification policy '${policy}': ${exc.message}`, def);
        return;
    }
    for (const issue of DMNParser.check(definitions))
        check.add('error', 'notification-policy-invalid', `Notification policy '${policy}': ${issue.message}`, def);
    const table = DMNEngine.topDecision(definitions)?.table;
    if (!table) return;
    const outputs: readonly string[] = NOTIFICATION_OUTPUTS;
    for (const output of table.outputs)
        if (!outputs.includes(output.name))
            check.add('warning', 'notification-policy-output', `Notification policy '${policy}': output '${output.name}' is not ${NOTIFICATION_OUTPUTS.join(', ')}; it is not used.`, def);
    const template = table.outputs.findIndex(o => o.name === 'template');
    if (template < 0) return;
    for (const [r, rule] of table.rules.entries()) {
        // a name ("approval-request"): a template file; a text with spaces or ${...} is the message itself
        const name = /^"([\w.-]+)"$/.exec((rule.outputEntries[template] ?? '').trim())?.[1];
        if (name && !notificationTemplateFile(folder, name))
            check.add('warning', 'notification-template-not-found', `Notification policy '${policy}', rule ${r + 1}: there is no template '${name}' (${NOTIFICATION_TEMPLATES}/${name}.md); the name itself would be the message.`, def);
    }
}

const modelCheck: IModelCheck = {
    name: 'notification',
    async verifyProcess(check, proc, def) {
        const policy = policyOf(def);
        if (policy) await checkPolicy(check, policy, def);
    },
    async verifyNode(check, node, def) {
        const policy = policyOf(def);
        if (policy) await checkPolicy(check, policy, def);
    },
    decisionFiles(definition, folder) {
        movePolicyFolder(folder, 'notification');
        const files: IAddOnDecisionFile[] = [];
        const add = (def) => {
            const policy = policyOf(def);
            const file = policy && notificationPolicyFile(folder, policy);
            if (file && !files.some(f => f.file === file)) files.push({ what: `notification policy ${policy}`, file, actors: false });
        };
        for (const proc of definition.processes.values()) add(proc.def || proc);
        for (const node of definition.nodes.values()) add(node.def);
        return files;
    },
};

/** The Notifications add-on's manifest (addon.json): what it reads of a model, its settings, its doc page. */
export const notificationManifest: IAddOnManifest = manifest as IAddOnManifest;

export const notificationAddOn: IAddOn = {
    name: manifest.name,

    register(server) {
        registerPolicyBasics(server);
        // notifications are kept in the case's outbox: this delivers them (the application's notify)
        server.registrations.addOutboxHandler?.('notification', notificationHandler);
        server.listener.subscribe({
            async onEvent({ type, context, details }) {
                // the engine's own execution: the event's context reads through to it, a template is evaluated against it
                const execution = context?.execution ?? context;
                const item = context?.item;
                const userTask = item?.node?.type === 'bpmn:UserTask';
                // the case started: its own start event done (its data and who started it known), not a sub-process's
                // nor an event sub-process's
                if (type === 'end' && item?.node?.type === 'bpmn:StartEvent' && item.token?.type === 'Primary' && !item.token.parentToken && !(details as any)?.cancel)
                    await notifyEvent(execution, 'started');
                // who works on it is decided: as it starts, or a person changed it (a claim, a reassignment)
                else if (type === 'assign' && userTask && (!(details as any)?.by || (details as any)?.changed)) await notifyEvent(execution, 'assigned', item);
                // completed, not cancelled: who completed it is its actor
                else if (type === 'end' && userTask && !(details as any)?.cancel) await notifyEvent(execution, 'completed', item);
                else if (type === 'process.end') await notifyEvent(execution, 'ended');
            },
        });
        server.registrations.addModelCheck(modelCheck);
        server.registrations.addDecisionLookup((ref, folder) => {
            const name = /^(.+)\.notification-policy$/.exec(ref)?.[1];
            return name ? { folder: path.join(folder, NOTIFICATION_FOLDER), name } : null;
        });
    },

};
