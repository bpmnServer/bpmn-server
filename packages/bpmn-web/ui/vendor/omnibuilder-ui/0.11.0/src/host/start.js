// The host app's start: read the flavor from the product's server (the host API at `api`), give each plugin the
// services the server has, load the flavor's plugins, and draw the flavor's layout. A product's page calls it:
//   import { start } from '<the framework>/src/host/start.js';
//   start({ root: document.body, api: '/ui/host/' });
import { PluginHost } from '../contract/host.js';
import { client, httpServices } from './api.js';
import { appLayout } from './app-layout.js';
import { workbenchLayout } from './workbench-layout.js';
// the widgets, defined for every plugin to use by their tags (ui-table, ui-tree…)
import '../widgets/index.js';

/** The layouts the host app has. A product may pass its own (`layouts`), such as the Workbench's fuller frame. */
export const LAYOUTS = { app: appLayout, workbench: workbenchLayout };

/** `headers`: more headers for every call to the host API (see api.js, client). */
export async function start({ root, api: base, fetch, headers, EventSourceImpl, layouts = {}, doc = root.ownerDocument } = {}) {
  const api = client(base, { fetch, headers });
  const flavor = await api.get('flavor');
  if (flavor.theme === 'light' || flavor.theme === 'dark') doc.documentElement.dataset.theme = flavor.theme;
  let layout = null;
  const local = {
    navigation: { go: (a) => layout?.navigation.go(a), open: (i) => layout?.navigation.open(i), showPanel: (id) => layout?.navigation.showPanel(id), current: () => layout?.navigation.current() ?? '' },
    notify: (text, o) => layout?.notify(text, o),
  };
  const { services, forPlugin } = await httpServices(base, { fetch, headers, local, EventSourceImpl });
  const me = services.identity ? await services.identity.impl.me() : null;
  const ids = (flavor.plugins ?? []).map((p) => (typeof p === 'string' ? { id: p } : p));
  const settings = Object.fromEntries(await Promise.all(ids.map(async ({ id }) => [id, services.settings ? await api.get(`settings/${encodeURIComponent(id)}`).catch(() => ({})) : {}])));
  const host = new PluginHost({ services, me: () => me, settings: (id) => settings[id] ?? {}, scoped: (id) => forPlugin(id) });
  // the layout: ?layout= when the flavor lets a person switch (layouts), else the flavor's
  const asked = new URLSearchParams(doc.defaultView.location.search).get('layout');
  const name = asked && (flavor.layouts ?? []).includes(asked) ? asked : flavor.layout;
  const make = { ...LAYOUTS, ...layouts }[name] ?? appLayout;
  layout = make(root, { host, flavor, me, api });
  const loaded = [], refused = [];
  for (const { id, url } of ids) {
    try { loaded.push(await host.load(url ?? api.url(`plugins/${encodeURIComponent(id)}/`))); }
    catch (err) { refused.push({ id, reason: err.reason ?? err.message }); console.warn(`plugin ${id} refused: ${err.reason ?? err.message}`); }
  }
  await layout.draw();
  doc.body.dataset.uiReady = 'true';
  return { host, flavor, layout, me, loaded, refused, api };
}
