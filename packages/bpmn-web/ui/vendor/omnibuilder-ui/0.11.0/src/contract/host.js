// The plugin host (docs/architecture.md, 6): reads a plugin's manifest, checks the framework's version and the
// services it requires, imports its entry and calls activate(host) with what it may use; turning it off calls what
// activate returned and drops its contributions. A host app, the stand-in host and each product's host are this.
import { manifestProblems } from './manifest.js';
import { satisfies } from './semver.js';
import { missingMethods, SERVICES } from './services.js';
import { Registry } from './registry.js';
import { VERSION } from '../index.js';

export class PluginError extends Error {
  constructor(pluginId, reason) { super(`${pluginId}: ${reason}`); this.plugin = pluginId; this.reason = reason; }
}

export class PluginHost {
  #services; #plugins = new Map(); #importer; #reader; #settings; #me; #scoped;

  /**
   * @param {object} o
   * @param {Record<string, { version: string, impl: object } | object>} o.services the host's services: each its
   *   implementation, with the version it implements (the framework's service version when not given)
   * @param {() => object} [o.me] the person, as identity.me() says them (for privileges and when)
   * @param {(pluginId: string) => object} [o.settings] a plugin's settings
   * @param {(url: string) => Promise<object>} [o.import] how an entry module is loaded (import())
   * @param {(url: string) => Promise<object>} [o.readJson] how a manifest is read (fetch)
   * @param {string} [o.version] the framework version the host is (this release's)
   * @param {(pluginId: string) => Record<string, object>} [o.scoped] each plugin's own implementations of services that
   *   are per plugin (its settings, storage, secrets over the server), in place of the shared ones
   */
  constructor({ services = {}, me = () => null, settings = () => ({}), import: importer = (u) => import(u), readJson, version = VERSION, scoped = null } = {}) {
    this.version = version;
    this.registry = new Registry();
    this.#services = new Map();
    for (const [name, s] of Object.entries(services)) {
      const entry = s && typeof s === 'object' && 'impl' in s ? s : { impl: s, version: SERVICES[name]?.version ?? '1.0.0' };
      this.#services.set(name, entry);
    }
    this.#me = me; this.#settings = settings; this.#importer = importer; this.#scoped = scoped;
    this.#reader = readJson ?? (async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
  }

  /** A service's implementation, as a plugin is given it (null when the host has not got it). */
  serviceImpl(name) { return this.#services.get(name)?.impl ?? null; }

  /** The services this host offers: name → version. */
  services() { return Object.fromEntries([...this.#services].map(([n, s]) => [n, s.version])); }

  /** Whether a host's service implements every method of its interface; the missing ones. */
  serviceProblems() {
    const out = [];
    for (const [name, s] of this.#services) {
      if (!SERVICES[name]) { out.push(`${name}: not a service of the framework`); continue; }
      const missing = missingMethods(name, s.impl);
      if (missing.length) out.push(`${name}: no ${missing.join(', ')}`);
    }
    return out;
  }

  /** Why a manifest cannot load here (null when it can): its problems, the framework's version, a service missing or of another version. */
  refusal(manifest) {
    const problems = manifestProblems(manifest);
    if (problems.length) return `its manifest: ${problems.join('; ')}`;
    if (!satisfies(this.version, manifest.framework)) return `it needs the framework ${manifest.framework}; this host is ${this.version}`;
    for (const [name, range] of Object.entries(manifest.services?.requires || {})) {
      const s = this.#services.get(name);
      if (!s) return `it requires the ${name} service, which this host has not got`;
      if (!satisfies(s.version, range)) return `it requires ${name} ${range}; this host's is ${s.version}`;
    }
    return null;
  }

  /**
   * Load a plugin from its folder's address (`<base>/plugin.json`, its entry beside it), or from a manifest and a
   * module given directly ({ manifest, module }). Refused with a PluginError saying why; loaded once.
   */
  async load(source) {
    let manifest, module, base = null;
    if (typeof source === 'string') {
      base = source.endsWith('/') ? source : `${source}/`;
      try { manifest = await this.#reader(new URL('plugin.json', toUrl(base)).href); } catch (e) { throw new PluginError(base, `its plugin.json could not be read (${e.message})`); }
    } else ({ manifest, module } = source);
    const id = manifest?.id ?? String(source);
    if (this.#plugins.has(id)) throw new PluginError(id, 'it is loaded already');
    const why = this.refusal(manifest);
    if (why) throw new PluginError(id, why);
    if (!module) {
      try { module = await this.#importer(new URL(manifest.entry || 'index.js', toUrl(base)).href); } catch (e) { throw new PluginError(id, `its entry could not be loaded (${e.message})`); }
    }
    if (typeof module?.activate !== 'function') throw new PluginError(id, 'its entry exports no activate(host)');
    const record = { manifest, base, removers: [], deactivate: null, active: false };
    this.#plugins.set(id, record);
    try {
      const out = await module.activate(this.#apiFor(manifest, record));
      record.deactivate = typeof out === 'function' ? out : typeof out?.deactivate === 'function' ? out.deactivate : null;
      record.active = true;
    } catch (e) {
      this.registry.removePlugin(id);
      this.#plugins.delete(id);
      throw new PluginError(id, `its activate failed (${e.message})`);
    }
    return { id, version: manifest.version, contributions: this.registry.ofPlugin(id).length };
  }

  /** Turn a plugin off: what activate returned is called, and its contributions are dropped. */
  async unload(id) {
    const r = this.#plugins.get(id);
    if (!r) return false;
    try { await r.deactivate?.(); } finally {
      this.registry.removePlugin(id);
      this.#plugins.delete(id);
    }
    return true;
  }

  /** The plugins loaded: id, version, title. */
  plugins() { return [...this.#plugins.values()].map((r) => ({ id: r.manifest.id, version: r.manifest.version, title: r.manifest.title })); }

  /** What a plugin's activate is given: only the services its manifest names, its settings, the person, contribute. */
  #apiFor(manifest, record) {
    const named = { ...(manifest.services?.optional || {}), ...(manifest.services?.requires || {}) };
    const services = {}, own = this.#scoped?.(manifest.id) ?? {};
    for (const [name, range] of Object.entries(named)) {
      const s = this.#services.get(name);
      if (s && satisfies(s.version, range)) services[name] = own[name] ?? s.impl;
    }
    const declared = new Set((manifest.contributes || []).map((c) => `${c.kind}:${c.id}`));
    const privileges = { ...Object.fromEntries((manifest.contributes || []).filter((c) => c.privilege).map((c) => [c.id, c.privilege])), ...(manifest.privileges || {}) };
    return Object.freeze({
      plugin: Object.freeze({ id: manifest.id, version: manifest.version, base: record.base }),
      framework: this.version,
      services: Object.freeze(services),
      settings: this.#settings(manifest.id) ?? {},
      me: this.#me(),
      /** Add a contribution the manifest declares (contributes: kind and id); returns a function that takes it away. */
      contribute: (kind, contribution) => {
        if (!declared.has(`${kind}:${contribution?.id}`)) throw new Error(`${kind} ${contribution?.id} is not in its manifest's contributes`);
        const privilege = contribution.privilege ?? privileges[contribution.id];
        const remove = this.registry.add(manifest.id, kind, privilege ? { ...contribution, privilege } : contribution);
        record.removers.push(remove);
        return remove;
      },
      /** A contribution another plugin provides (kind provide), by id: its value. */
      provided: (id) => this.registry.get('provide', id)?.value ?? null,
    });
  }
}

function toUrl(base) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(base)) return base;
  if (typeof location !== 'undefined') return new URL(base, location.href).href;
  return new URL(base, 'file:///').href;
}
