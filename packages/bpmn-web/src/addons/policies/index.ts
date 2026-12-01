/**
 * The Policies add-on (docs/design/work-rules-syntax.md): one kind of policy for how work is performed. A policy is
 * `policies/<Name>.rules` in the models folder, attached to a user task or a process (`owf:policy`): who does a task, by
 * when, who is told, what happens when it is late, and who may see and do what (allow, deny). Before 3.8 these were
 * three add-ons, each with its own decision tables (assignment, notification, security: `owf:assignmentPolicy`,
 * `owf:notificationPolicy`, `owf:securityPolicy`); those tables still work, as parts of this one. `assignment`,
 * `notification`, `security` and `rules` in app-config.json name it.
 */
import manifest from './addon.json' with { type: 'json' };
import type { IAddOn, IAddOnManifest } from 'bpmn-server';
import { assignmentAddOn } from './assignment/index.js';
import { notificationAddOn } from './notification/index.js';
import { securityAddOn } from './security/index.js';
import { rulesAddOn } from './rules/index.js';

export * from './assignment/index.js';
export * from './notification/index.js';
export * from './security/index.js';
export * from './rules/index.js';
export * from './basics/actors.js';
export { registerPolicyBasics } from './basics/index.js';
export { movePolicyFolder, OLD_POLICIES_FOLDER } from './basics/folders.js';
export type { PolicyKind } from './basics/folders.js';

/** The Policies add-on's manifest (addon.json): what it reads of a model, its settings, its doc page. */
export const policiesManifest: IAddOnManifest = manifest as IAddOnManifest;

/** The names that meant a part of it before 3.8: app-config.json may still say them. */
export const POLICY_PARTS = ['assignment', 'notification', 'security', 'rules'];

/**
 * The parts, in the order they register: who works on a task (its attributes, its lane, an assignment table) is decided
 * before the rules answer the task's creation (a rule's assignment wins, the later one), then who is told, then what
 * people may do.
 */
export const policiesAddOn: IAddOn = {
    name: manifest.name,
    register(server) {
        for (const part of [assignmentAddOn, rulesAddOn, notificationAddOn, securityAddOn]) part.register(server);
    },
};
