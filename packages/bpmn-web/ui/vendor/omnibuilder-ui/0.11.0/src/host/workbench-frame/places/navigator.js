// The navigator (the left column): the tab strip above it (shown while there are two tabs or more), the active tab's content, the
// buttons below it and the line under them (the core's Settings, index status, Customize and theme; plugins'
// bottom items). Shown or hidden by its toggle or Ctrl+B, its width dragged; both remembered.
import { $, h, narrow } from "../lib/dom.js";
import { load, save } from "../lib/store.js";
import { watch } from "../registry.js";
import { workspace } from "../lib/http.js";
import { arrange, customizing, onChange, visible } from "./layout.js";
import { guarded, icon, once, wrap } from "./item.js";
import { resizable } from "./resize.js";

const shownIn = (place) => arrange(place).filter((e) => customizing() || !e.hidden);

function activeTab() {
  const tabs = visible("tabs");
  const wanted = load(`navtab:${workspace()}`);
  return tabs.find((t) => t.key === wanted) || tabs[0] || null;
}

export function selectTab(key) { save(`navtab:${workspace()}`, key); renderTabs(); }

function pane(item) {
  return once(`tab:${item.key}`, () => {
    const el = h("div", { class: "nav-pane", role: "tabpanel", id: `pane-${item.key.replace(/\W/g, "-")}`, "aria-label": item.label });
    guarded(item, "render", () => item.render(el));
    return el;
  });
}

export function renderTabs() {
  const strip = $("navTabs");
  const entries = shownIn("tabs");
  const active = activeTab();
  // Shown only when there is a choice (two tabs or more): a lone tab (the core's Files) needs no strip. Customize
  // shows it always, so a hidden tab can be shown again.
  strip.hidden = !customizing() && visible("tabs").length < 2;
  strip.replaceChildren(...entries.map((entry) => wrap("tabs", entry, h("button", {
    type: "button", role: "tab", class: `tree-tab${entry.item === active ? " active" : ""}`, "aria-selected": String(entry.item === active),
    "aria-controls": `pane-${entry.item.key.replace(/\W/g, "-")}`, dataset: { tab: entry.item.key }, onclick: () => selectTab(entry.item.key),
  }, icon(entry.item.icon), entry.item.label))));
  $("navBody").replaceChildren(...(active ? [pane(active)] : []));
}

export function renderBottom() {
  const buttons = shownIn("bottom");
  const row = $("navButtons");
  row.hidden = !buttons.length;
  row.replaceChildren(...buttons.map((entry) => wrap("bottom", entry, h("button", {
    type: "button", class: "panel-button", title: entry.item.label, dataset: { item: entry.item.key }, onclick: () => guarded(entry.item, "run", entry.item.run),
  }, h("span", { class: "panel-button-icon", "aria-hidden": "true" }, entry.item.icon || "•"), h("span", { class: "panel-button-label" }, entry.item.label)))));
  const controls = shownIn("footer");
  const line = $("navFooter");
  line.hidden = !controls.length;
  line.replaceChildren(...controls.map((entry) => wrap("footer", entry, once(entry.item.key, () => {
    const el = h("div", { class: "footer-item" });
    guarded(entry.item, "render", () => entry.item.render(el));
    return el;
  }))));
}

// ---- shown or hidden, and its width --------------------------------------------------------------------------
// On a phone it lies over the document: it starts closed, and what is chosen there, or a tap beside it, closes it;
// that is not remembered (a wide screen's choice stays).
export function setOpen(open) {
  document.body.classList.toggle("nav-collapsed", !open);
  $("navToggle").setAttribute("aria-expanded", String(open));
  if (!narrow()) save("nav-open", open);
}
const isOpen = () => !document.body.classList.contains("nav-collapsed");

export function init() {
  setOpen(!narrow() && load("nav-open", true) !== false);
  $("main").addEventListener("pointerdown", () => { if (narrow() && isOpen()) setOpen(false); });
  $("navToggle").addEventListener("click", () => setOpen(!isOpen()));
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "b") { event.preventDefault(); setOpen(!isOpen()); }
  });
  resizable({ handle: $("leftResizer"), variable: "--left-w", key: "left-w", min: 180, max: 640, side: "left" });
}

watch("tabs", renderTabs);
watch("bottom", renderBottom);
watch("footer", renderBottom);
onChange(() => { renderTabs(); renderBottom(); });
