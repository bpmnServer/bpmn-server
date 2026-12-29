/**
 * The Settings page (/dashboard/settings): where an administrator and a designer set up the server
 * (docs/docs/integration-settings.md). One area for each part of the server that is no add-on's (the application's
 * code, its APIs: connectors, the API the application calls, models and scripts, AI agents), and one for each add-on,
 * with the settings its manifest declares (addon.json `settings`), turned on or off there. Each area shows what is in
 * place and its settings, from the settings schema (settings/settings.schema.json).
 *
 * Who changes what: an administrator every setting; a designer the design-side ones (`designer` below). A change is
 * written to the server's .env (the one before kept as .env.bak) and applies when the server restarts. A secret's
 * value is never shown: it is set, replaced, generated or removed. A setting given by the environment (not .env), or
 * an application's own (`hostSettings`), is shown and not changed here.
 */
import FS from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseEnv, renderEnv, settingProblem } from 'bpmn-server';
import type { IModelNeeds } from 'bpmn-server';
import { settingsSchema } from './api/settings.js';
import { stepsOf, type Step } from './integrationSteps.js';
import { DEFAULT_SERVICE_USER_NAME, DEFAULT_SERVICE_USER_GROUPS } from '../runtime/hostSettings.js';
import { givenBy } from '../runtime/siteSettings.js';

export type Editor = 'admin' | 'designer';

export interface IntegrationPoint {
    id: string;
    title: string;
    /** What it is, in a sentence. */
    about: string;
    /**
     * Its settings, each changed by `admin` (the default) or by a designer too; `main`, shown first (the rest under More
     * settings); `readonly`, shown but changed in .env only; `section`, the heading it is under (Add-ons here: its add-on).
     */
    settings: { name: string; label: string; editor?: Editor; main?: boolean; readonly?: boolean; section?: string }[];
    /** A project area's .env settings are this environment's: the area of This environment that has them. */
    settingsAt?: string;
    /** An add-on's area: its name (its manifest's); none, one of the server's */
    addOn?: string;
    /** An add-on's doc page: its full address */
    docs?: string;
    /** What it is in a line, as a statement: its card on the overview (the page itself opens with `about`) */
    brief?: string;
    /** Its settings are its options, switched on or off on its card (Model Options) */
    options?: boolean;
    /** An add-on's page in parts (its manifest's `details`): what it is, when, where... each a heading and a text, a list, a note or code */
    details?: { head: string; text?: string; list?: string[]; note?: string; code?: string }[];
    /** An add-on's model attributes (its manifest's): what it reads in a model */
    attributes?: string[];
    /** An add-on's .env settings, shown on its own page too (they are this environment's: Add-ons here has them) */
    envSettings?: IntegrationPoint['settings'];
}

/** BPMN Server's docs site: an add-on's doc page is a path of it, unless its manifest gives a full address. */
export const DOCS_SITE = 'https://bpmnserver.github.io/bpmn-server/';
const docsAddress = (docs?: string) => !docs ? undefined : /^https?:\/\//.test(docs) ? docs : DOCS_SITE + docs.replace(/^\//, '');

/** An add-on's area: its manifest's title, description and settings. */
export function addOnArea(manifest: { name: string; title: string; description?: string; brief?: string; docs?: string; options?: boolean; settings?: IntegrationPoint['settings'];
    details?: IntegrationPoint['details']; attributes?: string[] }): IntegrationPoint {
    return { id: manifest.name, title: manifest.title, about: manifest.description ?? '', settings: manifest.settings ?? [], addOn: manifest.name,
        ...(manifest.details?.length ? { details: manifest.details } : {}), ...(manifest.attributes?.length ? { attributes: manifest.attributes } : {}),
        ...(manifest.brief ? { brief: manifest.brief } : {}), ...(manifest.options ? { options: true } : {}), ...(manifest.docs ? { docs: docsAddress(manifest.docs) } : {}) };
}

/** The server's areas, no add-on's, in the page's order (each add-on's follow, from its manifest). */
/**
 * The Settings overview, by subject: the server's areas and the add-ons that belong with them side by side (an add-on's
 * card says it is one, and whether it is on). An area or add-on not named here (one an application adds) is under the
 * last group, Other add-ons.
 */
export const SETTINGS_GROUPS: { id: string; title: string; about: string; members: string[] }[] = [
    { id: 'group-project', title: 'Project', about: 'The same in every environment. Kept with your application.',
      members: ['contract', 'application', 'connectors', 'roles', 'modeling', 'policies', 'ai', 'messaging', 'endpoints', 'itemsync'] },
    { id: 'group-environment', title: 'This environment', about: 'This server only (development, test or production). Kept in .env, never in git.',
      members: ['environment', 'database', 'secure', 'keys', 'api', 'runs', 'email', 'models-env', 'addons-env', 'advanced'] },
]

/** Areas shown as a section of another's page, not as cards of their own: Models and forms, and Labels, are Model Options'. */
export const SECTION_OF: Record<string, string> = { models: 'modeling', labels: 'modeling' };

/** The overview's cards in their groups (SETTINGS_GROUPS), each group's in its order; the others last; empty groups left out. */
export function groupedPoints<T extends { id: string }>(points: T[]): { id: string; title: string; about: string; points: T[] }[] {
    const named = new Set([...SETTINGS_GROUPS.flatMap(g => g.members), ...Object.keys(SECTION_OF), 'all']);
    const byId = new Map(points.map(p => [p.id, p]));
    const groups = SETTINGS_GROUPS.map(g => ({ id: g.id, title: g.title, about: g.about, points: g.members.map(id => byId.get(id)).filter((p): p is T => !!p) }));
    const rest = points.filter(p => !named.has(p.id));
    if (rest.length) groups.push({ id: 'group-other', title: 'Other add-ons', about: 'Add-ons with no group of their own (one an application adds).', points: rest });
    return groups.filter(g => g.points.length);
}

export const INTEGRATION_POINTS: IntegrationPoint[] = [
    // ---- the project: the same in every environment, kept with the application (docs/design/configuration-inventory.md §8)
    {
        id: 'contract', title: "Application contract", brief: "Your application's APIs, pages and roles.",
        about: "The application's APIs, pages, roles and functions, as declared in app-contract.json, and the steps that connect it to OWF.",
        settings: [],
    },
    {
        id: 'application', title: "Application code", brief: "The functions and hooks your models call.",
        about: "The application's delegate: the functions (appServices) that scripts and expressions call, and its hooks for notifications, data objects and events.",
        settings: [],
    },
    {
        id: 'connectors', title: "Connectors", brief: "The external APIs your tasks call.",
        about: "REST APIs, each described by an OpenAPI document, that service and send tasks call by name. Their keys are this environment's (Keys).",
        settings: [], settingsAt: 'models-env',
    },
    {
        id: 'roles', title: "Roles and permissions", brief: "The roles tasks use, and what each may do.",
        about: "The roles that lanes, tasks and policies name, and what each role may do: use, design, administer.",
        settings: [],
    },
    {
        id: 'models', title: "Models and forms", brief: "How forms and models are checked.",
        about: "How forms and models are checked, where models come from, and which hosts connectors may call.",
        settings: [], settingsAt: 'models-env',
    },
    // ---- this environment: this server only (development, test, production), kept in .env, not in git
    {
        id: 'environment', title: "Environment", brief: "Which environment this is, and its address.",
        about: "This server's environment (development, test or production), its address, and whether it only reads.",
        settings: [
            { name: 'SITE_PROFILE', label: 'Kind of site (its settings follow, unless set)', main: true },
            { name: 'APP_ENV', label: 'Environment', main: true },
            { name: 'APP_ENV_LABEL', label: 'Label shown on every page' },
            { name: 'SITE_URL', label: 'Site address', main: true },
            { name: 'PORT', label: 'Port' },
            { name: 'HTTPS', label: 'HTTPS directly' },
            { name: 'SSL_CERT_PATH', label: 'Certificate file' },
            { name: 'SSL_KEY_PATH', label: 'Certificate key file' },
            { name: 'SERVE', label: 'What is served: both, api or ui' },
            { name: 'SITE_NAME', label: 'Site name in emails' },
            { name: 'NODE_ENV', label: 'Node environment (production refuses unsafe settings)' },
            { name: 'HOST', label: 'Host (bpmn-mcp)' },
        ],
    },
    {
        id: 'database', title: "Database", brief: "Where cases, tasks and users are kept.",
        about: "The database this server uses: MongoDB, SQLite or memory.",
        settings: [
            { name: 'DATABASE', label: 'Database', main: true },
            { name: 'MONGO_DB_URL', label: 'MongoDB address', main: true },
            { name: 'MONGO_DB_NAME', label: 'MongoDB database name' },
        ],
    },
    {
        id: 'secure', title: "Sign-in and security", brief: "Who can sign in, and how.",
        about: "Sign-in, sessions, self-registration and AI access on this server. What each role may do is the project's: Roles and permissions.",
        settings: [
            { name: 'SESSION_SECRET', label: 'Session secret', main: true },
            { name: 'AUTH_RATE_LIMIT', label: 'Sign-in attempts a minute per address' },
            { name: 'ADMIN_PASSWORD', label: "The first administrator's password" },
            { name: 'AI_ACCESS', label: 'What an AI agent may do' },
            { name: 'AI_KEY_TTL_GROUPS', label: 'How long an AI link lasts, by group' },
            { name: 'AUTH', label: 'Sign-in: on, off or off-insecure' },
            { name: 'ITSM_HOST', label: 'Browser origin allowed to call (CORS)' },
            { name: 'SECURITY_POLICY', label: 'Security policies on' },
            // these take a permission from everyone (the roles' table says what is left): shown, changed in .env only
            { name: 'ENFORCE_SECURITY', label: 'Security rules enforced', readonly: true },
            { name: 'DISABLE_ADMIN', label: 'Administration off', readonly: true },
            { name: 'DISABLE_DESIGN', label: 'Design off (no model editor, no test runs)', readonly: true },
            { name: 'READ_ONLY', label: 'Read only: nothing can be changed', readonly: true },
        ],
    },
    {
        id: 'keys', title: "Keys", brief: "The keys that callers and the server use.",
        about: "The keys of this environment: your application's service key, the administration and task API keys, the key that encrypts stored secrets (connector keys), and the engine's. Never in git.",
        settings: [
            { name: 'API_KEY', label: 'Service key (API v3)', main: true },
            { name: 'SECRETS_KEY', label: 'Key that encrypts stored secrets (connector keys)', main: true },
            { name: 'ADMIN_API_KEY', label: 'Administration key' },
            { name: 'API_ACTING_USER_KEY', label: 'Task API key (acting for a user)' },
            { name: 'API_IMPERSONATION', label: 'Impersonation (the frozen /api)' },
            { name: 'API_RATE_LIMIT', label: 'API calls a minute per address' },
            { name: 'ENGINE_KEY', label: 'Engine key (a separate engine)' },
        ],
    },
    {
        id: 'api', title: "Your application's account", brief: "Who your application is when it calls OWF with the service key.",
        about: "When your application calls OWF with the service key, and not for one of its users, OWF records it as this account: its name on what it does, its groups for what it may do.",
        settings: [
            { name: 'API_SERVICE_USER_NAME', label: 'Name shown on what your application does', main: true },
            { name: 'API_SERVICE_USER_GROUPS', label: 'Groups: what your application may do', main: true },
        ],
    },
    {
        id: 'runs', title: "What runs here", brief: "Timers, service tasks and scripts on this server.",
        about: "What this server runs: timers, service tasks, scripts in a sandbox or not, and where its engine is. A test server may stop timers; a public one sandboxes scripts.",
        settings: [
            { name: 'TIMERS', label: 'Timers run', main: true },
            { name: 'SERVICE_TASKS', label: 'Service tasks run', main: true },
            { name: 'SCRIPT_SANDBOX', label: 'Scripts in a sandbox: off, on or with-services', main: true },
            { name: 'ENGINE_AT', label: 'Engine address (a separate engine)' },
            { name: 'PYTHON_CMD', label: 'Command that runs Python scripts' },
        ],
    },
    {
        id: 'email', title: "Email", brief: "How this server sends sign-up and account emails.",
        about: "The mail server and account this server sends email through: sign-up and account emails, and the application's sendEmail. No server named: Gmail. A policy's notifications go through your application (its notify), not here.",
        settings: [
            { name: 'EMAIL', label: 'Email: off, log or send', main: true },
            { name: 'EMAIL_FROM', label: 'From address', main: true },
            { name: 'SMTP_URL', label: 'Mail server and account (empty: Gmail)', main: true },
            { name: 'SMTP_PASSWORD', label: 'Password', main: true },
            { name: 'EMAIL_LOG', label: 'The file EMAIL=log writes to (emails.log)' },
            { name: 'ADMIN_EMAIL', label: "The administrator's email" },
        ],
    },
    {
        id: 'models-env', title: "Models and connectors here", brief: "Catalogs, model and form checks, and the hosts connectors may call.",
        about: "This environment's settings for models and connectors: where the catalogs are, how forms and models are checked, and which hosts connectors may call. The models, forms and connectors themselves are the project's.",
        settings: [
            { name: 'FORM_RULES', label: 'Form rules checked', editor: 'designer', main: true },
            { name: 'VERIFY_MODELS_ON_IMPORT', label: 'Models checked when saved through the APIs', editor: 'designer', main: true },
            { name: 'CATALOG_URL', label: 'Model catalog (set: this is a try site)' },
            { name: 'CONNECTOR_CATALOG_URL', label: 'Connector catalog' },
            { name: 'CONNECTORS_ALLOW_HOSTS', label: 'Hosts connectors may call' },
        ],
    },
    {
        id: 'advanced', title: "Advanced", brief: "The engine's timing, locks, traces, paths and limits.",
        about: "Settings most servers leave as they are: the engine's timing and locks, API traces and the profiler, folders, request size, Performance's audience, and what restarts the server.",
        settings: [
            { name: 'ENGINE_TIMEOUT_MS', label: 'How long to wait for the engine' },
            { name: 'ENGINE_SHUTDOWN_TIMEOUT_MS', label: 'How long executions get to finish on shutdown' },
            { name: 'ENGINE_LISTEN', label: 'Engine listening address (a separate engine)' },
            { name: 'ENGINE_PORT', label: 'Engine port (a separate engine)' },
            { name: 'SERVER_ID', label: "This process's name in its locks" },
            { name: 'LOCK_RETRY_DELAY_MS', label: 'Locks: time between tries' },
            { name: 'LOCK_MAX_TRIES', label: 'Locks: tries before giving up' },
            { name: 'LOCK_STALE_AFTER_MS', label: 'Locks: age at which one is taken over' },
            { name: 'API_TRACE', label: 'API trace file' },
            { name: 'API_TRACE_MAX', label: 'API trace: most characters of a body' },
            { name: 'ENABLE_PROFILER', label: 'Database profiler' },
            { name: 'BODY_LIMIT', label: 'Largest request' },
            { name: 'PERFORMANCE_GROUPS', label: 'Groups who see Performance' },
            { name: 'PERFORMANCE_BY_PERSON', label: "Performance shows each person's figures" },
            { name: 'DEFINITIONS_PATH', label: 'Models folder' },
            { name: 'DOCS_PATH', label: 'Docs folder' },
            { name: 'APP_CONTRACT', label: "The application's contract file" },
            { name: 'MODELER', label: 'Model editor (classic: the old one)' },
            { name: 'RESTART_ON_EXIT', label: 'Something restarts the server when it exits' },
            { name: 'BPMN_ENV_FILE', label: 'bpmn-mcp: the file it reads in place of .env' },
        ],
    },
];

/**
 * The areas as the page shows them: every .env setting is this environment's. An add-on's settings (its manifest's) are
 * on Add-ons here, under its name, each once (one another area of this environment has is not repeated); its own area keeps
 * what it is and whether it is on, and says where its settings are.
 */
export function arrangeAreas(areas: IntegrationPoint[]): IntegrationPoint[] {
    const environment = new Set(SETTINGS_GROUPS.find(g => g.id === 'group-environment')!.members);
    const elsewhere = new Set(areas.filter(a => environment.has(a.id)).flatMap(a => a.settings.map(s => s.name)));
    const fromAddOns = areas.filter(a => a.addOn && !environment.has(a.id))
        .flatMap(a => a.settings.filter(s => !elsewhere.has(s.name)).map(s => ({ ...s, section: a.title })));
    const arranged = areas.map(a => a.addOn && !environment.has(a.id) && a.settings.length ? { ...a, settings: [], settingsAt: 'addons-env', envSettings: a.settings } : a);
    const addOnsHere: IntegrationPoint = {
        id: 'addons-env', title: 'Add-ons here', brief: "The add-ons' settings in this environment.",
        about: "Each add-on's settings in this environment, under its name: kept while it is off. Turning an add-on on or off is the project's, on its own card.",
        settings: fromAddOns,
    };
    return fromAddOns.length ? [...arranged, addOnsHere] : arranged;
}

/**
 * Settings the page does not offer: they still work in .env (docs/docs/settings.md lists every one). Sign-up's three
 * (an application that signs people up has its own), insecure no-auth in production (only ever by hand), and the
 * service account's tenant and models owner (multi-tenant, 3.8 onwards).
 */
export const NOT_OFFERED = ['DISABLE_SIGNUP', 'SIGNUP_VERIFY_EMAIL', 'SIGNUP_GROUPS', 'ALLOW_INSECURE_NO_AUTH', 'API_SERVICE_TENANT_ID', 'API_SERVICE_MODELS_OWNER'];

/**
 * All settings: every .env setting of this environment on one page, each under the area that has it (an add-on's under
 * its name, on Add-ons here), in the page's order. Saved as on each area's page.
 */
export function allSettingsArea(areas: IntegrationPoint[]): IntegrationPoint {
    const order = SETTINGS_GROUPS.find(g => g.id === 'group-environment')!.members;
    const seen = new Set<string>();
    const settings: IntegrationPoint['settings'] = [];
    for (const id of order) {
        const area = areas.find(a => a.id === id);
        for (const s of area?.settings ?? [])
            if (!seen.has(s.name)) { seen.add(s.name); settings.push({ ...s, section: s.section ? `${area!.title} › ${s.section}` : area!.title }); }
    }
    return { id: 'all', title: 'All settings', brief: "Every setting of this environment, on one page.",
        about: "Every setting of this environment (.env) on one page, under the area it belongs to. Saved as on each area's page; a change applies when the server restarts.",
        settings };
}

/**
 * Settings that are one thing: several .env variables, one row on the page. Database: its kind (MongoDB, SQLite,
 * memory), then only what that kind needs. HTTPS: off, or on with its certificate and key. Security: whose security
 * policies apply (ENFORCE_SECURITY=false, the rules off, is read only: it takes a right from everyone).
 */
export const COMPOSITES: { id: string; label: string; names: string[] }[] = [
    { id: 'database', label: 'Database', names: ['DATABASE', 'MONGO_DB_URL', 'MONGO_DB_NAME'] },
    { id: 'https', label: 'HTTPS', names: ['HTTPS', 'SSL_CERT_PATH', 'SSL_KEY_PATH'] },
    { id: 'security', label: 'Security policies', names: ['SECURITY_POLICY', 'ENFORCE_SECURITY'] },
];
/** Security's choices: SECURITY_POLICY's value for each (`off`, ENFORCE_SECURITY=false, is not chosen here). */
export const SECURITY_CHOICES: { id: string; label: string; about: string; value: string }[] = [
    { id: 'models', label: "The models' policies", about: "The security policies in the models folder's security/ (none there: none apply)", value: '' },
    { id: 'default', label: 'Built-in default policy', about: "OWF's built-in default security policy", value: 'default' },
    { id: 'none', label: 'No security policies', about: 'Sign-in and the roles only: no security policy applies', value: 'off' },
];
const TRUE = /^(true|1|yes|on)$/i;

/** What a composite's member is now: .env's value, else the running one. */
const currentOf = (s: any) => s ? String(s.fileValue !== undefined ? s.fileValue : s.value ?? '') : '';

/** A composite as its row shows it: its kind, what it is now in words, its fields' values, and whether it may be changed. */
export function compositeView(id: string, settings: any[]) {
    const c = COMPOSITES.find(x => x.id === id)!;
    const by = (n: string) => settings.find(s => s.name === n);
    const v = (n: string) => currentOf(by(n));
    const members = c.names.map(by).filter(Boolean);
    // where it comes from: the member that decides what it is (Database: DATABASE when SQLite, else the address; HTTPS: HTTPS; Security: the rules when off, else the policy)
    const sourceOf = (n: string) => by(n)?.source ?? 'default';
    const base = { id, label: c.label, names: c.names, pending: members.some(s => s.pending), source: sourceOf(c.names[0]) };
    if (id === 'database') {
        // DATABASE, any kind; else MONGO_DB_URL, its old name for MongoDB (and memory)
        const database = v('DATABASE') || v('MONGO_DB_URL');
        const kind = database.startsWith('sqlite:') ? 'sqlite' : database === 'memory' ? 'memory' : 'mongodb';
        const now = kind === 'sqlite' ? `SQLite · ${database.slice(7)}` : kind === 'memory' ? 'Memory: nothing is kept after a restart'
            : `MongoDB · ${database || 'not set'}${v('MONGO_DB_NAME') ? ` · ${v('MONGO_DB_NAME')}` : ''}`;
        return { ...base, source: sourceOf(v('DATABASE') ? 'DATABASE' : 'MONGO_DB_URL'), kind, now, file: kind === 'sqlite' ? database.slice(7) : '', url: kind === 'mongodb' ? database : '', dbName: v('MONGO_DB_NAME'),
            editable: members.every(s => s.editable) };
    }
    if (id === 'https') {
        // on: HTTPS=true (its old way), or the certificate and its key, set
        const on = TRUE.test(v('HTTPS')) || (!!v('SSL_CERT_PATH') && !!v('SSL_KEY_PATH'));
        return { ...base, kind: on ? 'on' : 'off', now: on ? `on · ${v('SSL_CERT_PATH') || 'no certificate yet'}` : 'off (default): a proxy in front serves HTTPS, or none',
            cert: v('SSL_CERT_PATH'), key: v('SSL_KEY_PATH'), editable: members.every(s => s.editable) };
    }
    // security
    const off = /^false$/i.test(v('ENFORCE_SECURITY'));
    const policy = v('SECURITY_POLICY');
    const kind = off ? 'off' : policy === 'default' ? 'default' : policy === 'off' ? 'none' : 'models';
    const choice = SECURITY_CHOICES.find(x => x.id === kind);
    return { ...base, source: sourceOf(off ? 'ENFORCE_SECURITY' : 'SECURITY_POLICY'), kind, now: off ? 'Off: the security rules are off on the pages (ENFORCE_SECURITY=false), for development only' : `${choice!.label}${kind === 'models' ? ' (default)' : ''}`,
        about: choice?.about, choices: SECURITY_CHOICES, editable: !off && !!by('SECURITY_POLICY')?.editable };
}

/**
 * The settings of a list with its composites: the first member of each that the list has carries `composite` (its row),
 * the others `partOf` (no row of their own).
 */
export function withComposites(settings: any[]) {
    const done = new Set<string>();
    return settings.map(s => {
        const c = COMPOSITES.find(x => x.names.includes(s.name));
        if (!c) return s;
        if (done.has(c.id)) return { ...s, partOf: c.id };
        done.add(c.id);
        return { ...s, composite: compositeView(c.id, settings) };
    });
}

/**
 * A composite's fields, posted, as its members' values (what changesFrom reads): { body, problems }. Database:
 * `database:kind` mongodb | sqlite | memory, with `MONGO_DB_URL`, `MONGO_DB_NAME` or `database:file`. HTTPS: `https:shown`
 * with `HTTPS` (a checkbox: none sent is off), `SSL_CERT_PATH`, `SSL_KEY_PATH`. Security: `security:kind`, one of SECURITY_CHOICES.
 * A member a kind does not need is left as it is.
 * `inFile`: .env as it is (a MongoDB address left empty, where .env has none, changes nothing).
 */
export function compositeFields(posted: Record<string, any>, inFile: Record<string, string> = {}) {
    const body: Record<string, any> = { ...posted };
    const problems: string[] = [];
    const kind = body['database:kind'];
    if (kind !== undefined) {
        // DATABASE, whatever the kind; MONGO_DB_URL and MONGO_DB_NAME, its old names, cleared
        const clearOld = () => { body.MONGO_DB_URL = ''; body.MONGO_DB_NAME = ''; };
        if (kind === 'sqlite') {
            const file = String(body['database:file'] ?? '').trim();
            if (!file) problems.push('Database: SQLite needs its file (such as ./data/bpmn.sqlite)');
            body.DATABASE = 'sqlite:' + file;
            clearOld();
        }
        else if (kind === 'memory') { body.DATABASE = 'memory'; clearOld(); }
        else if (kind === 'mongodb') {
            let url = String(body.MONGO_DB_URL ?? '').trim();
            const name = String(body.MONGO_DB_NAME ?? '').trim();
            const was = inFile.DATABASE || inFile.MONGO_DB_URL || '';
            // none given: a problem when it would leave the server with none (SQLite or memory before), else nothing changes
            if (!url && !/^(sqlite:|memory$)/.test(was)) { delete body.MONGO_DB_URL; delete body.MONGO_DB_NAME; }
            else if (!url || url === 'memory') problems.push('Database: MongoDB needs its address (mongodb://...)');
            else {
                // the database's name, given apart: in the address, where it has none
                if (name && !/^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(url)) url = url.replace(/^(mongodb(\+srv)?:\/\/[^/?]+)\/?/, `$1/${name}`);
                body.DATABASE = url;
                clearOld();
            }
        }
        else problems.push('Database: MongoDB, SQLite or memory');
    }
    if (body['https:shown'] !== undefined) {
        // the certificate and its key, set, are HTTPS on (HTTPS=true, its old way, cleared); off, they are cleared
        const on = TRUE.test(String(body.HTTPS ?? ''));
        body.HTTPS = '';
        if (on && (!String(body.SSL_CERT_PATH ?? '').trim() || !String(body.SSL_KEY_PATH ?? '').trim()))
            problems.push('HTTPS: on, it needs its certificate file and its key file');
        if (!on) { body.SSL_CERT_PATH = ''; body.SSL_KEY_PATH = ''; }
    }
    const security = body['security:kind'];
    if (security !== undefined) {
        const choice = SECURITY_CHOICES.find(x => x.id === security);
        if (choice) body.SECURITY_POLICY = choice.value;
        else problems.push(`Security policies: ${SECURITY_CHOICES.map(x => x.label).join(', ')}`);
    }
    return { body, problems };
}

/** The API's settings: the application's own (`hostSettings`) when it gives them, not .env's. */
const HOST_SETTINGS = new Set(['API_KEY', 'ADMIN_API_KEY', 'API_ACTING_USER_KEY', 'API_IMPERSONATION',
    'API_SERVICE_USER_NAME', 'API_SERVICE_USER_GROUPS', 'API_SERVICE_TENANT_ID', 'API_SERVICE_MODELS_OWNER']);

/** A schema description as plain text: its markdown marks taken off. */
const plain = (text = '') => text.replace(/\*\*/g, '').replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

/** The names of an application's services provider: functions and properties, one level into objects (the editor's completion too). */
export function appServiceNames(provider): { name: string; kind: 'function' | 'property' }[] {
    const names = (obj) => {
        const found = new Set<string>();
        for (let o = obj; o && o !== Object.prototype && o !== Function.prototype; o = Object.getPrototypeOf(o))
            for (const key of Object.getOwnPropertyNames(o))
                if (key !== 'constructor' && !key.startsWith('_')) found.add(key);
        return [...found];
    };
    const services = [];
    if (provider && typeof provider === 'object') {
        for (const name of names(provider)) {
            let value;
            try { value = provider[name]; } catch { continue; }
            services.push({ name, kind: typeof value === 'function' ? 'function' : 'property' });
            if (value && typeof value === 'object' && !Array.isArray(value) && name !== 'appDelegate')
                for (const inner of names(value).slice(0, 50))
                    services.push({ name: `${name}.${inner}`, kind: typeof value[inner] === 'function' ? 'function' : 'property' });
        }
    }
    return services;
}

/**
 * The .env the page writes, and what the server started with: a value in the process that .env did not give at the
 * start came from the environment (Docker, systemd, the shell), and a .env line would not change it.
 */
export class EnvFile {
    private atStart: Record<string, string> | null = null;
    constructor(readonly file: string) { }

    read(): Record<string, string> {
        try { return parseEnv(FS.readFileSync(this.file, 'utf8')); } catch { return {}; }
    }
    /** .env as the server started with it: read once, before the page first changes it. */
    started(): Record<string, string> {
        return this.atStart ??= this.read();
    }
    fromEnvironment(name: string): boolean {
        const running = process.env[name];
        return running !== undefined && this.started()[name] !== running;
    }
    write(changes: Record<string, string | null>) {
        this.started();
        const before = FS.existsSync(this.file) ? FS.readFileSync(this.file, 'utf8') : '';
        if (before) FS.writeFileSync(this.file + '.bak', before);
        FS.mkdirSync(path.dirname(this.file), { recursive: true });
        FS.writeFileSync(this.file, renderEnv(before, changes, 'the Settings page'));
    }
}

export interface Viewer { isAdmin: boolean; isDesigner: boolean; }

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** A setting's value as a summary says it: its value, else its default, else not set; a secret only set or not. */
const valueOf = (settings: any[], name: string) => {
    const s = settings.find(x => x.name === name);
    if (!s) return undefined;
    if (s.secret) return s.set ? 'set' : 'not set';
    return s.value !== '' ? s.value : s.default !== undefined ? String(s.default) : 'not set';
};

/** The rows the Security area's table always has: this server's own, beside whatever the application declares. */
export const SERVER_ROLES = ['PUBLIC', 'User', 'SYSTEM'] as const;

/** The permissions a role may hold (docs/design/security-profiles.md): the columns of the Security area's table. */
export const PERMISSIONS = [
    { id: 'user', title: 'User', about: 'Start permitted workflows, view authorized instances, and complete assigned tasks' },
    { id: 'designer', title: 'Designer', about: 'Create, edit, validate, and test workflow models' },
    { id: 'administrator', title: 'Administrator', about: 'Manage users, permissions, models, credentials, and configuration' },
] as const;

/**
 * Which permissions each role holds, as the rules decide it now (userAccess/roles.ts): a row for each role, a column
 * for each permission. PUBLIC (nobody signed in) and SYSTEM (the server itself) are always rows; the rest are the
 * application's own, from its contract.
 *
 * A role is the user group of the same name, so a role holds Designer or Administrator by being one of the groups the
 * code matches on (ADMIN, SYSTEM, DESIGNER) — an application's role gets them only where it is spelled the same.
 * A deployment-wide restriction (DISABLE_ADMIN, DISABLE_DESIGN, READ_ONLY) empties a column for every role,
 * administrators included, and is given as the reason.
 */
export function rolePermissions(appRoles: string[] = [], granted: Map<string, readonly string[]> = new Map()): {
    permissions: { id: string; title: string; about: string; off?: string }[];
    roles: { name: string; of: 'server' | 'application'; note?: string; editable?: boolean; byDefault?: string[]; has: Record<string, boolean> }[];
    restrictions: string[];
} {
    const on = (name: string) => /^(true|on|1|yes)$/i.test(String(process.env[name] ?? '').trim());
    const adminOff = on('DISABLE_ADMIN'), designOff = on('DISABLE_DESIGN'), readOnly = on('READ_ONLY');
    const anonymous = String(process.env.REQUIRE_AUTHENTICATION ?? '').trim() === 'false';

    const restrictions: string[] = [];
    if (adminOff) restrictions.push('DISABLE_ADMIN: nobody administers this server, whatever their role');
    if (designOff) restrictions.push('DISABLE_DESIGN: nobody designs models in the pages, whatever their role');
    if (readOnly) restrictions.push('READ_ONLY: the processes and the setup stay as they are; cases still run');
    if (anonymous) restrictions.push('REQUIRE_AUTHENTICATION=false: anyone reaching this server is treated as an administrator');

    // a column, and what turns it off for everyone
    const permissions = PERMISSIONS.map(p => ({ ...p,
        ...(p.id === 'designer' && (designOff || readOnly) ? { off: designOff ? 'DISABLE_DESIGN' : 'READ_ONLY' } : {}),
        ...(p.id === 'administrator' && adminOff ? { off: 'DISABLE_ADMIN' } : {}) }));
    const held = (wanted: Record<string, boolean>) => Object.fromEntries(
        permissions.map(p => [p.id, !p.off && !!wanted[p.id]]));

    const roles: { name: string; of: 'server' | 'application'; note?: string; editable?: boolean; byDefault?: string[]; has: Record<string, boolean> }[] = [];
    // PUBLIC: nobody signed in. With sign-in required it holds nothing; without it, what the code does today is give
    // everyone an administrator's rights, which is said as it is rather than as it should be.
    const serverSaid = (name: string, fallback: Record<string, boolean>) => {
        const said = granted.get(name);
        return said ? Object.fromEntries(PERMISSIONS.map(p => [p.id, said.includes(p.id)])) : fallback;
    };
    roles.push({ name: 'PUBLIC', of: 'server', editable: true,
        note: anonymous
            ? 'not signed in — and no sign-in is required here, so anyone reaching this server has these'
            : 'not signed in',
        has: held(serverSaid('PUBLIC', { user: anonymous, designer: anonymous, administrator: anonymous })) });
    // User: the catch-all, anyone signed in whatever their application role
    roles.push({ name: 'User', of: 'server', editable: true, note: 'anyone signed in, whatever their role',
        byDefault: ['user'],
        has: held(serverSaid('User', { user: true, designer: false, administrator: false })) });
    roles.push({ name: 'SYSTEM', of: 'server', editable: true, note: 'the server itself, and its service account',
        byDefault: ['user', 'designer', 'administrator'],
        has: held(serverSaid('SYSTEM', { user: true, designer: true, administrator: true })) });
    const own = new Set(roles.map(r => r.name));
    for (const name of appRoles.filter(n => !own.has(n))) {
        // the default: the group names this server matches on. The contract may change it either way, so a row the
        // contract mentions shows what it says; one it does not shows the default, and ticking it writes the contract.
        const byName = ['ADMIN', 'SYSTEM'].includes(name) ? ['designer', 'administrator']
            : name === 'DESIGNER' ? ['designer'] : [];
        const said = granted.get(name);
        const holds = (p: string) => said ? said.includes(p) : byName.includes(p);
        roles.push({ name, of: 'application', editable: true,
            byDefault: ['user', ...byName],
            has: held({ user: said ? said.includes('user') : true, designer: holds('designer'), administrator: holds('administrator') }) });
    }
    return { permissions, roles, restrictions };
}

/** One of the contract's APIs, as this server has it: the connector made from it, and how that connector stands. */
export interface ContractApi { id: string; openapi: string; /** the address of its document: `openapi` when that is a full address, else the contract's path joined to the host in `.env` (`<ID>_URL`); empty until that is set */ resolved: string; /** the `.env` name the host is read from, for a path */ envName?: string; /** where its calls go, taken from its document's address (`.../openapi.json`): for making the connector */ baseUrl?: string; connector: boolean; enabled?: boolean; keyed?: boolean; tested?: { ok: boolean; at: string; message?: string }; state: string }
export interface ContractCard {
    found: boolean;
    name?: string;
    description?: string;
    apis: ContractApi[];
    pages: { id: string; url: string; title?: string }[];
    roles: string[];
    /** every model this server has, and whether the application implements it (the contract's `models`), and who draws its forms */
    models: { name: string; selected: boolean; forms: 'application' | 'owf'; /** what it needs, when this server read its source */ needs?: IModelNeeds; /** what the contract lacks for it (only for a model chosen) */ gaps: string[]; /** the scenarios of its `.feature` file, and which the browser test must replay (the contract's `tests`) */ scenarios: { name: string; selected: boolean }[] }[];
    /** the roles the application integrates (the contract's `roles`) and the groups the models chosen give work to: a tick for each */
    roleChoices: { name: string; integrated: boolean; usedBy: string[] }[];
    /** the folder to start the AI agent in: the one that holds the OWF host's folder and the application's */
    startFolder: string;
    /** what to hand an AI agent to integrate the application, Part 1 of the guide (the services): three lines */
    prompt: string;
    /** the same for Part 2 (the screens), to give once the services work */
    screensPrompt: string;
    /** both parts in one prompt: the services, then the screens */
    bothPrompt: string;
    functions: number;
    problems: string[];
    /** the integration as steps, each with its test and the evidence of its last run (integrationSteps.ts) */
    steps: Step[];
    /** how the application and this server reach each other */
    connection: { api: string; serviceKey: boolean; siteAddress: string; signIn: string };
}

/**
 * The application's contract (app-contract.json) as a card of the Settings page: who it is, its APIs each with the
 * connector made from it and how that stands (made, enabled, key set, last test), its pages, roles and functions, what is
 * wrong with the file, and how the application and this server reach each other (the API it calls, and the address the
 * links this server sends, a handoff's among them, begin with). No contract: found is false, and the card says so.
 */
export function contractCard(contract: any, problems: string[], connectors: any[], { hostUsers = false, origin = '', env = process.env, modelNames = [], needs = {}, scenarios = {}, folder = '' }: { scenarios?: Record<string, string[]>; folder?: string; hostUsers?: boolean; origin?: string; env?: Record<string, string | undefined>; modelNames?: string[]; needs?: Record<string, IModelNeeds> } = {}): ContractCard {
    const connection = {
        api: `${origin}/api/v3`,
        serviceKey: !!String(env.API_KEY ?? '').trim(),
        siteAddress: String(env.SITE_URL ?? '').trim() || 'not set: links begin with the address a request came to',
        signIn: hostUsers ? 'the application signs its people in (its user manager)' : "this server's own users",
    };
    if (!contract) { const none = { found: false, apis: [], pages: [], roles: [], models: [], roleChoices: [], startFolder: '', prompt: '', screensPrompt: '', bothPrompt: '', functions: 0, problems: [], connection }; return { ...none, steps: stepsOf(none) }; }
    const apis: ContractApi[] = (Array.isArray(contract.apis) ? contract.apis : []).map(a => {
        const connector = connectors.find(c => c.id === a.id);
        // an address is environment, not contract: a path in the contract is joined to the host `.env` gives (HR_URL for the API `hr`)
        const given = String(a.openapi);
        const envName = `${String(a.id).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_URL`;
        const host = String(env[envName] ?? '').trim().replace(/\/+$/, '');
        const resolved = given.startsWith('/') ? (host ? host + given : '') : given;
        const test = connector?.test;
        const keyed = !!connector?.auth?.last4;
        const tested = test ? { ok: !!test.ok, at: test.at, message: test.message } : undefined;
        const state = !connector ? (resolved ? 'no connector made' : `set ${envName} in .env`)
            : connector.enabled === false ? 'off'
            : !keyed && connector.auth ? 'no key'
            : tested ? (tested.ok ? 'connected' : 'last test failed')
            : 'not tested';
        // the document is at `<the API>/openapi.json` by convention: the API's address is what is before it
        const baseUrl = /^https?:\/\/.+\/openapi\.json$/i.test(resolved) ? resolved.replace(/\/openapi\.json$/i, '') : undefined;
        return { id: a.id, openapi: a.openapi, resolved, ...(given.startsWith('/') ? { envName } : {}), ...(baseUrl ? { baseUrl } : {}), connector: !!connector, enabled: connector?.enabled, keyed, tested, state };
    });
    const chosen = new Map<string, 'application' | 'owf'>((Array.isArray(contract.models) ? contract.models : [])
        .filter(m => typeof m?.name === 'string').map(m => [m.name, m.forms === 'owf' ? 'owf' : 'application'] as [string, 'application' | 'owf']));
    const tested = new Set<string>((Array.isArray(contract.tests) ? contract.tests : []).filter(x => typeof x?.model === 'string' && typeof x?.scenario === 'string').map(x => x.model + '\u001f' + x.scenario));
    // a model the contract names that this server does not have is still listed: the agent is told of it, and so is the person
    const models = [...new Set([...modelNames, ...chosen.keys()])].sort((a, b) => a.localeCompare(b))
        .map(name => ({ name, selected: chosen.has(name), forms: chosen.get(name) ?? 'application', needs: needs[name], gaps: [] as string[],
            scenarios: (scenarios[name] ?? []).map(s => ({ name: s, selected: tested.has(name + '\u001f' + s) })) }));
    const roles = (Array.isArray(contract.roles) ? contract.roles : []).map(r => r.name);
    // what a model chosen needs that the contract does not give: an API for each connector it calls, a role for each group it
    // names (the server's own groups need none), a page for each `app:<page>` form key
    const known = {
        apis: new Set((Array.isArray(contract.apis) ? contract.apis : []).map(a => a.id)),
        roles: new Set([...roles, ...SERVER_ROLES, 'ADMIN', 'DESIGNER'].map(r => String(r).toLowerCase())),
        pages: new Set((Array.isArray(contract.pages) ? contract.pages : []).map(p => p.id)),
    };
    for (const m of models) {
        if (!m.selected) continue;
        if (!m.needs) { m.gaps.push('has no source on this server'); continue; }
        for (const c of m.needs.connectors) if (!known.apis.has(c.id)) m.gaps.push(`calls ${c.operations.join(', ')}: the contract declares no API '${c.id}'`);
        for (const g of m.needs.groups) if (!known.roles.has(g.toLowerCase())) m.gaps.push(`gives work to '${g}', which is not an integrated role: tick it under Roles, or its people work in OWF's own pages`);
        for (const k of m.needs.formKeys) {
            const page = /^app:(.+)$/.exec(k)?.[1];
            if (page && !known.pages.has(page)) m.gaps.push(`names the form 'app:${page}': the contract declares no page '${page}'`);
        }
    }
    const card = {
        found: true, name: contract.name, description: contract.description, apis,
        models, roleChoices: roleChoicesOf(roles, models),
        startFolder: folder ? path.dirname(folder) : '',
        screensPrompt: agentPrompt({ name: contract.name, origin, folder, connection, apis, models, roles }, 2),
        bothPrompt: agentPrompt({ name: contract.name, origin, folder, connection, apis, models, roles }, 3),
        prompt: agentPrompt({ name: contract.name, origin, folder, connection, apis, models, roles }),
        pages: (Array.isArray(contract.pages) ? contract.pages : []).map(p => ({ id: p.id, url: p.url, ...(p.title ? { title: p.title } : {}) })),
        roles,
        functions: (Array.isArray(contract.expressions) ? contract.expressions : []).filter(e => e.kind === 'function').length,
        problems, connection,
    };
    return { ...card, steps: stepsOf(card) };
}

/** The roles to tick: the contract's own, and the groups the models chosen give work to (the server's own groups need none). */
function roleChoicesOf(roles: string[], models: ContractCard['models']): ContractCard['roleChoices'] {
    const own = new Set([...SERVER_ROLES, 'ADMIN', 'DESIGNER'].map(r => r.toLowerCase()));
    const usedBy = new Map<string, string[]>();
    for (const m of models) if (m.selected) for (const g of m.needs?.groups ?? []) if (!own.has(g.toLowerCase())) usedBy.set(g, [...(usedBy.get(g) ?? []), m.name]);
    return [...new Set([...roles, ...usedBy.keys()])].sort((a, b) => a.localeCompare(b))
        .map(name => ({ name, integrated: roles.includes(name), usedBy: usedBy.get(name) ?? [] }));
}

/**
 * The prompt to copy to an AI agent that integrates the application with this server: where OWF is and how to read about it,
 * the models to implement and who draws their forms, the roles and APIs, the rules that matter, and what to report.
 * It points to the guide rather than repeating it, so it stays short and the guide stays the one place the method is.
 */
export function agentPrompt({ name, folder, models }: {
    name?: string; origin?: string; folder?: string; connection?: ContractCard['connection']; apis?: ContractApi[]; models: ContractCard['models']; roles?: string[];
}, part: 1 | 2 | 3 = 1): string {
    const chosen = models.filter(m => m.selected);
    const host = folder ? path.basename(folder) : 'the OWF host';
    const lines: (string | undefined)[] = [
        `Read ${host}/node_modules/bpmn-web/ai/integrating-an-application.md and follow ${part === 1 ? 'Part 1 (the services)' : part === 2 ? 'Part 2 (the screens)' : 'Part 1 (the services), then Part 2 (the screens)'}.`,
        chosen.length ? `The decisions are in ${host}/app-contract.json.` : `The decisions are in ${host}/app-contract.json, but no models are chosen yet: ask which, or choose them in the contract card (Settings, Contract).`,
        `The folders: ${host} (the OWF host, not the OWF packages) and the application's own. Change nothing else.`,
    ];
    return lines.filter(l => l !== undefined).join('\n');
}

/** How a policy's notifications go out: by the application's notify, or only kept (NOTIFICATIONS=record, or no notify). */
export function deliveryOf(info: { notify?: boolean }): { short: string; long: string; sent: boolean } {
    if (String(process.env.NOTIFICATIONS ?? '').trim().toLowerCase() === 'record')
        return { short: 'Notifications: kept, not sent', long: 'Kept, not sent: NOTIFICATIONS is record.', sent: false };
    return info.notify
        ? { short: 'Notifications: sent by your application', long: "Sent by your application: its delegate's notify takes each one.", sent: true }
        : { short: 'Notifications: kept, not sent', long: "Kept, not sent: your application's delegate has no notify. Add one to send them (email, chat, its own inbox).", sent: false };
}

/**
 * What an integration point has, in a few words, for the Settings page's overview: { lines, attention } (attention:
 * something to set up, said so). From what the page knows of it (`info`) and its settings.
 */
export function summaryOf(id: string, info: any, settings: any[]): { lines: string[]; attention?: string } {
    switch (id) {
        // the three questions, in plain words: who can reach it, what they may do, what its models may run
        case 'secure': {
            // sign-in on this server; what each role may do is the project's (Roles and permissions)
            const env = (name: string, value = 'true') => String(process.env[name] ?? '').trim().toLowerCase() === value;
            const signIn = env('REQUIRE_AUTHENTICATION', 'false')
                ? 'Sign-in: off (everyone is anonymous)'
                : `Sign-in: required${env('ENFORCE_SECURITY', 'false') ? ' (security rules not enforced)' : ''}`;
            const off = [env('DISABLE_ADMIN') && 'administration', env('DISABLE_DESIGN') && 'model design'].filter(Boolean);
            const lines = [signIn, `Self-registration: ${env('DISABLE_SIGNUP') ? 'off' : 'on'}`, ...(env('READ_ONLY') ? ['Read-only'] : off.length ? [`Turned off: ${off.join(' and ')}`] : [])];
            const open = env('REQUIRE_AUTHENTICATION', 'false') && !env('DISABLE_ADMIN') && !env('READ_ONLY');
            return { lines, attention: open
                ? 'No sign-in, and administration is on: anyone reaching this server administers it'
                : valueOf(settings, 'SESSION_SECRET') === 'not set' && !env('REQUIRE_AUTHENTICATION', 'false')
                    ? 'Sign-in is required but no session secret is set' : undefined };
        }
        case 'environment': {
            const name = valueOf(settings, 'APP_ENV');
            return { lines: [`Environment: ${name === 'not set' ? 'not set' : name}${String(process.env.READ_ONLY ?? '') === 'true' ? ' (read-only)' : ''}`,
                `Site address: ${valueOf(settings, 'SITE_URL') === 'not set' ? 'not set' : valueOf(settings, 'SITE_URL')}`],
                attention: valueOf(settings, 'SITE_URL') === 'not set' ? "Site address not set: emails can't include links" : undefined };
        }
        case 'database': {
            const db = String(process.env.DATABASE ?? '');
            const url = String(process.env.MONGO_DB_URL ?? '');
            const kind = db.startsWith('sqlite:') ? 'SQLite' : url === 'memory' ? 'Memory (gone on restart)' : 'MongoDB';
            const name = kind === 'MongoDB' ? (() => { try { return new URL(url).pathname.replace(/^\//, '') || 'bpmn'; } catch { return ''; } })() : '';
            return { lines: [`${kind}${name ? ` · ${name}` : ''}`] };
        }
        case 'keys':
            return { lines: [`Service key: ${valueOf(settings, 'API_KEY')}`, `Secrets key: ${valueOf(settings, 'SECRETS_KEY')}`],
                attention: valueOf(settings, 'API_KEY') === 'not set' ? 'No service key: your application cannot call OWF' : undefined };
        case 'runs': {
            const on = (name: string) => String(process.env[name] ?? '').trim().toLowerCase() !== 'false';
            const engine = String(process.env.ENGINE_AT ?? '');
            return { lines: [`Timers: ${on('TIMERS') ? 'on' : 'off'} · Service tasks: ${on('SERVICE_TASKS') ? 'on' : 'off'}`,
                `Scripts: ${/^(true|on|with-services)$/.test(valueOf(settings, 'SCRIPT_SANDBOX')) ? 'sandboxed' : 'not sandboxed'}`,
                `Engine: ${engine && engine !== 'local' ? engine : 'in this server'}`] };
        }
        case 'email': {
            // as the server reads them: EMAIL and SMTP_URL, or their old names (runtime/siteSettings.ts)
            const sent = process.env.EMAIL_ENABLE === 'true';
            const logged = !sent && !!process.env.EMAIL_LOG;
            const host = process.env.SMTP_HOST, port = process.env.SMTP_PORT;
            const via = host ? `${host}:${port || 587}` : 'Gmail';
            const account = process.env.SMTP_USER;
            return { lines: [sent ? `Email: sent via ${via}` : logged ? `Email: not sent, written to ${process.env.EMAIL_LOG}` : 'Email: off', ...(sent ? [`From: ${valueOf(settings, 'EMAIL_FROM')}`] : [])],
                attention: sent && via === 'Gmail' && !account ? 'Email is on, but no account is set' : undefined };
        }
        case 'contract': {
            const card = info as ContractCard;
            if (!card.found) return { lines: ['No contract yet'] };
            const connected = card.apis.filter(a => a.state === 'connected').length;
            return { lines: [
                `${card.name ?? 'Your application'} · ${count(card.apis.length, 'API')}${card.apis.length ? ` (${connected} connected)` : ''} · ${count(card.pages.length, 'page')} · ${count(card.roles.length, 'role')}`,
            ], attention: card.problems.length ? `${count(card.problems.length, 'problem')} in app-contract.json`
                : card.apis.some(a => a.state === 'no connector made') ? 'An API in the contract has no connector yet'
                : card.apis.some(a => a.state === 'no key' || a.state === 'last test failed') ? 'An API in the contract needs its key or fails its test'
                : !card.connection.serviceKey ? 'No service key: your application cannot call OWF' : undefined };
        }
        case 'application': {
            const functions = (info.services ?? []).filter(s => s.kind === 'function').length;
            return { lines: [
                info.delegate ? `${info.delegate} · ${count(functions, 'function')}` : 'No code of its own',
            ] };
        }
        case 'connectors': {
            const list = info.list ?? [];
            const keyless = list.filter(c => !c.auth?.last4).length;
            return { lines: [list.length ? `${count(list.length, 'connector')}${keyless ? ` · ${keyless} without a key` : ''}` : 'No connectors yet'],
                attention: list.length && !info.canEncrypt ? 'Connector keys need the encryption key' : undefined };
        }
        case 'roles': {
            const roles = info.roles;
            if (!roles || roles.error) return { lines: [roles?.error ?? ''] };
            return { lines: [count(roles.list?.length ?? 0, 'role'), 'Permissions: by role'],
                attention: roles.unlisted?.length ? `${count(roles.unlisted.length, 'role')} used but not listed` : undefined };
        }
        // Policies (one add-on since 3.8): its policies, and the decision tables of before where there are any
        case 'policies': {
            if (!info.policies) return { lines: [] };
            const tables = (info.assignment?.length ?? 0) + (info.security?.length ?? 0) + (info.notification?.length ?? 0);
            return { lines: [deliveryOf(info).short] };
        }
        // the policies' add-ons before 3.8: what each has, known while it is on
        case 'assignment':
            return { lines: info.assignment ? [count(info.assignment.length, 'assignment policy', 'assignment policies')] : [] };
        case 'security':
            return { lines: info.security ? [`${count(info.security.length, 'security policy', 'security policies')}${info.security.length ? (info.securityOn ? ' (on)' : ' (off)') : ''}`] : [] };
        case 'notification':
            if (!info.notification) return { lines: [] };
            return { lines: [count(info.notification.length, 'notification policy', 'notification policies'),
                `${deliveryOf(info).short}; ${count(info.total ?? 0, 'notification')} kept`] };
        case 'api': {
            // a value not set is the default's, and says so
            const defaults = { API_SERVICE_USER_NAME: DEFAULT_SERVICE_USER_NAME, API_SERVICE_USER_GROUPS: DEFAULT_SERVICE_USER_GROUPS.join(',') };
            const shown = (name: string) => { const s = settings.find(x => x.name === name); return s?.value ? s.value : `${defaults[name]} (default)`; };
            return { lines: [`Name: ${shown('API_SERVICE_USER_NAME')}`, `Groups: ${shown('API_SERVICE_USER_GROUPS')}`] };
        }
        case 'modeling':
            return { lines: [`Form rules: ${info.formRules === false ? 'off' : 'on'} · Labels: ${info.labelsOn === false ? 'off' : 'on'}`] };
        case 'itemsync': {
            const to = info.to;
            return { lines: [to ? `Sends to: ${to.adapter} ${to.target}` : 'Sends to: nowhere yet'],
                attention: !to ? 'No destination: nothing is sent until one is set' : info.messagingOn === false ? 'Needs the Messaging add-on' : undefined };
        }
        case 'models':
            return { lines: [`Form rules: ${valueOf(settings, 'FORM_RULES') === 'false' ? 'off' : 'on'}`, `Model checks on save: ${valueOf(settings, 'VERIFY_MODELS_ON_IMPORT') === 'false' ? 'off' : 'on'}`] };
        case 'ai': {
            const levels = valueOf(settings, 'AI_ACCESS');
            return { lines: [levels && levels !== 'not set' ? `AI links: ${levels}` : "AI links: as people's rights allow"] };
        }
    }
    return { lines: [] };
}

const mayChange = (viewer: Viewer, editor: Editor = 'admin') => viewer.isAdmin || (editor === 'designer' && viewer.isDesigner);

/** Each setting of a point as the page shows it to this viewer. */
export function settingsOf(point: IntegrationPoint, viewer: Viewer, env: EnvFile, appHostSettings: boolean) {
    const schema = settingsSchema().properties;
    const inFile = env.read();
    return withComposites(withOldNames(point.settings, schema, inFile).map(({ name, label, editor, main, readonly, section }) => {
        const entry = schema[name] ?? {};
        const secret = !!entry['x-secret'];
        const running = process.env[name];
        const file = inFile[name];
        // a value the site did not set: its profile's, an old name's or one that follows from another (runtime/siteSettings.ts)
        const given = file === undefined ? givenBy(name) : undefined;
        const fromEnvironment = !given && env.fromEnvironment(name);
        const byApplication = appHostSettings && HOST_SETTINGS.has(name);
        // what runs now, and whether .env holds something else that a restart will bring
        const pending = !fromEnvironment && (file ?? '') !== (env.started()[name] ?? '');
        const source = byApplication ? 'the application' : given ?? (fromEnvironment ? 'the environment' : running !== undefined && running !== '' ? '.env' : 'default');
        const replacedBy: string | undefined = entry['x-replaced-by'];
        return {
            name, label, secret, editor: editor ?? 'admin', main: !!main, readonly: !!readonly, section,
            description: plain(entry.description),
            type: entry.type, choices: entry.enum ?? (entry.type === 'boolean' ? ['true', 'false'] : null),
            default: entry.default, examples: entry.examples ?? [],
            generate: entry['x-generate'] === 'key',
            // a secret: only whether it is set
            value: secret ? undefined : running ?? '',
            set: !!running,
            fileValue: secret ? undefined : file,
            source, pending,
            // an old name (still read until 4.0): what replaces it; shown, changed by setting its new name
            ...(replacedBy ? { replacedBy } : {}),
            // (a member of a composite, such as HTTPS, stays editable: its row clears it)
            editable: mayChange(viewer, editor) && !fromEnvironment && !byApplication && !readonly
                && (!replacedBy || COMPOSITES.some(c => c.names.includes(name))),
        };
    }));
}

/**
 * An area's settings, with each old name (x-replaced-by) the site still sets after the setting that replaces it: shown,
 * read only, so what it does is in sight. One the site does not set is not shown.
 */
export function withOldNames(settings: IntegrationPoint['settings'], schema: Record<string, any>, inFile: Record<string, string>): IntegrationPoint['settings'] {
    const listed = new Set(settings.map(s => s.name));
    const out: IntegrationPoint['settings'] = [];
    for (const s of settings) {
        out.push(s);
        for (const [old, entry] of Object.entries(schema))
            if (entry['x-replaced-by'] === s.name && !listed.has(old) && (inFile[old] !== undefined || (process.env[old] && !givenBy(old)))) {
                listed.add(old);
                out.push({ name: old, label: `${old}: its old name, still read`, readonly: true, ...(s.section ? { section: s.section } : {}) });
            }
    }
    return out;
}

/**
 * When a setting is changed, its old names in .env (x-replaced-by) are taken out: the new one is what the site sets.
 */
export function withoutOldNames(changes: Record<string, string | null>, schema: Record<string, any>, inFile: Record<string, string>) {
    for (const name of Object.keys(changes))
        for (const [old, entry] of Object.entries(schema))
            if (entry['x-replaced-by'] === name && inFile[old] !== undefined && !(old in changes)) changes[old] = null;
    return changes;
}

/**
 * The changes a section's form asks for: { changes, problems }. Only the settings this viewer may change, and each
 * checked against the schema. A field left out changes nothing; empty, back to the default (a secret: kept, unless
 * `clear:` asks); `generate:` a new random key.
 */
export function changesFrom(point: IntegrationPoint, posted, viewer: Viewer, env: EnvFile, appHostSettings: boolean) {
    const schema = settingsSchema().properties;
    const inFile = env.read();
    const changes: Record<string, string | null> = {};
    // a composite's fields (Database, HTTPS, Security) as its members' values
    const { body, problems } = compositeFields(posted ?? {}, inFile);
    for (const s of settingsOf(point, viewer, env, appHostSettings)) {
        if (!s.editable) {
            // the page shows no field for it: one sent anyway is refused, not ignored
            if (['', 'generate:', 'clear:'].some(p => body[p + s.name] !== undefined))
                problems.push(`${s.label} (${s.name}): not changed here`);
            continue;
        }
        let value: string | null | undefined;
        if (s.secret) {
            if (body['generate:' + s.name]) value = crypto.randomBytes(24).toString('hex');
            else if (body['clear:' + s.name]) value = null;
            else if (String(body[s.name] ?? '') !== '') value = String(body[s.name]);
        }
        else if (body[s.name] !== undefined) {
            const v = String(body[s.name]).trim();
            value = v === '' ? null : v;
        }
        if (value === undefined || value === (inFile[s.name] ?? null)) continue;
        const problem = value === null ? null : settingProblem(value, schema[s.name]);
        if (problem) { problems.push(`${s.label} (${s.name}): ${problem}`); continue; }
        changes[s.name] = value;
    }
    withoutOldNames(changes, schema, inFile);
    // the task API's key must not be the service key (the start's checks refuse it)
    const after = { ...inFile, ...changes };
    if ('API_ACTING_USER_KEY' in changes && after.API_ACTING_USER_KEY && after.API_ACTING_USER_KEY === (after.API_KEY ?? process.env.API_KEY))
        problems.push('Task API key: must differ from the service key');
    return { changes, problems };
}
