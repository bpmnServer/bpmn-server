// The host app's side of the host API (docs/host-api.md): each service a product's server implements, as the
// interface a plugin is given (src/contract/services.js), over HTTP. `httpServices(base)` reads which services the
// server has (GET services) and returns those, each with its version.
import { catalogOver } from '../providers/catalog-client.js';

/**
 * A JSON call to the API; an answer outside 2xx throws with its status and the server's error. `headers`: more
 * headers for every call, or a function giving them each time (a product's CSRF token, read from its cookie).
 */
export function client(base, { fetch: f = globalThis.fetch.bind(globalThis), headers = {} } = {}) {
  const root = base.endsWith('/') ? base : `${base}/`;
  const url = (p) => new URL(p, typeof location !== 'undefined' ? new URL(root, location.href) : root).href;
  async function call(method, p, body) {
    const r = await f(url(p), { method, credentials: 'same-origin', headers: { accept: 'application/json', ...(typeof headers === 'function' ? headers(method) : headers), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const type = r.headers.get('content-type') || '';
    const data = r.status === 204 ? null : type.includes('json') ? await r.json() : await r.text();
    if (!r.ok) throw Object.assign(new Error((data && data.error) || `${method} ${p}: ${r.status}`), { status: r.status });
    return data;
  }
  return { url, get: (p) => call('GET', p), put: (p, b) => call('PUT', p, b), post: (p, b) => call('POST', p, b), del: (p) => call('DELETE', p) };
}

const q = (o = {}) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString(); return s ? `?${s}` : ''; };
const e = encodeURIComponent;

/**
 * The services a plugin `pluginId` is given, over the API at `base`. `navigation` and the in-page part of `notify`
 * are the host app's own (`local`); events come from one stream shared by every plugin (`stream`).
 */
export function servicesFor(api, pluginId, { local = {}, stream, me } = {}) {
  const p = e(pluginId);
  let person;
  const who = async () => (person ??= await (me ? me() : api.get('me').catch((err) => (err.status === 401 ? null : Promise.reject(err)))));
  return {
    identity: { me: () => who(), can: async (right) => { const m = await who(); return !!m && ((m.rights || []).includes(right) || (m.rights || []).includes('admin')); } },
    settings: { get: async (key) => { const all = await api.get(`settings/${p}`); return key === undefined ? all : all?.[key]; }, set: (key, value) => api.put(`settings/${p}/${e(key)}`, { value }) },
    storage: {
      get: async (id) => { try { return (await api.get(`storage/${p}/${e(id)}`))?.value ?? null; } catch (err) { if (err.status === 404) return null; throw err; } },
      put: (id, value) => api.put(`storage/${p}/${e(id)}`, { value }), list: (prefix = '') => api.get(`storage/${p}${q({ prefix })}`), remove: (id) => api.del(`storage/${p}/${e(id)}`),
    },
    files: {
      read: (path) => api.get(`files/raw${q({ path })}`), list: (folder = '') => api.get(`files/list${q({ folder })}`),
      watch: (path, listener) => stream.on('files', (m) => { if ((m.changes || []).some((c) => c.path === path)) listener({ path }); }),
    },
    events: { publish: (topic, data) => api.post('events', { topic, data }), on: (topic, listener) => stream.on(topic, (m) => listener(m.data ?? m, m.type)) },
    secrets: { get: async (name) => { try { return (await api.get(`secrets/${p}/${e(name)}`))?.value ?? null; } catch (err) { if (err.status === 404) return null; throw err; } }, set: (name, value) => api.put(`secrets/${p}/${e(name)}`, { value }), remove: (name) => api.del(`secrets/${p}/${e(name)}`) },
    http: { fetch: async (url, init = {}) => { const r = await api.post('http', { url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body ?? null }); const text = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? ''); return { status: r.status, ok: r.status >= 200 && r.status < 300, headers: r.headers ?? {}, text: async () => text, json: async () => JSON.parse(text) }; } },
    notify: { show: (text, o = {}) => local.notify?.(text, o), send: (to, text) => api.post('notify', { to, text }) },
    search: { query: (text, { limit = 20 } = {}) => api.get(`search${q({ q: text, limit })}`) },
    navigation: local.navigation,
    model: {
      entities: () => api.get('model/entities'), entity: (name) => api.get(`model/entities/${e(name)}`), query: (entity, query = {}) => api.post('model/query', { entity, query }),
      get: (entity, id) => api.get(`model/records/${e(entity)}/${e(id)}`), operation: (entity, name, input) => api.post('model/operation', { entity, name, input }),
    },
    processes: {
      models: () => api.get('processes/models'), model: (name) => api.get(`processes/models/${e(name)}`), cases: (query = {}) => api.get(`processes/cases${q(query)}`), case: (id) => api.get(`processes/cases/${e(id)}`),
      start: (model, data = {}) => api.post('processes/start', { model, data }), tasks: (query = {}) => api.get(`processes/tasks${q(query)}`), complete: (id, data = {}) => api.post(`processes/tasks/${e(id)}/complete`, { data }),
    },
    catalog: catalogOver(api),
    workspace: { info: () => api.get('workspace'), reviews: () => api.get('workspace/reviews'), annotations: (path) => api.get(`workspace/annotations${q({ path })}`), history: (path) => api.get(`workspace/history${q({ path })}`) },
  };
}

/** One event stream (GET events) for every plugin: on(topic | '*', listener) → stop. A test may pass its own source. */
export function eventStream(api, { EventSourceImpl = globalThis.EventSource } = {}) {
  const listeners = new Map();
  let source = null;
  const open = () => {
    if (source || !EventSourceImpl) return;
    source = new EventSourceImpl(api.url('events'), { withCredentials: true });
    source.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } deliver(m); };
  };
  const deliver = (m) => { for (const key of [m.type, '*']) for (const l of listeners.get(key) ?? []) { try { l(m); } catch (err) { console.error(err); } } };
  return {
    on(topic, listener) { open(); const set = listeners.get(topic) ?? new Set(); set.add(listener); listeners.set(topic, set); return () => set.delete(listener); },
    deliver,
    close() { source?.close(); source = null; },
  };
}

/**
 * The services the server at `base` has, for the PluginHost: { name: { impl, version } }. The host app's own parts
 * (navigation, the in-page notify) are passed in `local`; navigation is offered always.
 */
export async function httpServices(base, { fetch: f, headers, local = {}, EventSourceImpl, pluginId = 'host' } = {}) {
  const api = client(base, { fetch: f, headers });
  const offered = await api.get('services');
  const stream = eventStream(api, { EventSourceImpl });
  const all = servicesFor(api, pluginId, { local, stream });
  const out = {};
  for (const [name, version] of Object.entries(offered)) if (all[name] && name !== 'navigation') out[name] = { impl: all[name], version };
  if (local.navigation) out.navigation = { impl: local.navigation, version: '1.0.0' };
  return { services: out, api, stream, forPlugin: (id) => servicesFor(api, id, { local, stream }) };
}
