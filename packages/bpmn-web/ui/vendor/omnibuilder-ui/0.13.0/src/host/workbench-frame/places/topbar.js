// The top bar: the navigator's toggle, the title, the workspace switcher, and the header place (the core's search
// and who you are; plugins' header actions and menus), in the order Customize leaves them.
import { $, h } from "../lib/dom.js";
import { getJson } from "../lib/http.js";
import { popover } from "../lib/popover.js";
import { watch } from "../registry.js";
import { arrange, customizing, onChange } from "./layout.js";
import { guarded, icon, once, wrap } from "./item.js";

function action(entry) {
  const { item } = entry;
  if (item.render) return once(item.key, () => {
    const el = h("div", { class: "header-item" });
    guarded(item, "render", () => item.render(el));
    return el;
  });
  return h("button", { type: "button", class: "header-action", title: item.label, "aria-label": item.label, onclick: () => guarded(item, "run", item.run) },
    item.icon ? icon(item.icon) : item.label);
}

function menu(entry) {
  const { item } = entry;
  const button = h("button", { type: "button", class: "header-menu-btn", "aria-haspopup": "menu", title: item.label },
    icon(item.icon), h("span", {}, item.label), h("span", { class: "chevron", "aria-hidden": "true" }, "▾"));
  const list = h("div", { class: "header-menu", role: "menu", "aria-label": item.label });
  const wrap = h("div", { class: "header-menu-wrap" }, button, list);
  const pop = popover({ wrap, button, panel: list });
  for (const it of item.items) {
    if (it.separator) { list.append(h("div", { class: "menu-separator", role: "separator" })); continue; }
    list.append(it.run
      ? h("button", { type: "button", role: "menuitem", class: "menu-item", onclick: () => { pop.close(); guarded(item, it.label, it.run); } }, it.label)
      : h("div", { class: "menu-note", role: "menuitem", "aria-disabled": "true" }, it.label));
  }
  return wrap;
}

export function renderHeader() {
  const place = $("headerTools");
  const shown = arrange("header").filter((e) => customizing() || !e.hidden);
  place.replaceChildren(...shown.map((entry) => wrap("header", entry, entry.item.kind === "menu" ? menu(entry) : action(entry))));
}

/**
 * The workspace switcher: the workspaces one may use, each with its access; the current one marked. With `open`
 * (given to an admin of the process), Open folder…: a path, typed or found by browsing this machine's folders one
 * level at a time (GET api/folders), becomes a workspace: open(folder) adds it, or finds the one serving it.
 */
export function renderSwitcher(workspaces, current, choose, open = null) {
  const wrap = $("workspaceSwitcher");
  const now = workspaces.find((w) => w.id === current);
  const button = h("button", { type: "button", id: "workspaceButton", class: "project-switcher-btn", "aria-haspopup": "menu", title: now?.folder || "Switch workspace" },
    h("span", { class: "project-switcher-icon", "aria-hidden": "true" }, "📁"),
    h("span", { class: "project-switcher-label" }, now?.name || current || (open ? "Open a folder" : "No workspace")),
    h("span", { class: "chevron", "aria-hidden": "true" }, "▾"));
  const list = h("div", { class: "project-switcher-list" }, workspaces.length ? workspaces.map((w) => h("button", {
    type: "button", role: "menuitemradio", "aria-checked": String(w.id === current), class: `project-switcher-item${w.id === current ? " current" : ""}`,
    dataset: { workspace: w.id }, title: w.folder || w.id, onclick: () => { pop.close(); if (w.id !== current) choose(w.id); },
  }, h("span", { class: "project-switcher-name" }, w.name || w.id),
    h("span", { class: "project-switcher-path" }, [w.folder, `${w.privilege}`].filter(Boolean).join(" · "))))
    : h("div", { class: "project-switcher-empty" }, open ? "No workspace yet: open a folder." : "No workspace you may use."));
  const menuEl = h("div", { class: "project-switcher-menu", role: "menu", "aria-label": "Workspaces" }, list);
  if (open) menuEl.append(...opener(now, open, () => pop.close()));
  wrap.replaceChildren(button, menuEl);
  const pop = popover({ wrap, button, panel: menuEl });
}

/** Open folder…: its button, and the form it shows (the path, Go, what went wrong, the folders to browse). */
function opener(now, open, close) {
  const input = h("input", { type: "text", placeholder: "Absolute path of a folder", "aria-label": "Folder path", spellcheck: "false" });
  const go = h("button", { type: "submit" }, "Open");
  const error = h("div", { class: "project-switcher-error", role: "alert", hidden: true });
  const browse = h("div", { class: "project-switcher-browse", hidden: true });
  const say = (message) => { error.textContent = message; error.hidden = !message; };
  // The path typed wins: where browsing starts fills the field only while nothing is typed in it.
  let typed = false;
  input.addEventListener("input", () => { typed = true; });
  async function show(folder) {
    const query = folder ? `path=${encodeURIComponent(folder)}` : now?.folder ? `near=${encodeURIComponent(now.folder.replace(/[\\/][^\\/]+[\\/]?$/, ""))}` : "";
    let data;
    try { data = await getJson(`api/folders${query ? `?${query}` : ""}`); } catch (e) { say(e.message); return; }
    say("");
    if (folder || !typed) { input.value = data.path; typed = false; }
    const step = (path, label, title) => h("li", {}, h("button", { type: "button", class: "project-switcher-folder", title, onclick: () => show(path) }, label));
    browse.replaceChildren(
      h("div", { class: "project-switcher-here", title: data.path }, `${data.project ? "◆ " : ""}${data.path}`),
      data.roots.length > 1 ? h("div", { class: "project-switcher-roots" }, data.roots.map((r) => h("button", { type: "button", class: "quiet", onclick: () => show(r) }, r))) : "",
      h("ul", { class: "project-switcher-folders" },
        data.parent ? step(data.parent, "⬑ ..", `Up to ${data.parent}`) : "",
        ...data.folders.map((f) => step(f.path, `${f.project ? "◆" : "📁"} ${f.name}`, f.project ? `${f.path} (an MDE project)` : f.path)),
        data.folders.length ? "" : h("li", { class: "project-switcher-empty" }, "No folders here.")));
    browse.hidden = false;
  }
  const form = h("form", { class: "project-switcher-form", hidden: true, onsubmit: async (event) => {
    event.preventDefault();
    const folder = input.value.trim();
    if (!folder) return;
    go.disabled = true;
    try { await open(folder); close(); } catch (e) { say(e.message); } finally { go.disabled = false; }
  } }, h("div", { class: "project-switcher-path-row" }, input, go), error, browse);
  const start = h("button", { type: "button", class: "project-switcher-open", onclick: () => {
    form.hidden = false;
    start.hidden = true;
    show(null);
    input.focus();
  } }, "Open folder…");
  return [h("div", { class: "project-switcher-actions" }, start), form];
}

watch("header", renderHeader);
onChange(renderHeader);
