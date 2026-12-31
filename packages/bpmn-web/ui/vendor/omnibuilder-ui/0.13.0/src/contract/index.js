// The plugin contract: what a host and a plugin agree on (docs/architecture.md, 3–7).
export { PluginHost, PluginError } from './host.js';
export { Registry } from './registry.js';
export { manifestProblems } from './manifest.js';
export { SERVICES, SERVICE_NAMES, CORE_SERVICES, missingMethods } from './services.js';
export { KINDS, PRIVILEGES, rank } from './kinds.js';
export { parse as parseVersion, compare as compareVersions, satisfies, validRange } from './semver.js';
