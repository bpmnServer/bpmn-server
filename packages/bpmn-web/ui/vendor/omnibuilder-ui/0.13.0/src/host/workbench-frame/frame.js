// The frame: its places (the top bar, the navigator with its tabs and bottom bar, the main area, the right side
// panel), the router, the workspace's event stream, and the loader of the workspace's plugins. It knows no file
// format and no plugin: the core's own items and every plugin's go through the same workbench object
// (registry.js; ARCHITECTURE.md, "The client").
//
// Addresses (lib/address.js): #/<workspace>/ the home, #/<workspace>/<path> a file, #/<workspace>/?q=<text>[&scope]
// a search, #/<workspace>/:<page>[?params] a page. What an address opens shows in a document tab (places/doc-tabs.js).

import { $, esc, h, narrow } from "./lib/dom.js";
import { getJson, sendJson, setWorkspace, workspace, ws } from "./lib/http.js";
import { fileHash, homeHash, keyOf, pageHash, parse, searchHash } from "./lib/address.js";
import { dispatch, dropPlugins, homeDrawer, loadPlugins, pageOf, watch, workbenchFor } from "./registry.js";
import { app, emit, entry, nav } from "./state.js";
import * as layout from "./places/layout.js";
import { forget } from "./places/item.js";
import { renderSwitcher } from "./places/topbar.js";
import * as navigator from "./places/navigator.js";
import * as panel from "./places/panel.js";
import * as docTabs from "./places/doc-tabs.js";
import * as fileView from "./core/file-view.js";
import * as core from "./core/index.js";

// ---- addresses ----------------------------------------------------------------------------------------------
/** Goes to `hash`; with `keep`, in a kept tab. The document already shown is only kept. */
function go(hash, { keep = false } = {}) {
  const key = keyOf(parse(hash));
  if (key && docTabs.active()?.key === key && parse(location.hash).workspace === workspace()) { if (keep) docTabs.keep(); return; }
  if (keep) docTabs.keepNext(key);
  location.hash = hash;
}
nav.open = (path, options) => go(fileHash(workspace(), path), options);
nav.openPage = (id, params, options) => go(pageHash(workspace(), id, params), options);
nav.search = (q, scope) => go(searchHash(workspace(), q, scope));

// ---- the workspace ------------------------------------------------------------------------------------------
function listen() {
  app.events?.close();
  const source = new EventSource(ws("api/events"));
  const live = (on) => { if (app.live !== on) { app.live = on; emit("live"); } };
  source.onopen = () => live(true);
  source.onerror = () => live(false);
  source.onmessage = async (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    live(true);
    if (message.type === "files") {
      app.tree = await getJson(ws("api/files/tree")).catch(() => app.tree);
      emit("tree");
      docTabs.filesChanged(message.changes);
    }
    dispatch(message);
  };
  app.events = source;
}

async function openWorkspace(id) {
  setWorkspace(id);
  docTabs.useWorkspace(id);
  lastDocument = undefined;
  app.selected = null;
  app.tree = null;
  forget();
  dropPlugins();
  layout.useWorkspace(id);
  // Switching to a workspace shows the tab that was active there, as it was left (else its home).
  renderSwitcher(app.workspaces, id, (next) => { location.hash = `${homeHash(next)}${docTabs.savedActive(next) ?? ""}`; }, app.admin ? openFolder : null);
  $("subtitle").textContent = entry(id)?.name || id;
  document.title = `${entry(id)?.name || id} · MDE Workbench`;
  emit("workspace");
  emit("tree");
  // mde.json names the project's areas ("specs": "./specs"), which the navigation's "@specs" means.
  const [tree, navigation] = await Promise.all([getJson(ws("api/files/tree")), getJson(ws("api/navigation")).catch(() => ({}))]);
  const mde = (tree.children || []).some((c) => c.path === "mde.json") ? await getJson(ws("api/files/raw?path=mde.json")).catch(() => null) : null;
  app.tree = tree;
  app.areas = mde && typeof mde === "object" && !Array.isArray(mde) ? mde : null;
  app.navigation = navigation.navigation?.navigation ?? navigation.navigation ?? null;
  app.navigationSource = navigation.source ?? null;
  app.navigationErrors = navigation.errors || [];
  emit("tree");
  listen();
  await reloadPlugins();
}

/**
 * Open folder… (an admin's): the folder becomes a workspace (POST api/workspaces), or, served already, the one
 * serving it is shown; the switcher then lists it. Throws, saying why, when the folder can't be opened.
 */
async function openFolder(folder) {
  const same = (a, b) => String(a || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase() === String(b || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  let id;
  try { id = (await sendJson("POST", "api/workspaces", { folder })).id; }
  catch (error) {
    if (error.status !== 409) throw error;
    const served = (await getJson("api/workspaces")).workspaces.find((w) => same(w.folder, folder));
    if (!served) throw error;
    id = served.id;
  }
  Object.assign(app, await getJson("api/workspaces"));
  emit("workspaces");
  if (!workspace()) { location.hash = homeHash(id); location.reload(); return; }
  location.hash = homeHash(id);
}

async function reloadPlugins() {
  dropPlugins();
  forget();
  try {
    const { plugins, failed } = await loadPlugins(nav);
    app.plugins = plugins;
    app.failed = failed;
  } catch (error) { console.error("plugins", error); app.plugins = []; app.failed = []; }
  emit("plugins");
}

// ---- the main area ------------------------------------------------------------------------------------------
// The home: a plugin's (workbench.home, a landing page) when one draws it, else the core's.
async function home(el) {
  const drawer = homeDrawer();
  if (drawer) {
    el.dataset.home = drawer.key;
    try { await drawer.render(el); } catch (error) { console.error(`home ${drawer.key}`, error); el.replaceChildren(); }
    if (el.childNodes.length) return;
    delete el.dataset.home;
  }
  coreHome(el);
}

function coreHome(el) {
  const info = entry(workspace()) || {};
  const on = app.plugins.filter((p) => p.on).length;
  el.innerHTML = `<h1>${esc(info.name || workspace())}</h1><div class="path">${esc(info.folder || "")}</div>
    <dl><dt>Plugins</dt><dd>${on} on, of ${app.plugins.length}</dd><dt>Tree</dt><dd>${app.navigationSource === "default" ? "the default navigation (an MDE project's)" : app.navigationSource ? `the workspace's navigation (${esc(app.navigationSource)})` : "the whole folder (no navigation file)"}</dd><dt>Privilege</dt><dd>${esc(info.privilege || "")}</dd></dl>
    <p class="note">Choose a file in the tree, or search. ${app.plugins.length ? "" : "With no plugins, this is the core alone: files, navigation, search, events and settings."}</p>`;
}

/** A tab's view: its file, or its page. */
async function renderTab(tab, el) {
  const { path, page: id, params } = tab.address;
  if (path !== null) return fileView.show(el, path, { viewer: tab.viewer, onViewer: (key) => docTabs.chose(tab, key) });
  const page = pageOf(id);
  if (!page) { el.innerHTML = `<h1>Not found</h1><p class="empty">No page “${esc(id)}” here: the plugin that has it may be off.</p>`; return; }
  try { await page.render(el, params); }
  catch (error) { console.error(`page ${page.key}`, error); el.append(h("p", { class: "error", role: "alert" }, `${page.label} failed: ${error.message}`)); }
}

/** The active document, announced to plugins (events.on("document")) when it changes. */
let lastDocument;
function announce(tab) {
  const key = tab?.key ?? null;
  if (key === lastDocument) return;
  lastDocument = key;
  if (narrow() && tab) navigator.setOpen(false); // on a phone, the document chosen takes the screen
  const { path = null, page = null, params = {} } = tab?.address || {};
  dispatch({ type: "document", workspace: workspace(), path, page, params: page ? { ...params } : {}, kept: tab ? tab.kept : null });
}

async function route() {
  let address = parse(location.hash);
  const wanted = app.workspaces.some((w) => w.id === address.workspace) ? address.workspace : app.workspaces[0]?.id;
  if (!wanted) return;
  if (address.workspace !== wanted) { history.replaceState(null, "", homeHash(wanted)); address = parse(location.hash); }
  if (wanted !== workspace()) {
    await openWorkspace(wanted);
  }
  const isHome = address.path === null && !address.page;
  const tab = docTabs.navigate(isHome ? null : address);
  document.body.dataset.view = address.path !== null ? "file" : address.page ? `page:${address.page}` : "home";
  if (app.selected !== address.path) { app.selected = address.path; emit("selected"); }
  announce(tab);
  await docTabs.show(tab);
}

// ---- start ----------------------------------------------------------------------------------------------------
async function start() {
  navigator.init();
  panel.init();
  docTabs.init({ render: renderTab, home, open: (path, options) => nav.open(path, options) });
  core.register(workbenchFor({ id: "core" }, nav));
  try { Object.assign(app, await getJson("api/workspaces")); }
  catch (error) { $("mainViews").innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`; return; }
  emit("workspaces");
  if (!app.workspaces.length) {
    renderSwitcher([], null, () => {}, app.admin ? openFolder : null);
    $("mainViews").innerHTML = `<p class="empty">This Workbench serves no workspace you may use.</p>`;
    const signIn = core.signInLink?.("Sign in to see more");
    if (signIn) $("mainViews").firstElementChild.append(" ", signIn);
    return;
  }
  getJson("api/version").then(({ version }) => { $("subtitle").title = `mde-wb ${version}`; }).catch(() => {});
  document.addEventListener("settings-saved", async () => { docTabs.invalidate(); await reloadPlugins(); });
  window.addEventListener("hashchange", route);
  watch("home", () => { if (document.body.dataset.view === "home") docTabs.show(null); });
  await route();
  document.body.dataset.ready = "true";
}
start();
