// Document tabs: the main area's tab bar, the files and pages one holds open (the current Workbench's doc-tabs.js,
// ported to the frame). Every address the frame opens (a file, a search, a page) is shown in a tab; the router
// (frame.js) tells this module what it opened, and this module shows it.
//
//   - A plain navigation (a tree click, a link, a search result, Back/Forward) shows the document in the one
//     *preview* tab (italic, with a 📌), replacing what it showed: walking forty files leaves one tab.
//   - A tab is *kept* (stays until closed) by its 📌, a double-click on it, a double-click in the tree, Ctrl/Cmd+click
//     or a middle click on a tree entry, a result or a link to a file, or workbench.open(path, { keep: true }). The
//     next plain navigation then opens a new preview.
//   - A document already open in a tab activates that tab.
//   - Closing (×, a middle click on the tab, Ctrl+Alt+W) the active tab activates a neighbour; closing the last shows
//     the workspace's home. The home is the first tab (🏠 Dashboard, as the Node Workbench's), always there, never
//     closed: there every other tab is inactive.
//   - Tabs that share a name say their folder. Each remembers its scroll position and its viewer choice; switching
//     back restores them. The last LIVE tabs shown keep their rendered view (hidden); the others render again when
//     shown. A file changed on disk renders its tab again.
//   - The tabs and the active one are remembered per workspace in this browser ("mde-wb:tabs:<workspace>").
//   - Keyboard: Ctrl+Alt+W closes the active tab; Ctrl+Alt+PageUp/PageDown (or ←/→) move between tabs. The bar is a
//     tablist: ←/→, Home/End move the focus, Enter or Space activates, Delete closes.
//   - Too many to fit: the bar scrolls, the active tab kept in view; ⌄ lists them all.
import { $, h } from "../lib/dom.js";
import { load, save } from "../lib/store.js";
import { popover } from "../lib/popover.js";
import { workspace } from "../lib/http.js";
import { keyOf, parse } from "../lib/address.js";
import { pageOf } from "../registry.js";
import { app, on } from "../state.js";

const MAX_TABS = 30;      // beyond, the oldest go (never the active one)
export const LIVE = 12;   // tabs whose rendered view is kept while hidden
const DOUBLE_CLICK_MS = 450;

/** @typedef {{ id: string, key: string, tail: string, address: object, kept: boolean, scroll: number, viewer: string|null, el: HTMLElement|null, used: number }} Tab */
let tabs = /** @type {Tab[]} */ ([]);
let activeId = null;
let shown = null;         // the tab whose view is on screen (null: the home)
let pendingKeep = null;   // the key the next navigation keeps (Ctrl+click, workbench.open(path, { keep }))
let seq = 0;
let clock = 0;
let renderer = async () => {};
let homeRenderer = () => {};
const homeLabel = "Dashboard";
let restoring = null;     // the tab whose scroll is being restored: scrolling meanwhile is not the reader's
let last = { id: null, at: 0 };   // the last click on a tab (a second one soon after keeps it)

const scroller = () => $("mainViews");
export const active = () => tabs.find((t) => t.id === activeId) || null;
export const list = () => tabs.map(({ key, tail, kept }) => ({ key, tail, kept }));

// ---- remembered per workspace ---------------------------------------------------------------------------------
function persist() {
  const ws = workspace();
  if (!ws) return;
  save(`tabs:${ws}`, { tabs: tabs.map(({ tail, kept, scroll, viewer }) => ({ tail, kept, scroll: Math.round(scroll || 0), viewer })), active: active()?.tail ?? null });
}
let persistTimer = 0;
const persistSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 250); };

function make(tail, kept) {
  const address = parse(`#/x/${tail}`);
  return { id: `t${++seq}`, key: keyOf(address), tail, address, kept, scroll: 0, viewer: null, el: null, used: 0 };
}

/** The workspace's tabs, as this browser remembers them; the views of the workspace left are dropped. */
export function useWorkspace(ws) {
  for (const t of tabs) t.el?.remove();
  $("mainViews").replaceChildren();
  tabs = [];
  activeId = null;
  shown = null;
  pendingKeep = null;
  const saved = load(`tabs:${ws}`, null);
  let preview = false;
  for (const s of Array.isArray(saved?.tabs) ? saved.tabs : []) {
    if (typeof s?.tail !== "string" || !s.tail) continue;
    const tab = make(s.tail, s.kept !== false);
    if (!tab.key || tabs.some((t) => t.key === tab.key)) continue;
    if (!tab.kept) { if (preview) tab.kept = true; preview = true; }      // one preview at most
    tab.scroll = Number(s.scroll) || 0;
    tab.viewer = typeof s.viewer === "string" ? s.viewer : null;
    tabs.push(tab);
  }
  renderBar();
}

/** The address (after the workspace) of the tab last active in a workspace, as this browser remembers it. */
export function savedActive(ws) {
  const saved = load(`tabs:${ws}`, null);
  return typeof saved?.active === "string" && (saved.tabs || []).some((t) => t?.tail === saved.active) ? saved.active : null;
}

// ---- what the router opened -------------------------------------------------------------------------------------
/** The next navigation to `key` opens (or makes) a kept tab. */
export function keepNext(key) { pendingKeep = key; }

/** Keeps a tab (the active one by default). */
export function keep(tab = active()) {
  if (!tab || tab.kept) return;
  tab.kept = true;
  renderBar();
  persist();
}

/**
 * The router opened `address` (null: the home): the tab that shows it, by the rules above. Returns it.
 * @returns {Tab|null}
 */
export function navigate(address) {
  const key = address ? keyOf(address) : null;
  const wantKeep = key !== null && pendingKeep === key;
  pendingKeep = null;
  if (!key) { activeId = null; renderBar(); persist(); return null; }
  const prev = active();
  let tab = tabs.find((t) => t.key === key);
  if (tab) {
    if (wantKeep) tab.kept = true;
    tab.tail = address.tail;
  } else if (wantKeep) {
    tab = make(address.tail, true);
    tabs.splice(prev ? tabs.indexOf(prev) + 1 : tabs.length, 0, tab);
  } else {
    // The preview shows it: the active tab if it is the preview, else the one preview there is (moved beside the
    // active tab), else a new preview beside the active tab.
    let preview = prev && !prev.kept ? prev : tabs.find((t) => !t.kept) || null;
    if (preview && preview !== prev) tabs.splice(tabs.indexOf(preview), 1);
    if (!preview || preview !== prev) {
      preview = preview || make(address.tail, false);
      tabs.splice(prev ? tabs.indexOf(prev) + 1 : tabs.length, 0, preview);
    }
    drop(preview);
    Object.assign(preview, make(address.tail, false), { id: preview.id });
    tab = preview;
  }
  activeId = tab.id;
  if (last.id !== tab.id) last = { id: null, at: 0 };   // another document came between: no double-click
  while (tabs.length > MAX_TABS) { const old = tabs.find((t) => t.id !== activeId); drop(old); tabs.splice(tabs.indexOf(old), 1); }
  renderBar();
  persist();
  return tab;
}

// ---- the views ---------------------------------------------------------------------------------------------------
function drop(tab) { if (tab?.el) { tab.el.remove(); tab.el = null; } if (shown === tab) shown = null; }

function viewFor(tab) {
  const kind = tab.address.path !== null ? "file" : "page";
  const el = h("div", { class: `main-view main-${kind}`, id: `docview-${tab.id}`, role: "tabpanel", "aria-labelledby": `doctab-${tab.id}`, dataset: { key: tab.key } });
  if (tab.address.page) el.dataset.page = tab.address.page;
  return el;
}

/** Restores a tab's scroll once its view has the height for it (a view may grow after it is rendered). */
function restoreScroll(tab) {
  const to = tab.scroll || 0;
  const s = scroller();
  // A view opened at its top stays where it puts itself (a link to a heading scrolls to it).
  if (!to) { if (restoring === tab) restoring = null; return; }
  restoring = tab;
  const apply = () => { if (shown === tab && restoring === tab) s.scrollTop = to; };
  apply();
  requestAnimationFrame(apply);
  setTimeout(apply, 150);
  setTimeout(() => { apply(); if (restoring === tab) restoring = null; }, 500);
}

/** Shows a tab's view (rendering it when it has none), or the home with `tab` null. */
export async function show(tab) {
  const s = scroller();
  if (shown && shown !== tab && restoring !== shown && tabs.includes(shown)) shown.scroll = s.scrollTop;
  restoring = null;
  for (const child of s.children) child.hidden = true;
  if (!tab) {
    shown = null;
    const el = h("div", { class: "main-view main-home" });
    s.querySelector(":scope > .main-home")?.remove();
    s.append(el);
    s.scrollTop = 0;
    homeRenderer(el);
    return;
  }
  s.querySelector(":scope > .main-home")?.remove();
  shown = tab;
  tab.used = ++clock;
  if (tab.el) {
    tab.el.hidden = false;
    s.scrollTop = tab.scroll || 0;
    return;
  }
  tab.el = viewFor(tab);
  s.append(tab.el);
  $(`doctab-${tab.id}`)?.setAttribute("aria-controls", tab.el.id);
  trim();
  restoring = tab;
  s.scrollTop = 0;
  await draw(tab);
  if (shown === tab) restoreScroll(tab);
}

async function draw(tab) {
  const el = tab.el;
  try { await renderer(tab, el); }
  catch (error) { console.error(`tab ${tab.key}`, error); el.append(h("p", { class: "error", role: "alert" }, error.message)); }
}

/** Keeps the LIVE most recently shown views; the others are dropped, rendered again when shown. */
function trim() {
  const live = tabs.filter((t) => t.el).sort((a, b) => b.used - a.used);
  for (const t of live.slice(LIVE)) if (t !== shown) drop(t);
}

/** The viewer chosen in a tab's file view (file-view.js asks). */
export function chose(tab, viewer) { tab.viewer = viewer; persist(); }

/** Files changed on disk: the tabs showing them (or a folder holding them) render again; hidden ones when shown. */
export async function filesChanged(changes) {
  const paths = (changes || []).map((c) => c.path).filter(Boolean);
  const hit = (t) => t.address.path !== null && paths.some((p) => p === t.address.path || p.startsWith(`${t.address.path}/`));
  for (const tab of tabs.filter((t) => t.el && hit(t))) {
    if (tab !== shown) { drop(tab); continue; }
    const s = scroller();
    const top = s.scrollTop;
    tab.el.style.minHeight = `${tab.el.offsetHeight}px`;      // the scroll stays while it renders again
    restoring = tab;
    await draw(tab);
    if (tab.el) tab.el.style.minHeight = "";
    if (shown === tab && restoring === tab) { s.scrollTop = top; tab.scroll = top; }
    if (restoring === tab) restoring = null;
  }
}

/** Every view but the one shown renders again when next shown (the plugins were reloaded). */
export function invalidate() { for (const t of tabs) if (t !== shown) drop(t); }

// ---- activating and closing ----------------------------------------------------------------------------------------
function go(tab) { location.hash = `#/${encodeURIComponent(workspace())}/${tab.tail}`; }

export function activate(tab) { if (tab && tab.id !== activeId) go(tab); }

export function close(tab) {
  const at = tabs.indexOf(tab);
  if (at < 0) return;
  const wasActive = tab.id === activeId;
  drop(tab);
  tabs.splice(at, 1);
  persist();
  if (!wasActive) { renderBar(); return; }
  const next = tabs[at] || tabs[at - 1] || null;
  activeId = null;
  renderBar();
  location.hash = next ? `#/${encodeURIComponent(workspace())}/${next.tail}` : `#/${encodeURIComponent(workspace())}/`;
}

function closeOthers() {
  for (const t of tabs.filter((x) => x.id !== activeId)) drop(t);
  tabs = tabs.filter((t) => t.id === activeId);
  renderBar();
  persist();
}

function step(delta) {
  if (!tabs.length) return;
  const at = tabs.findIndex((t) => t.id === activeId);
  const next = at < 0 ? (delta > 0 ? 0 : tabs.length - 1) : (at + delta + tabs.length) % tabs.length;
  activate(tabs[next]);
}

// ---- the bar ---------------------------------------------------------------------------------------------------------
function findNode(node, path) {
  if (!node) return null;
  if (node.path === path) return node;
  for (const child of node.children || []) if (path === child.path || path.startsWith(child.path + "/")) return findNode(child, path);
  return null;
}

/** A tab's name and icon: a file's name; a page's label (a search its question). */
export function describe(tab) {
  const { path, page, params } = tab.address;
  if (path !== null) return { title: path.split("/").pop() || path, icon: findNode(app.tree, path)?.kind === "folder" ? "📁" : "📄", where: path };
  if (page === "search") return { title: params.q ? `Search: ${params.q}` : "Search", icon: "🔍", where: tab.tail };
  const spec = pageOf(page);
  let title = spec?.label || page;
  try { if (typeof spec?.title === "function") title = String(spec.title(params || {}) || title); } catch { /* the label */ }
  return { title, icon: spec?.icon || (page === "settings" ? "⚙" : "▣"), where: tab.tail };
}

// Tabs that share a name (README in several folders) each say where they are: the fewest trailing folders of their
// path that tell them apart ("README.md · deep", "README.md · docs/archive"). A file at the root says "/".
function whereLabels(described) {
  const out = new Map();
  const groups = new Map();
  for (const t of tabs) {
    if (t.address.path === null) continue;
    const name = described.get(t).title.toLowerCase();
    groups.set(name, [...(groups.get(name) || []), t]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const dirs = group.map((t) => t.address.path.split("/").slice(0, -1).filter(Boolean));
    const longest = Math.max(1, ...dirs.map((d) => d.length));
    for (let k = 1; k <= longest; k++) {
      const labels = dirs.map((d) => (d.length ? d.slice(-k).join("/") : "/"));
      if (new Set(labels).size === labels.length || k === longest) { group.forEach((t, i) => out.set(t.id, labels[i])); break; }
    }
  }
  return out;
}

let menuPop = null;

export function renderBar() {
  const bar = $("docTabs");
  if (!bar) return;
  const strip = bar.querySelector(".doc-tabs-list");
  const hadFocus = strip.contains(document.activeElement) ? document.activeElement.dataset.tabId : null;
  const home = $("doctab-home");
  if (home) { home.classList.toggle("active", !active()); home.setAttribute("aria-current", String(!active())); }
  const described = new Map(tabs.map((t) => [t, describe(t)]));
  const where = whereLabels(described);
  const current = active();
  strip.replaceChildren(...tabs.map((t) => {
    const { title, icon } = described.get(t);
    const selected = t === current;
    const focusable = current ? selected : t === tabs[0];
    return h("div", {
      class: `doc-tab${selected ? " active" : ""}${t.kept ? "" : " preview"}`, role: "tab", id: `doctab-${t.id}`,
      "aria-selected": String(selected), "aria-controls": t.el ? `docview-${t.id}` : null, tabindex: focusable ? "0" : "-1",
      dataset: { tabId: t.id, key: t.key },
      title: `${title}\n${t.address.path ?? t.tail}${t.kept ? "" : "\nPreview: the next file you open replaces it. 📌 or double-click to keep it."}`,
    },
      h("span", { class: "doc-tab-icon", "aria-hidden": "true" }, icon),
      h("span", { class: "doc-tab-name" }, title, where.has(t.id) ? [" ", h("span", { class: "doc-tab-where" }, where.get(t.id))] : null),
      t.kept ? null : h("button", { type: "button", class: "doc-tab-keep", tabindex: "-1", title: "Keep this tab open", "aria-label": `Keep ${title} open` }, "📌"),
      h("button", { type: "button", class: "doc-tab-close", tabindex: "-1", title: "Close (Ctrl+Alt+W)", "aria-label": `Close ${title}` }, "×"));
  }));
  // The active tab in view, the bar scrolled no more than needed.
  const on = strip.querySelector(".doc-tab.active");
  if (on) {
    const left = on.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (left + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left + on.offsetWidth - strip.clientWidth;
  }
  if (hadFocus) (strip.querySelector(`[data-tab-id="${hadFocus}"]`) || on)?.focus();
  const menuButton = bar.querySelector(".doc-tabs-menu");
  menuButton.hidden = tabs.length < 2;
  if (menuButton.hidden) menuPop?.close(false);
  bar.classList.toggle("overflowing", strip.scrollWidth > strip.clientWidth + 1);
}

/** The ⌄ menu: every tab by name, then Close the other tabs. */
function fillMenu(panel) {
  const described = new Map(tabs.map((t) => [t, describe(t)]));
  const where = whereLabels(described);
  panel.replaceChildren(...tabs.map((t) => {
    const { title, icon } = described.get(t);
    return h("button", { type: "button", role: "menuitem", class: `doc-tabs-item${t.id === activeId ? " active" : ""}`, dataset: { tabId: t.id },
      onclick: () => { menuPop.close(); activate(t); } },
    `${icon} ${title}${where.has(t.id) ? ` · ${where.get(t.id)}` : ""}${t.kept ? "" : " (preview)"}`);
  }), h("div", { class: "menu-separator", role: "separator" }),
  h("button", { type: "button", role: "menuitem", class: "doc-tabs-close-others", onclick: () => { menuPop.close(); closeOthers(); } }, "Close the other tabs"));
}

// ---- a click's intent: Ctrl/Cmd+click, a middle click or a double-click keeps -------------------------------------
/** The file or page an element opens in this workspace: a tree entry, a result, a folder's entry, a frame link. */
function targetOf(el) {
  const item = el instanceof Element ? el.closest("#tree [data-file], #mainViews [data-file], #mainViews [data-open], a[href^='#/']") : null;
  if (!item || item.closest("#docTabs, #searchSuggest")) return null;
  if (item.dataset.file !== undefined || item.dataset.open !== undefined) return { path: item.dataset.file ?? item.dataset.open };
  const address = parse(item.getAttribute("href"));
  if (address.workspace !== workspace() || (address.path === null && !address.page)) return null;
  return address;
}

function openKept(target) {
  if (target.path !== null && target.path !== undefined) openFile(target.path, { keep: true });
  else location.hash = `#/${encodeURIComponent(workspace())}/${target.tail}`;
}
let openFile = () => {};

/**
 * Wires the bar and the keys. `render(tab, el)` fills a tab's view; `home(el)` the home's; `open(path, opts)` is the
 * router's.
 */
export function init({ render, home, open }) {
  renderer = render;
  homeRenderer = home;
  openFile = open;
  const main = $("main");
  // The home (the dashboard, when the views declare it) is the first tab, always there and never closed, as the Node
  // Workbench's 🏠 Dashboard: a click shows it.
  const homeTab = h("button", { type: "button", class: "doc-tab doc-tab-home", id: "doctab-home", title: "The workspace's home",
    onclick: () => { location.hash = `#/${encodeURIComponent(workspace())}/`; } },
    h("span", { class: "doc-tab-icon", "aria-hidden": "true" }, "🏠"), h("span", { class: "doc-tab-name" }, homeLabel));
  const bar = h("div", { id: "docTabs", class: "doc-tabs" }, homeTab,
    h("div", { class: "doc-tabs-list", role: "tablist", "aria-label": "Open documents" }));
  const menuButton = h("button", { type: "button", class: "doc-tabs-menu", "aria-haspopup": "menu", "aria-label": "All open documents", title: "All open documents" }, "⌄");
  const menuPanel = h("div", { class: "doc-tabs-popup", role: "menu", "aria-label": "Open documents" });
  const menuWrap = h("div", { class: "doc-tabs-menu-wrap" }, menuButton, menuPanel);
  menuPop = popover({ wrap: menuWrap, button: menuButton, panel: menuPanel, onOpen: () => fillMenu(menuPanel) });
  bar.append(menuWrap);
  main.replaceChildren(bar, h("div", { id: "mainViews", class: "main-views" }));

  const strip = bar.querySelector(".doc-tabs-list");
  const tabOf = (target) => { const el = target.closest?.(".doc-tab"); return el ? tabs.find((t) => t.id === el.dataset.tabId) : null; };
  // A click activates; a second click on the same tab soon after keeps it. Counted here, not left to dblclick: the
  // bar is drawn again between the two clicks (the activation), and the browser pairs no clicks on new elements.
  strip.addEventListener("click", (event) => {
    const tab = tabOf(event.target);
    if (!tab) return;
    if (event.target.closest(".doc-tab-close")) { close(tab); return; }
    if (event.target.closest(".doc-tab-keep")) { keep(tab); return; }
    const now = Date.now();
    if (last.id === tab.id && now - last.at < DOUBLE_CLICK_MS) { keep(tab); last = { id: null, at: 0 }; return; }
    last = { id: tab.id, at: now };
    activate(tab);
  });
  strip.addEventListener("mousedown", (event) => { if (event.button === 1) event.preventDefault(); });   // no autoscroll
  strip.addEventListener("auxclick", (event) => { const tab = event.button === 1 ? tabOf(event.target) : null; if (tab) { event.preventDefault(); close(tab); } });
  strip.addEventListener("keydown", (event) => {
    const els = [...strip.querySelectorAll(".doc-tab")];
    const at = els.indexOf(document.activeElement);
    if (at < 0) return;
    const to = { ArrowRight: (at + 1) % els.length, ArrowLeft: (at - 1 + els.length) % els.length, Home: 0, End: els.length - 1 }[event.key];
    if (to !== undefined) { event.preventDefault(); els.forEach((e, i) => e.setAttribute("tabindex", i === to ? "0" : "-1")); els[to].focus(); return; }
    const tab = tabOf(document.activeElement);
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activate(tab); }
    else if (event.key === "Delete") { event.preventDefault(); close(tab); }
  });
  strip.addEventListener("scroll", () => bar.classList.toggle("overflowing", strip.scrollWidth > strip.clientWidth + 1));
  new ResizeObserver(() => bar.classList.toggle("overflowing", strip.scrollWidth > strip.clientWidth + 1)).observe(strip);

  // Ctrl+Alt+W closes the active tab; Ctrl+Alt+PageUp/PageDown (or ←/→) move between tabs.
  document.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || !event.altKey || event.shiftKey || document.body.dataset.customizing) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === "w" || event.code === "KeyW") { event.preventDefault(); const tab = active(); if (tab) close(tab); }
    else if (key === "PageDown" || key === "ArrowRight") { event.preventDefault(); step(1); }
    else if (key === "PageUp" || key === "ArrowLeft") { event.preventDefault(); step(-1); }
  });

  // Ctrl/Cmd+click and a middle click on what opens a file or page here: a kept tab. Before the item's own handler.
  document.addEventListener("click", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.button !== 0 || document.body.dataset.customizing) return;
    const target = targetOf(event.target);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    openKept(target);
  }, true);
  document.addEventListener("auxclick", (event) => {
    if (event.button !== 1 || document.body.dataset.customizing) return;
    const target = targetOf(event.target);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    openKept(target);
  }, true);
  document.addEventListener("mousedown", (event) => { if (event.button === 1 && targetOf(event.target)) event.preventDefault(); });
  // A double-click on a file in the tree: its first click opened it in the preview; keep it.
  document.addEventListener("dblclick", (event) => {
    const item = event.target.closest?.("#tree [data-file]");
    if (item) openFile(item.dataset.file, { keep: true });
  });

  // Each tab's scroll, as the reader leaves it.
  scroller().addEventListener("scroll", () => {
    if (!shown || restoring === shown) return;
    shown.scroll = scroller().scrollTop;
    persistSoon();
  }, { passive: true });
  window.addEventListener("pagehide", persist);
  on("tree", renderBar);
  on("plugins", renderBar);
}

