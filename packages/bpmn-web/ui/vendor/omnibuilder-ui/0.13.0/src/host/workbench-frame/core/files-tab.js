// The core's Files tab, with the Node Workbench's two views, the choice kept per workspace:
//   Application  find by name, and the tree: the navigation's areas, else the whole folder. The navigation in the
//                Node Workbench's form (tabs) gives one view per tree tab (Application, Method), each of its areas
//                ("@specs": the folder mde.json names) in its order; its activity tab names the Project view. Folders open on
//                click; a file opens in the main area. "/" focuses the find box. A folder a plugin's viewer shows
//                (a custom view) also opens in the main area when clicked open.
//   Project      the project's activity: the entries plugins add (workbench.projectItem: the review plugin's Timeline
//                and Reviews…), never the files. Offered while a plugin adds one.
import { esc, h } from "../lib/dom.js";
import { workspace } from "../lib/http.js";
import { load, save } from "../lib/store.js";
import { guarded, icon, once } from "../places/item.js";
import { projectItems, viewersFor, watch } from "../registry.js";
import { app, nav, on } from "../state.js";

const open = new Set();
let filterBox = null;
let treeEl = null;
let modesEl = null;
let filterEl = null;
let projectEl = null;
const modeKey = () => `tree-mode:${workspace()}`;
/** The view shown: a tree tab of the navigation (Application, Method), or the project's activity (Project). */
function mode() {
  const wanted = load(modeKey(), null);
  if (wanted === "project" && projectItems().length) return "project";
  const trees = treeTabs();
  return (trees.find(([id]) => id === wanted) || trees[0])[0];
}
const currentTree = () => { const m = mode(); return m === "project" ? treeTabs()[0][0] : m; };

function findNode(node, path) {
  if (!node) return null;
  if (node.path === path) return node;
  for (const child of node.children || []) if (path === child.path || path.startsWith(child.path + "/")) return findNode(child, path);
  return null;
}

const plainPath = (p) => String(p || "").replace(/\\/g, "/").replace(/^\.\/?/, "").replace(/\/+$/, "");

/** Where an item's folder or file is: "@specs" is the area mde.json names (as the Node Workbench reads it), "." the
 * whole folder, anything else a path of the workspace; null when it names nothing here ("@mde-docs"). */
function located(target) {
  const t = String(target || "");
  if (!t.startsWith("@")) return plainPath(t);
  const area = app.areas?.[t.slice(1)];
  return typeof area === "string" ? plainPath(area) : null;
}

/** The node an item shows. An area mde.json names shows even while git hides what it holds (an app/ of logs only),
 * as Node's tree shows it; any other folder shows only when it exists. */
function nodeFor(target) {
  const path = located(target);
  if (path === null) return null;
  if (path === "") return app.tree;
  const node = findNode(app.tree, path);
  if (node || !String(target).startsWith("@")) return node;
  return { name: path.split("/").pop(), path, kind: "folder", children: [] };
}

/** The navigation's tabs, in the Node Workbench's form ({ tabs: [{ id, label, items | folder }] }), else null. */
export function navigationTabs() {
  const n = app.navigation;
  if (!n || typeof n !== "object" || !Array.isArray(n.tabs)) return null;
  return n.tabs.filter((t) => t && typeof t === "object").map((t) => ({
    id: String(t.id || t.label || ""), label: String(t.label || t.id || ""),
    items: t.folder ? [{ id: t.id, label: null, folder: t.folder, order: t.order }] : (Array.isArray(t.items) ? t.items : []),
  }));
}

const flat = (items) => items.flatMap((it) => (it && typeof it === "object" ? (Array.isArray(it.items) ? flat(it.items) : [it]) : []));
/** A tab is a tree when it names a folder or file; else it is the project's activity (views and lists). */
const isTree = (tab) => flat(tab.items).some((it) => it.folder !== undefined || it.file !== undefined);

/** The tree tabs the navigation offers, as [id, label]: Application (and Method) of Node's, else Application. */
function treeTabs() {
  const tabs = navigationTabs();
  const trees = tabs ? tabs.filter(isTree).map((t) => [t.id, t.label]) : [];
  return trees.length ? trees : [["application", "Application"]];
}

/** The project tab's label and the order of its entries (the activity tab's item ids). */
function activityTab() {
  const tab = navigationTabs()?.find((t) => !isTree(t));
  return { label: tab?.label || "Project", order: tab ? flat(tab.items).map((it) => String(it.id)) : [] };
}

/** The entries of one tab of the navigation, each with its label, node and order; the older form's, a map of
 * label to folder. */
function navigationAreas(tabId) {
  const tabs = navigationTabs();
  if (tabs) {
    const tab = tabs.find((t) => t.id === tabId) || tabs.find(isTree);
    if (!tab) return [];
    return flat(tab.items).filter((it) => it.folder !== undefined || it.file !== undefined).map((it) => {
      const node = nodeFor(it.folder ?? it.file);
      const whole = node === app.tree;
      return node && { label: whole && !it.label ? null : (it.label || node.name), node, order: Array.isArray(it.order) ? it.order.map(String) : [] };
    }).filter(Boolean);
  }
  const navigation = app.navigation;
  if (navigation && typeof navigation === "object" && !Array.isArray(navigation)) {
    return Object.entries(navigation).filter(([, v]) => typeof v === "string")
      .map(([label, folder]) => ({ label, node: findNode(app.tree, folder.replace(/\/$/, "")), order: [] })).filter((a) => a.node);
  }
  return [];
}

/** The areas the tree shows: the navigation's (of the tree tab chosen), else the whole workspace. */
export function areas(tabId = currentTree()) {
  const list = navigationAreas(tabId);
  return list.length ? list : [{ label: null, node: app.tree, order: [] }];
}

/** A folder's children in an item's order: the names it lists first, as listed ("*" the rest, in their order). */
function ordered(children, order) {
  if (!order?.length) return children;
  const rest = order.indexOf("*");
  const rank = (c) => { const i = order.indexOf(c.name); return i >= 0 ? i : (rest >= 0 ? rest : order.length); };
  return children.map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([c]) => c);
}

function renderModes() {
  if (!modesEl) return;
  const modes = [...treeTabs(), ...(projectItems().length ? [["project", activityTab().label]] : [])];
  modesEl.hidden = modes.length < 2;
  if (modes.length < 2) return;
  const current = mode();
  modesEl.innerHTML = modes.map(([id, label]) => `<button type="button" role="tab" class="tree-mode${id === current ? " active" : ""}" data-mode="${esc(id)}" aria-selected="${id === current}">${esc(label)}</button>`).join("");
}

const matches = (node, filter) => !filter || node.name.toLowerCase().includes(filter) || (node.children || []).some((c) => matches(c, filter));

function renderNode(node, filter) {
  if (!matches(node, filter)) return "";
  if (node.kind === "folder") {
    const isOpen = Boolean(filter) || open.has(node.path);
    const children = isOpen ? `<ul role="group">${(node.children || []).map((c) => renderNode(c, filter)).join("")}</ul>` : "";
    return `<li role="none"><button class="folder${isOpen ? " open" : ""}" data-folder="${esc(node.path)}" aria-expanded="${isOpen}">${esc(node.name)}</button>${children}</li>`;
  }
  const sel = node.path === app.selected;
  return `<li role="none"><button class="file${sel ? " selected" : ""}" data-file="${esc(node.path)}"${sel ? ' aria-current="page"' : ""}>${esc(node.name)}</button></li>`;
}

/** The Project view: each plugin's entry, a link (run) or drawn by the plugin (render, once per workspace). */
function renderProject() {
  const order = activityTab().order;
  const rank = (item) => { const i = order.indexOf(item.id); return i >= 0 ? i : order.length; };
  const items = projectItems().map((item, i) => [item, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([item]) => item);
  projectEl.replaceChildren(...items.map((item) => {
    if (item.render) return once(`project:${item.key}`, () => {
      const el = h("div", { class: "project-entry", dataset: { item: item.key } });
      guarded(item, "render", () => item.render(el));
      return el;
    });
    return h("button", { type: "button", class: "project-entry project-link", dataset: { item: item.key }, onclick: () => guarded(item, "run", () => item.run()) },
      icon(item.icon), h("span", {}, item.label));
  }));
}

function renderTree() {
  if (!treeEl) return;
  renderModes();
  const project = mode() === "project";
  filterEl.hidden = project; treeEl.hidden = project; projectEl.hidden = !project;
  if (project) { renderProject(); return; }
  if (!app.tree) { treeEl.innerHTML = `<p class="empty">Loading…</p>`; return; }
  const filter = filterBox.value.trim().toLowerCase();
  treeEl.innerHTML = areas().map(({ label, node, order }) => {
    const children = ordered(node.children || [], order);
    if (label === null) return `<ul>${children.map((c) => renderNode(c, filter)).join("")}</ul>`;
    if (node.kind === "file") return filter && !`${label} ${node.name}`.toLowerCase().includes(filter) ? "" : `<ul><li><button class="area file-area${node.path === app.selected ? " selected" : ""}" data-file="${esc(node.path)}">${esc(label)}</button></li></ul>`;
    const isOpen = Boolean(filter) || open.has(node.path);
    return `<ul><li><button class="area folder${isOpen ? " open" : ""}" data-folder="${esc(node.path)}" aria-expanded="${isOpen}">${esc(label)}</button>${isOpen ? `<ul>${children.map((c) => renderNode(c, filter)).join("")}</ul>` : ""}</li></ul>`;
  }).join("") || `<p class="empty">No files.</p>`;
}

/** Whether a plugin's viewer (not the core's listing) shows this folder. */
function shownByPlugin(path) {
  const stat = { path, name: path.split("/").pop(), kind: "folder", size: 0 };
  return viewersFor(stat).some((v) => v.registrant !== "core");
}

/** Opens the folders holding a path, so the tree shows it. */
function reveal(path) {
  if (!path) return;
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) open.add(parts.slice(0, i).join("/"));
}

/** The tab's content, in its element (once per workspace). */
export function render(el) {
  open.clear();
  filterBox = h("input", { type: "search", id: "treeFilter", placeholder: "Find by name…  ( / )", "aria-label": "Find a file by name", autocomplete: "off" });
  treeEl = h("nav", { id: "tree", class: "frame-tree", "aria-label": "Files" });
  modesEl = h("div", { class: "tree-modes", role: "tablist", "aria-label": "What the navigator shows", hidden: "" });
  projectEl = h("nav", { id: "project", class: "frame-project", "aria-label": "Project", hidden: "" });
  modesEl.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mode]");
    if (!button || button.dataset.mode === mode()) return;
    save(modeKey(), button.dataset.mode);
    renderTree();
  });
  filterBox.addEventListener("input", renderTree);
  filterBox.addEventListener("keydown", (e) => { if (e.key === "Escape" && filterBox.value) { e.stopPropagation(); filterBox.value = ""; renderTree(); } });
  treeEl.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.folder !== undefined) {
      const p = button.dataset.folder;
      const opening = !open.has(p);
      if (opening) open.add(p); else open.delete(p);
      renderTree();
      treeEl.querySelector(`[data-folder="${CSS.escape(p)}"]`)?.focus();
      if (opening && shownByPlugin(p)) nav.open(p);
    } else nav.open(button.dataset.file);
  });
  filterEl = h("div", { class: "tree-filter", role: "search" }, filterBox);
  el.append(modesEl, filterEl, treeEl, projectEl);
  reveal(app.selected);
  renderTree();
}

on("tree", renderTree);
watch("project", renderTree);
on("selected", () => { reveal(app.selected); renderTree(); });
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest?.("input, textarea, select, [contenteditable]") || !filterBox?.isConnected) return;
  event.preventDefault();
  filterBox.focus();
});
