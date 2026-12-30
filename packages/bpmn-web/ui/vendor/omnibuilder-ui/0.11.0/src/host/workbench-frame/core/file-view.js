// A file in the main area: its title and path, the viewer that shows it, and, when several viewers match it, a
// switch between them ("As is", the core's, among them), the last choice remembered per extension. With no
// plugin's viewer, the core's As is view: text as text with line numbers, an image as an image, a folder its
// entries, anything else its details and a Download link. Knowing a format is a viewer's.
import { esc, h, size } from "../lib/dom.js";
import { getJson, workspace, ws } from "../lib/http.js";
import { load, save } from "../lib/store.js";
import { dispatch, pageToolsFor, viewersFor, watch } from "../registry.js";
import * as stack from "./page-stack.js";
import { app, nav } from "../state.js";

const TEXT_LIMIT = 2 * 1024 * 1024;   // larger files are offered for download only
const extension = (name) => { const m = /\.([^./]+)$/.exec(name); return m ? m[1].toLowerCase() : ""; };

function findNode(node, path) {
  if (!node) return null;
  if (node.path === path) return node;
  for (const child of node.children || []) if (path === child.path || path.startsWith(child.path + "/")) return findNode(child, path);
  return null;
}

// ---- the page tools: each file's toolbar holds the tools that take it (pageTool), drawn again when they change ----
const toolbars = new Map();   // the tools element of each file shown → its file

function drawTools(el, file) {
  if (!el) return;
  const offered = pageToolsFor(file.stat);
  el.hidden = !offered.length;
  el.replaceChildren(...offered.map((tool) => {
    const button = h("button", { type: "button", class: "page-tool", title: tool.label, "aria-label": tool.label, dataset: { tool: tool.key } },
      tool.icon ? h("span", { class: "page-tool-icon", "aria-hidden": "true" }, tool.icon) : tool.label);
    const ctx = { ...file, button };
    const press = () => { if (!tool.pressed) return; let on = false; try { on = Boolean(tool.pressed(ctx)); } catch { /* not pressed */ } button.setAttribute("aria-pressed", String(on)); };
    press();
    button.addEventListener("click", async () => {
      try { await tool.run(ctx); } catch (error) { console.error(`page tool ${tool.key}`, error); }
      for (const [other, f] of toolbars) if (other.isConnected) drawTools(other, f); else toolbars.delete(other);
    });
    return button;
  }));
}

watch("page", () => { for (const [el, file] of toolbars) if (el.isConnected) drawTools(el, file); else toolbars.delete(el); });

/** The core's As is view. */
export async function asIs(el, stat) {
  const url = ws(`api/files/raw?path=${encodeURIComponent(stat.path)}`);
  if (stat.kind === "folder") {
    const node = findNode(app.tree, stat.path);
    el.innerHTML = `<ul class="folder-list">${(node?.children || []).map((c) => `<li><button type="button" class="${c.kind}" data-open="${esc(c.path)}">${esc(c.name)}${c.kind === "folder" ? "/" : ""}</button></li>`).join("") || `<li class="empty">An empty folder.</li>`}</ul>`;
    el.querySelector(".folder-list").addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) nav.open(b.dataset.open); });
    return;
  }
  const meta = `<div class="path">${esc(stat.path)} · ${size(stat.size)} · ${new Date(stat.modified).toLocaleString()} · <a href="${esc(url)}" download="${esc(stat.name)}">Download</a></div>`;
  if (stat.size > TEXT_LIMIT) { el.innerHTML = `${meta}<p class="note">Too large to show here (over ${size(TEXT_LIMIT)}).</p>`; return; }
  const response = await fetch(url);
  if (!response.ok) { el.innerHTML = `${meta}<p class="error" role="alert">${response.status} ${esc(response.statusText)}</p>`; return; }
  const type = response.headers.get("content-type") || "";
  if (type.startsWith("image/")) { el.innerHTML = `${meta}<div class="image"><img src="${esc(url)}" alt="${esc(stat.name)}"></div>`; return; }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.subarray(0, 8192).includes(0)) { el.innerHTML = `${meta}<p class="note">A binary file: download it to open it.</p>`; return; }
  const lines = new TextDecoder().decode(bytes).replace(/\n$/, "").split("\n");
  el.innerHTML = `${meta}<div class="text-file"><pre class="gutter" aria-hidden="true">${lines.map((_, i) => i + 1).join("\n")}</pre><pre class="text">${esc(lines.join("\n"))}</pre></div>`;
}

/**
 * The file at `path`, shown in `el` (its tab's view in the main area). `viewer`: the viewer this tab chose (else the
 * last chosen for the extension); `onViewer(key)` hears a new choice; `inStack`: shown in a pane of stacked pages
 * (no stack of its own).
 */
export async function show(el, path, { viewer = null, onViewer = () => {}, inStack = false } = {}) {
  let stat;
  try { stat = await getJson(ws(`api/files/stat?path=${encodeURIComponent(path)}`)); }
  catch (error) { el.innerHTML = `<div class="doc-toolbar"><strong class="doc-title">${esc(path.split("/").pop())}</strong></div><p class="error" role="alert">${esc(error.message)}</p>`; return; }
  const viewers = viewersFor(stat);
  const remembered = load(`viewer:${extension(stat.name) || stat.kind}`);
  let chosen = viewers.find((v) => v.key === viewer) || viewers.find((v) => v.key === remembered) || viewers[0];
  const body = h("div", { class: "doc-body" });
  const crumbs = stat.path.split("/");
  const switcher = viewers.length > 1 ? h("div", { class: "viewer-switch", role: "radiogroup", "aria-label": "Show as" }) : null;
  let drawn = null;
  const tools = h("div", { class: "page-tools", role: "toolbar", "aria-label": "Page tools" });
  const file = { path: stat.path, stat, element: () => drawn };
  // A page in a stacked pane has no tools: the document (the first page) is what they, the side panel and notes follow.
  if (!inStack) { toolbars.set(tools, file); drawTools(tools, file); } else tools.hidden = true;
  el.replaceChildren(
    h("div", { class: "doc-toolbar" },
      h("div", { class: "doc-toolbar-titles" },
        h("h1", { class: "doc-title" }, stat.name),
        h("nav", { class: "doc-breadcrumb", "aria-label": "Breadcrumb" }, crumbs.map((part, i) => h("span", {}, i ? " / " : "", part)))),
      switcher, tools),
    inStack ? body : stack.around(body, stat.path));

  async function render() {
    if (switcher) switcher.replaceChildren(...viewers.map((v) => h("button", {
      type: "button", role: "radio", "aria-checked": String(v === chosen), class: `viewer-option${v === chosen ? " active" : ""}`, dataset: { viewer: v.key },
      onclick: () => { if (v === chosen) return; chosen = v; save(`viewer:${extension(stat.name) || stat.kind}`, v.key); onViewer(v.key); render(); },
    }, v.label)));
    const target = h("div", { class: "viewer", dataset: { viewer: chosen.key } });
    drawn = null;
    body.replaceChildren(target);
    try { await chosen.render(target, stat, chosen.workbench); }
    catch (error) {
      console.error(`viewer ${chosen.key}`, error);
      target.append(h("p", { class: "error", role: "alert" }, `${chosen.label} could not show this file: ${error.message}`));
      return;
    }
    // Plugins hear that a file was drawn, and where (events.on("rendered")): to mark it up, never to change it.
    drawn = target;
    if (!inStack) drawTools(tools, file);
    if (target.isConnected) dispatch({ type: "rendered", workspace: workspace(), path: stat.path, viewer: chosen.key, element: target });
  }
  await render();
}
