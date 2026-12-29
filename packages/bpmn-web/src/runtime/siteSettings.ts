/**
 * Fewer settings to write (docs/design/configuration-inventory.md §7, docs/docs/settings.md): what a site sets in .env,
 * turned into what the server reads, before anything reads it. In order:
 *
 *  1. One setting for several (`ONE_FOR_SEVERAL`): AUTH, SIGNUP, EMAIL, SCRIPT_SANDBOX's three values, DATABASE's MongoDB
 *     address, SMTP_URL. Set by the site, it wins over the settings it replaces (their old names, still read until 4.0).
 *  2. SITE_PROFILE: a kind of site (production, development, try, demo, catalog) gives the settings it has values for;
 *     a value the site sets, under any name, wins.
 *  3. Renamed settings: a value under an old name is the new name's (CONNECTORS_KEY is SECRETS_KEY).
 *  4. What follows from other settings: NODE_ENV=production from APP_ENV=production, SECURE_COOKIES from an https
 *     SITE_URL (a production or test server), HTTPS from a certificate and key.
 *
 * What gave each value (`givenBy`) is kept: the Settings page says it. The start says once which old names the site
 * still uses (`oldNamesInUse`). Run again (start() does, after an application's own defaults), it changes only what is
 * still unset.
 */
type Env = Record<string, string | undefined>;

export const PROFILE_NAMES = ['production', 'development', 'try', 'demo', 'catalog'] as const;
export type ProfileName = typeof PROFILE_NAMES[number];

/** Each profile: what it is, and the values it gives (in the settings' new names). */
export const PROFILES: Record<ProfileName, { about: string; values: Record<string, string> }> = {
    production: {
        about: 'A production server: sign-in and the security rules on, no model design or test runs, no sign-up',
        values: { APP_ENV: 'production', AUTH: 'on', ENFORCE_SECURITY: 'true', DISABLE_DESIGN: 'true', SIGNUP: 'off' },
    },
    development: {
        about: "A developer's own server: email written to a file, not sent (sign-in stays on: AUTH=off to have none)",
        values: { APP_ENV: 'development', EMAIL: 'log' },
    },
    try: {
        about: 'A try site: visitors look at and change models; saving asks them to sign up (a code sent to their email) or sign in; scripts in a sandbox',
        values: { APP_ENV: 'test', APP_ENV_LABEL: 'Public trial', AUTH: 'on', ENFORCE_SECURITY: 'true', GUEST_ACCESS: 'viewer',
            SIGNUP: 'verify', SIGNUP_GROUPS: 'DESIGNER', EMAIL: 'send', SCRIPT_SANDBOX: 'on' },
    },
    demo: {
        about: 'A public demo: people sign in and use it, nobody changes it; no sign-up; scripts in a sandbox',
        values: { APP_ENV: 'test', APP_ENV_LABEL: 'Public demo', AUTH: 'on', ENFORCE_SECURITY: 'true', READ_ONLY: 'true',
            SIGNUP: 'off', SCRIPT_SANDBOX: 'on' },
    },
    catalog: {
        about: 'A catalog site: anyone reads the models; nothing runs (no timers, no service tasks), nothing changes, no administration',
        values: { APP_ENV: 'production', GUEST_ACCESS: 'true', READ_ONLY: 'true', DISABLE_ADMIN: 'true', SIGNUP: 'off',
            TIMERS: 'false', SERVICE_TASKS: 'false', SCRIPT_SANDBOX: 'on' },
    },
};

type Expansion = Record<string, string>;
/** A setting that stands for several: its values, each as the settings the server reads; the old names it replaces. */
export const ONE_FOR_SEVERAL: Record<string, { replaces: string[]; values?: Record<string, Expansion>; expand?: (value: string) => Expansion | string | null }> = {
    AUTH: {
        replaces: ['REQUIRE_AUTHENTICATION', 'ALLOW_INSECURE_NO_AUTH'],
        values: {
            on: { REQUIRE_AUTHENTICATION: 'true', ALLOW_INSECURE_NO_AUTH: 'false' },
            off: { REQUIRE_AUTHENTICATION: 'false', ALLOW_INSECURE_NO_AUTH: 'false' },
            'off-insecure': { REQUIRE_AUTHENTICATION: 'false', ALLOW_INSECURE_NO_AUTH: 'true' },
        },
    },
    SIGNUP: {
        replaces: ['DISABLE_SIGNUP', 'SIGNUP_VERIFY_EMAIL'],
        values: {
            off: { DISABLE_SIGNUP: 'true' },
            open: { DISABLE_SIGNUP: 'false', SIGNUP_VERIFY_EMAIL: 'false' },
            verify: { DISABLE_SIGNUP: 'false', SIGNUP_VERIFY_EMAIL: 'true' },
        },
    },
    EMAIL: {
        replaces: ['EMAIL_ENABLE'],
        values: { off: { EMAIL_ENABLE: 'false' }, log: { EMAIL_ENABLE: 'false', EMAIL_LOG: 'emails.log' }, send: { EMAIL_ENABLE: 'true' } },
    },
    // on, off and with-services, read as they are (runSettings.ts); its old values, true and false, too. With-services or
    // on stands for SCRIPT_SANDBOX_SERVICES as well
    SCRIPT_SANDBOX: {
        replaces: ['SCRIPT_SANDBOX_SERVICES'],
        values: { on: { SCRIPT_SANDBOX_SERVICES: 'false' }, 'with-services': { SCRIPT_SANDBOX_SERVICES: 'true' }, off: {} },
    },
    // sqlite:<file> is read as it is; a MongoDB address or memory is the database MONGO_DB_URL named
    DATABASE: {
        replaces: ['MONGO_DB_URL', 'MONGO_DB_NAME'],
        expand: v => /^(mongodb(\+srv)?:\/\/|memory$)/.test(v) ? { MONGO_DB_URL: v } : null,
    },
    SMTP_URL: {
        replaces: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER'],
        expand: v => /^smtps?:\/\/[^/@]*:[^/@]*@/.test(v)
            ? 'SMTP_URL has a password in it: the password goes in SMTP_PASSWORD, a secret. SMTP_URL not used'
            : smtpParts(v) ?? `SMTP_URL=${v} is not a mail server (smtp://account@host:587, or smtps:// for TLS from the start). Not used`,
    },
};

/** Renamed: each old name's new name, its value copied there. */
export const RENAMED: Record<string, string> = {
    CONNECTORS_KEY: 'SECRETS_KEY',
    CATALOG_SITE_URL: 'CATALOG_URL',
};

/** Old names read as they are, each with what replaces it. */
export const REPLACED: Record<string, string> = {
    ...Object.fromEntries(Object.entries(ONE_FOR_SEVERAL).flatMap(([now, s]) => s.replaces.map(old => [old, now]))),
    ...RENAMED,
    SECURE_COOKIES: 'an https SITE_URL',
    HTTPS: 'SSL_CERT_PATH and SSL_KEY_PATH, set',
    DEMO_MODE: 'SITE_PROFILE=demo, or TIMERS and SERVICE_TASKS',
};

const given = new Map<string, string>();
let oldInUse = new Map<string, string>();

/** What gave a setting its value, when the site did not set it: `the profile (try)`, `AUTH`, `CONNECTORS_KEY (its old name)`. */
export const givenBy = (name: string): string | undefined => given.get(name);
/** The old names this site sets: each with what replaces it. */
export const oldNamesInUse = (): Record<string, string> => Object.fromEntries(oldInUse);

const isSet = (env: Env, name: string) => env[name] !== undefined && env[name] !== '';
/** Set when unset; `force`: over a value of the site's (the new name over its old ones). */
const put = (env: Env, name: string, value: string, by: string, force = false) => {
    if (isSet(env, name) && (!force || given.has(name) || env[name] === value)) return;
    env[name] = value;
    given.set(name, by);
};

/** SMTP_URL (`smtp://account@host:587`, `smtps://` for TLS from the start) as the mail server's parts; null when it is not one. */
export function smtpParts(url: string): Record<string, string> | null {
    let u: URL;
    try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'smtp:' && u.protocol !== 'smtps:') return null;
    const secure = u.protocol === 'smtps:';
    return {
        SMTP_HOST: u.hostname,
        SMTP_PORT: u.port || (secure ? '465' : '587'),
        SMTP_SECURE: String(secure),
        ...(u.username ? { SMTP_USER: decodeURIComponent(u.username) } : {}),
    };
}

/** One setting's value as the settings it stands for; a line saying why not; null: read as it is. */
function expansion(name: string, value: string): Expansion | string | null {
    const s = ONE_FOR_SEVERAL[name];
    if (s.expand) return s.expand(value);
    if (s.values![value]) return s.values![value];
    if (name === 'SCRIPT_SANDBOX' && /^(true|false)$/i.test(value)) return null;
    return `${name}=${value} is not one of ${Object.keys(s.values!).join(', ')}. Not used`;
}

/**
 * The settings as the server reads them, from the site's (`env`, process.env by default, changed in place). Returns
 * what it could not use, a line each.
 */
export function applySiteSettings(env: Env = process.env): string[] {
    const problems: string[] = [];
    // the site's own: its old names, and a new name set over its old ones
    for (const [old, now] of Object.entries(REPLACED))
        if (isSet(env, old) && !given.has(old)) oldInUse.set(old, now);
    // 1. one setting for several, the site's own: over the old names
    for (const name of Object.keys(ONE_FOR_SEVERAL)) {
        if (!isSet(env, name) || given.has(name)) continue;
        const e = expansion(name, env[name]!.trim());
        if (typeof e === 'string') { problems.push(e); continue; }
        // over the settings it replaces; what else it gives (EMAIL=log's file), only where unset
        for (const [k, v] of Object.entries(e ?? {})) put(env, k, v, name, ONE_FOR_SEVERAL[name].replaces.includes(k) || k === name);
    }
    // 2. the profile: what is still unset
    const profile = (env.SITE_PROFILE ?? '').trim();
    if (profile) {
        const p = PROFILES[profile as ProfileName];
        if (!p) problems.push(`SITE_PROFILE=${profile} is not a profile: one of ${PROFILE_NAMES.join(', ')}. None applied`);
        else for (const [name, value] of Object.entries(p.values)) {
            const by = `the profile (${profile})`;
            if (!ONE_FOR_SEVERAL[name]) { put(env, name, value, by); continue; }
            // one for several: the site's own value of it wins; it is set (SCRIPT_SANDBOX is read as it is; the page shows
            // the others), then what it stands for, where the site did not set it under an old name
            if (isSet(env, name)) continue;
            put(env, name, value, by);
            const e = expansion(name, value);
            if (e && typeof e !== 'string') for (const [k, v] of Object.entries(e)) put(env, k, v, by);
        }
    }
    // 3. renamed
    for (const [old, now] of Object.entries(RENAMED))
        if (isSet(env, old) && !given.has(old)) put(env, now, env[old]!, `${old} (its old name)`);
    // 4. what follows
    if ((env.APP_ENV ?? '').toLowerCase() === 'production') put(env, 'NODE_ENV', 'production', 'APP_ENV');
    if (isSet(env, 'SSL_CERT_PATH') && isSet(env, 'SSL_KEY_PATH')) put(env, 'HTTPS', 'true', 'SSL_CERT_PATH and SSL_KEY_PATH');
    // a production or test server reached at an https address is behind something that serves HTTPS (a development one,
    // or one that declares no environment, may be reached over http while its SITE_URL is its public address)
    if (/^https:\/\//i.test(env.SITE_URL ?? '') && /^(production|test)$/i.test(env.APP_ENV ?? '') && !/^true$/i.test(env.HTTPS ?? ''))
        put(env, 'SECURE_COOKIES', 'true', 'SITE_URL (https)');
    return problems;
}

/** For tests: forget what gave the values. */
export function forgetSiteSettings() { given.clear(); oldInUse = new Map(); }
