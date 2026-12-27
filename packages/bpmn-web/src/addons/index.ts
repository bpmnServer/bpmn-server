/**
 * The add-ons the host comes with (docs/design/add-ons.md: the engine has none; the host houses them and the engine calls
 * back), and which are on. Each is apart from the others; this is where they are put together. The application's
 * `app-config.json`'s `addOns` changes the defaults (those whose manifest.defaultOn is not false): a name turns that
 * add-on on as well, `-name` turns a default one off (`{ "addOns": ["endpoints", "-labels"] }`); with no file, or no
 * `addOns`, the defaults. `assignment`, `notification`, `security` and `rules`, each an add-on before 3.8, are parts of one now:
 * Policies.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { IAddOn, IAddOnManifest } from 'bpmn-server';
import { policiesAddOn, policiesManifest, POLICY_PARTS, assignmentAddOn, notificationAddOn, securityAddOn } from './policies/index.js';
import { labelsAddOn, labelsManifest } from './labels/index.js';
import { formsAddOn, formsManifest } from './forms/index.js';
import { modelingAddOn, modelingManifest } from './modeling/index.js';
import { aiAddOn, aiManifest } from './ai/index.js';
import { messagingAddOn, messagingManifest } from './messaging/index.js';
import { endpointsAddOn, endpointsManifest } from './endpoints/index.js';
import { itemSyncAddOn, itemSyncManifest } from './itemsync/index.js';

export * from './policies/index.js';
export * from './labels/index.js';
export * from './forms/index.js';
export * from './modeling/index.js';
export * from './ai/index.js';
export * from './messaging/index.js';
// both Policies and Messaging have a storeOf (the same: the server's store and its database): the one exported is Policies'
export { storeOf } from './policies/index.js';
export * from './endpoints/index.js';
export * from './itemsync/index.js';

/** @deprecated the parts of the Policies add-on, by the names they had as add-ons (before 3.8) */
export const POLICY_ADD_ONS = POLICY_PARTS;

/** Every add-on bpmn-server comes with, by name, and its manifest (read even when it is off). */
const AVAILABLE: { addOn: IAddOn; manifest: IAddOnManifest }[] = [
    { addOn: policiesAddOn, manifest: policiesManifest },
    { addOn: labelsAddOn, manifest: labelsManifest },
    { addOn: formsAddOn, manifest: formsManifest },
    { addOn: modelingAddOn, manifest: modelingManifest },
    { addOn: aiAddOn, manifest: aiManifest },
    { addOn: messagingAddOn, manifest: messagingManifest },
    { addOn: endpointsAddOn, manifest: endpointsManifest },
    { addOn: itemSyncAddOn, manifest: itemSyncManifest },
];

export const APP_CONFIG_FILE = 'app-config.json';

/** The application's `app-config.json` (the working folder's, or the one given), or null when there is none. */
export function readAppConfig(file = path.resolve(APP_CONFIG_FILE)): { addOns?: string[];[more: string]: any } | null {
    if (!fs.existsSync(file)) return null;
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (config.addOns !== undefined && (!Array.isArray(config.addOns) || config.addOns.some(a => typeof a !== 'string')))
        throw new Error(`${file}: addOns is a list of add-on names, each to turn on, or -name to turn one off: ["endpoints", "-labels"]`);
    return config;
}

/** The manifests of every add-on bpmn-server comes with, on or off. */
export function addOnManifests(): IAddOnManifest[] {
    return AVAILABLE.map(a => a.manifest);
}

/**
 * The names of the add-ons that are on, in bpmn-server's order, for an `app-config.json`'s `addOns` (`said`): the
 * defaults (manifest.defaultOn is not false), with each name it gives added and each `-name` taken off. A part of
 * Policies (assignment, notification, security, rules) is Policies.
 */
export function addOnsOn(said: string[] | undefined, manifests: IAddOnManifest[] = addOnManifests()): string[] {
    const off = addOnNames((said ?? []).filter(n => n.startsWith('-')).map(n => n.slice(1).trim()));
    const on = addOnNames((said ?? []).filter(n => !n.startsWith('-')));
    return manifests.map(m => m.name).filter(name => !off.includes(name) && (on.includes(name) || manifests.find(m => m.name === name).defaultOn !== false));
}

/** What `addOns` says for these add-ons on: what is not as the defaults have it (a name to turn on, -name to turn off). */
export function addOnsSaid(on: string[], manifests: IAddOnManifest[] = addOnManifests()): string[] {
    return manifests.flatMap(m => {
        const byDefault = m.defaultOn !== false, isOn = on.includes(m.name);
        return byDefault && !isOn ? ['-' + m.name] : !byDefault && isOn ? [m.name] : [];
    });
}

/**
 * The add-ons that are on (addOnsOn): the defaults, as `app-config.json` changes them. A name that isn't an add-on is
 * reported (`warn`) and left out, and so is a list written before 3.9.3, when it was the whole list: a default it
 * leaves out is on now, unless it says `-name`.
 */
export function enabledAddOns(file?: string, warn: (message: string) => void = console.warn): IAddOn[] {
    const said = readAppConfig(file)?.addOns;
    const manifests = addOnManifests();
    if (said) {
        const named = addOnNames(said.map(n => n.startsWith('-') ? n.slice(1).trim() : n));
        for (const name of named.filter(n => !AVAILABLE.some(a => a.manifest.name === n)))
            warn(`[add-ons] ${APP_CONFIG_FILE} names '${name}', which is not an add-on (${AVAILABLE.map(a => a.manifest.name).join(', ')})`);
        const left = manifests.filter(m => m.defaultOn !== false && !m.partOf && !named.includes(m.name)).map(m => m.name);
        if (!said.some(n => n.startsWith('-')) && left.length)
            warn(`[add-ons] ${APP_CONFIG_FILE}'s addOns leaves out ${left.join(', ')}: on, as by default (since 3.9.3 addOns adds to the defaults; "-${left[0]}" turns one off)`);
    }
    const on = addOnsOn(said, manifests);
    return AVAILABLE.filter(a => on.includes(a.manifest.name)).filter(a => optionOn(a.manifest)).map(a => a.addOn);
}

/** An add-on that is one of Model Options' options (Extended Forms): off when its option says false. */
function optionOn(manifest: IAddOnManifest): boolean {
    return !(manifest.partOf && manifest.name === 'forms' && /^(false|off|0|no)$/i.test(String(process.env.EXTENDED_FORMS ?? '').trim()));
}

/** The names an app-config.json's `addOns` means: a part of Policies (assignment, notification, security, rules) is Policies. */
export function addOnNames(names: string[]): string[] {
    return [...new Set(names.map(n => POLICY_PARTS.includes(n) ? 'policies' : n))];
}

/** The Policies add-on alone: what a server had before `app-config.json`. */
export function policyAddOns(): IAddOn[] {
    return [policiesAddOn];
}

/** @deprecated each part of Policies as it was an add-on before 3.8 (Assignment, Notifications, Access Control) */
export const policyParts = () => [assignmentAddOn, notificationAddOn, securityAddOn];
