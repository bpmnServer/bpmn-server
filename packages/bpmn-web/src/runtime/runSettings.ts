/*
 * What runs on this server: a setting for each thing. Set in the environment, one wins; else its value here, in the
 * table's column for DEMO_MODE=true or its default.
 */
export const DEMO_MODE_SETTINGS = {
    SCRIPT_SANDBOX: true,               // scripts and expressions run in a sandbox
    SCRIPT_SANDBOX_SERVICES: false,     // with the sandbox: scripts' calls to appServices and appUtils run
    TIMERS: false,                      // timers run
    SERVICE_TASKS: false,               // service tasks and connectors run
};
const DEFAULTS = { SCRIPT_SANDBOX: false, SCRIPT_SANDBOX_SERVICES: true, TIMERS: true, SERVICE_TASKS: true };

export type RunSetting = keyof typeof DEFAULTS;

const fromEnvironment = (env: NodeJS.ProcessEnv): Record<RunSetting, string | undefined> => ({
    SCRIPT_SANDBOX: env.SCRIPT_SANDBOX,
    SCRIPT_SANDBOX_SERVICES: env.SCRIPT_SANDBOX_SERVICES,
    TIMERS: env.TIMERS,
    SERVICE_TASKS: env.SERVICE_TASKS,
});

export function runSetting(name: RunSetting, env: NodeJS.ProcessEnv = process.env): boolean {
    const value = fromEnvironment(env)[name];
    if (value)
        // SCRIPT_SANDBOX: on, with-services (and off) as well (runtime/siteSettings.ts)
        return /^(true|on\b|with-services)/i.test(value);
    return env.DEMO_MODE?.toLowerCase().startsWith('true') ? DEMO_MODE_SETTINGS[name] : DEFAULTS[name];
}
