// The host app's start: read the session and the flavor from the product's server (the host API at `api`), give each
// plugin the services the server has, load the flavor's plugins, and draw the flavor's layout. The framework's one page
// (index.html) calls it; a product passes nothing else: what differs is in the session and the flavor.
//   import { start } from '<the framework>/src/host/start.js';
//   start({ root: document.body, api: 'host/' });
import { PluginHost } from '../contract/host.js';
import { client, httpServices } from './api.js';
import { appLayout } from './app-layout.js';
import { workbenchLayout } from './workbench-layout.js';
// the widgets, defined for every plugin to use by their tags (ui-table, ui-tree…)
import '../widgets/index.js';

/** The layouts the host app has. A product may pass its own (`layouts`), such as the Workbench's fuller frame. */
export const LAYOUTS = { app: appLayout, workbench: workbenchLayout };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * The session (GET session, docs/host-api.md): whether someone is signed in, where to sign in, and the header a change
 * carries (`csrf: { cookie, header }`: the cookie's value in that header). A server without it: signed in, no header.
 */
export async function sessionOf(base, { fetch: f = globalThis.fetch.bind(globalThis) } = {}) {
  try {
    const r = await f(new URL('session', new URL(base, globalThis.location?.href ?? 'http://localhost/')).href, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (r.status === 404) return { signedIn: true };
    if (!r.ok) return { signedIn: r.status !== 401 && r.status !== 403 };
    return { signedIn: true, ...(await r.json()) };
  } catch { return { signedIn: true }; }
}

/** The headers of a change, from the session's `csrf` and the page's cookies. */
export const csrfHeaders = (csrf, doc) => (method) => {
  if (!csrf?.header || method === 'GET' || method === 'HEAD') return {};
  const m = String(doc?.cookie ?? '').match(new RegExp(`(?:^|;\\s*)${String(csrf.cookie ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`));
  return m ? { [csrf.header]: decodeURIComponent(m[1]) } : {};
};

/** `headers`: more headers for every call to the host API (see api.js, client), else the session's. */
export async function start({ root, api: base, fetch, headers, EventSourceImpl, layouts = {}, doc = root.ownerDocument } = {}) {
  const session = await sessionOf(base, { fetch });
  if (!session.signedIn) {
    // nobody signed in: where to (the session's signIn, back to this page after), and nothing else
    const back = encodeURIComponent(doc.defaultView?.location.href ?? '');
    const href = session.signIn ? String(session.signIn).replace('{return}', back) : null;
    if (session.title) doc.title = session.title;
    root.innerHTML = `<main class="ui-main ui-signin"><h1>${esc(session.title ?? 'Sign in')}</h1><p>Sign in first${href ? `: <a href="${esc(href)}">sign in</a>` : ' to the application'}.</p></main>`;
    doc.body.dataset.uiReady = 'true';
    return { signedIn: false, session };
  }
  headers ??= csrfHeaders(session.csrf, doc);
  const api = client(base, { fetch, headers });
  const flavor = await api.get('flavor');
  doc.title = flavor.title;
  if (flavor.theme === 'light' || flavor.theme === 'dark') doc.documentElement.dataset.theme = flavor.theme;
  let layout = null;
  const local = {
    navigation: { go: (a) => layout?.navigation.go(a), open: (i) => layout?.navigation.open(i), showPanel: (id) => layout?.navigation.showPanel(id), current: () => layout?.navigation.current() ?? '' },
    notify: (text, o) => layout?.notify(text, o),
  };
  const { services, forPlugin } = await httpServices(base, { fetch, headers, local, EventSourceImpl });
  const me = services.identity ? await services.identity.impl.me() : null;
  const ids = (flavor.plugins ?? []).map((p) => (typeof p === 'string' ? { id: p } : p));
  // each plugin's settings: the flavor's for it (this site's configuration), an administrator's (the server's) over them
  const settings = Object.fromEntries(await Promise.all(ids.map(async ({ id, settings: given }) => [id, { ...(given ?? {}), ...(services.settings ? await api.get(`settings/${encodeURIComponent(id)}`).catch(() => ({})) : {}) }])));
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
  return { signedIn: true, session, host, flavor, layout, me, loaded, refused, api };
}
