// A plugin of the contract (plugin.json and activate(host)) in the MDE Workbench as it is today: the Workbench gives
// each of its plugins a `workbench` object (its places and its few services); this turns that object into the
// services and the contribution kinds of the contract, so the same plugin runs there and on the host app. It imports
// nothing of the Workbench: it is given the object. Until the Workbench takes the host app itself (plan, phase 3), a
// Workbench plugin's client entry is a three-line shim:
//   import { runInWorkbench } from '<the copy of the framework>/src/host/adapters/workbench.js';
//   export const activate = (workbench) => runInWorkbench(workbench, new URL('./', import.meta.url).href);
//
// What the Workbench gives, the services offered here: identity (the signed-in person and their privilege in the
// workspace), settings (read; set in the Workbench's Settings page), storage (kept in this browser, per workspace and
// plugin), files, events (the workspace's stream, and what plugins publish in this page), navigation, notify (show).
// Not offered, so a plugin requiring them is refused, saying so: secrets, http, search, model, processes, workspace.
import { PluginHost } from '../../contract/host.js';

const PASS_THROUGH = ['headerAction', 'menu', 'tab', 'panel', 'bottomItem', 'viewer', 'pageTool', 'details', 'settingsTab', 'home'];

/** The contract's services, made of a `workbench` object. `storageArea` is localStorage in a browser. */
export function workbenchServices(wb, { storageArea = globalThis.localStorage, doc = globalThis.document, pluginId = wb.plugin } = {}) {
  const bus = new Map();
  const prefix = `omnibuilder-ui:${wb.workspace}:${pluginId}:`;
  const memory = new Map();
  const area = storageArea ?? { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k), key: (i) => [...memory.keys()][i] ?? null, get length() { return memory.size; } };
  const keys = () => { const out = []; for (let i = 0; i < area.length; i++) { const k = area.key(i); if (k?.startsWith(prefix)) out.push(k.slice(prefix.length)); } return out.sort(); };
  const read = (id) => { const v = area.getItem(prefix + id); return v === null ? null : JSON.parse(v); };
  const walk = (node, out = []) => { for (const c of node?.children ?? []) { out.push(c); walk(c, out); } return out; };
  return {
    identity: {
      me: () => ({ id: wb.you ?? 'anonymous', name: wb.you ?? 'Not signed in', rights: wb.privilege && wb.privilege !== 'none' ? [wb.privilege] : [] }),
      can: (right) => wb.may(right),
    },
    settings: {
      get: (key) => (key === undefined ? { ...wb.settings } : wb.settings[key]),
      set: async () => { throw Object.assign(new Error('in the Workbench, a plugin\'s settings are set on its Settings page'), { status: 405 }); },
    },
    storage: {
      get: async (id) => read(id),
      put: async (id, value) => { area.setItem(prefix + id, JSON.stringify(value)); },
      list: async (pre = '') => keys().filter((k) => k.startsWith(pre)).map((id) => ({ id, value: read(id) })),
      remove: async (id) => { area.removeItem(prefix + id); },
    },
    files: {
      read: async (p) => { const r = await wb.files.raw(p); if (!r.ok) throw Object.assign(new Error(`${p}: ${r.status}`), { status: r.status }); return r.text(); },
      list: async (folder = '') => {
        const f = folder.replace(/\/$/, '');
        const tree = await wb.files.tree();
        const at = f ? walk(tree).find((n) => n.path === f) : tree;
        return (at?.children ?? []).map((c) => ({ name: c.name ?? c.path.split('/').pop(), path: c.path, kind: c.children ? 'folder' : (c.kind ?? 'file') }));
      },
      watch: (p, listener) => wb.events.on('files', (m) => { if ((m.changes ?? []).some((c) => (c.path ?? c) === p)) listener({ path: p }); }),
    },
    events: {
      publish: (topic, data) => { for (const l of bus.get(topic) ?? []) l(data, topic); },
      on: (topic, listener) => {
        const set = bus.get(topic) ?? new Set(); set.add(listener); bus.set(topic, set);
        const off = wb.events.on(topic, (m) => listener(m, topic));
        return () => { set.delete(listener); off(); };
      },
    },
    navigation: {
      go: (address) => { const a = String(address); if (a.startsWith(':')) { const [page, q = ''] = a.slice(1).split('?'); wb.openPage(page, Object.fromEntries(new URLSearchParams(q))); } else wb.open(a); },
      open: (item) => { if (item?.page) wb.openPage(item.page, item.params ?? {}); else if (item?.path) wb.open(item.path, { keep: !!item.keep }); },
      showPanel: (id) => wb.showPanel(id),
      current: () => (globalThis.location ? globalThis.location.hash : ''),
    },
    notify: {
      show: (text, { kind = 'info' } = {}) => {
        if (!doc?.body) return;
        const t = doc.createElement('div');
        t.setAttribute('role', 'status');
        t.className = `ui-toast ui-toast-${kind}`;
        t.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9000;padding:8px 16px;border-radius:4px;background:var(--ui-color-surface-raised,#fff);color:var(--ui-color-text,#161616);border:1px solid var(--ui-color-border,#e0e0e0);box-shadow:var(--ui-shadow-md,0 2px 6px rgba(0,0,0,.2))';
        t.textContent = text; doc.body.append(t); setTimeout(() => t.remove(), 5000);
      },
      send: async () => { throw Object.assign(new Error('the Workbench sends no notifications'), { status: 405 }); },
    },
  };
}

/** A contribution, as the Workbench's place takes it; null when the Workbench has no place for its kind. */
function toWorkbench(kind, c, me) {
  const base = { ...c, label: c.label ?? c.id };
  if (kind === 'page') return { ...base, render: (el, params) => c.render(el, { params, me }) };
  if (PASS_THROUGH.includes(kind)) return base;
  return null;
}

/**
 * Runs the contract plugin in `folder` (its address: plugin.json there) on the Workbench object `wb`. Each
 * contribution goes to the Workbench's place for its kind (page, panel, tab, headerAction, menu, bottomItem, viewer,
 * pageTool, details, settingsTab, home), one asking for a privilege only when the person has it; `provide` becomes
 * the Workbench's provide; a command stays the plugin's (host.provided). Returns what was loaded.
 */
export async function runInWorkbench(wb, folder, { module, manifest, storageArea, doc, readJson, services: more = {} } = {}) {
  // `services`: more the site gives, such as a provider over another product (src/providers/)
  const services = { ...workbenchServices(wb, { storageArea, doc }), ...more };
  const me = services.identity.me();
  const host = new PluginHost({ services, me: () => me, settings: () => ({ ...wb.settings }), readJson });
  const forwarded = new Set(), skipped = [];
  // this host has the one plugin: every contribution it adds goes to the Workbench, once
  const unsubscribe = host.registry.subscribe(() => {
    for (const { kind, plugin: _plugin, ...c } of host.registry.all()) {
      const key = `${kind}:${c.id}`;
      if (forwarded.has(key)) continue;
      forwarded.add(key);
      if (c.privilege && !wb.may(c.privilege)) continue;
      if (kind === 'provide') { wb.provide(c.id, typeof c.value === 'function' ? c.value : () => c.value); continue; }
      if (kind === 'command') continue;
      const spec = toWorkbench(kind, c, me);
      if (!spec) { skipped.push(key); continue; }
      wb[kind](spec);
    }
  });
  const out = await host.load(module && manifest ? { manifest, module } : folder);
  return { ...out, host, skipped, stop: unsubscribe };
}
