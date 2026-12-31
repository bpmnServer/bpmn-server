// The host services (docs/architecture.md, 5): what a host gives a plugin in host.services, each versioned. A host
// implements each one it offers over its own server; the conformance kit checks that every method named here is there.
// A method returns a value or a Promise of one; the host's server checks every call against the person's rights.

export const SERVICES = Object.freeze({
  // core: every host provides them
  identity: { version: '1.0.0', core: true, methods: ['me', 'can'], says: 'the person: me() → { id, name, roles, rights }; can(right) → whether they have it' },
  settings: { version: '1.0.0', core: true, methods: ['get', 'set'], says: "the plugin's own settings: get(key?) → a value, or all; set(key, value) for an admin" },
  storage: { version: '1.0.0', core: true, methods: ['get', 'put', 'list', 'remove'], says: "the plugin's own records: get(id), put(id, value), list(prefix?) → [{ id, value }], remove(id)" },
  files: { version: '1.0.0', core: true, methods: ['read', 'list', 'watch'], says: "the project's files, read: read(path) → text, list(folder) → [{ name, path, kind }], watch(path, listener) → stop" },
  events: { version: '1.0.0', core: true, methods: ['publish', 'on'], says: "the host's event stream: publish(topic, data); on(topic, listener) → stop" },
  secrets: { version: '1.0.0', core: true, methods: ['get', 'set', 'remove'], says: "the plugin's sealed values: get(name), set(name, value), remove(name)" },
  http: { version: '1.0.0', core: true, methods: ['fetch'], says: 'calls to the addresses an admin allows, through the host: fetch(url, init) → { status, ok, headers, text(), json() }' },
  notify: { version: '1.0.0', core: true, methods: ['show', 'send'], says: 'a message: show(text, { kind }) in the page; send(to, text) to a person' },
  search: { version: '1.0.0', core: true, methods: ['query'], says: "the host's search: query(text, { limit }) → [{ title, href, kind, text }]" },
  navigation: { version: '1.0.0', core: true, methods: ['go', 'open', 'showPanel', 'current'], says: 'go(address), open(item), showPanel(id), current() → the address' },
  // domain: a host provides the ones its product has, or reaches another product for them by protocol
  model: { version: '1.0.0', core: false, methods: ['entities', 'entity', 'query', 'get', 'operation'], says: 'entities() → [{ name, title }]; entity(name) → { name, fields }; query(entity, query) → { records, total }; get(entity, id); operation(entity, name, input)' },
  processes: { version: '1.0.0', core: false, methods: ['models', 'model', 'cases', 'case', 'start', 'tasks', 'complete'], says: 'models() → [{ name, title }]; model(name) → { name, xml }; cases(query); case(id); start(model, data) → the case; tasks(query); complete(taskId, data)' },
  catalog: { version: '1.0.0', core: false, methods: ['list', 'diagram', 'simulate', 'run', 'history', 'policy', 'policyHistory', 'href'], says: "a model catalog, read only: list() → { models, policies, tryUrl }; diagram(name) → SVG text; simulate(name, scenario) → { scenario, ok, error, steps, runId }; run(runId) → { selectedRun }; history(name) → { versions }; policy(name); policyHistory(name) → { versions }; href(kind, …) → the address of a file, report, take, run or version page" },
  workspace: { version: '1.0.0', core: false, methods: ['info', 'reviews', 'annotations', 'history'], says: 'info() → { id, title }; reviews(); annotations(path); history(path)' },
});

export const SERVICE_NAMES = Object.freeze(Object.keys(SERVICES));
export const CORE_SERVICES = Object.freeze(SERVICE_NAMES.filter((s) => SERVICES[s].core));

/** The methods `impl` lacks for service `name` (an unknown service: every one). */
export function missingMethods(name, impl) {
  const def = SERVICES[name];
  if (!def) return ['(not a service)'];
  return def.methods.filter((m) => typeof impl?.[m] !== 'function');
}
