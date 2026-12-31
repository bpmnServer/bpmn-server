// The right side panel: plugins' panels, switched by tabs; hidden when there is none. Collapsed and expanded by
// its buttons, its width dragged; both remembered in this browser.
import { $, h, narrow } from "../lib/dom.js";
import { load, save } from "../lib/store.js";
import { placeHooks, watch } from "../registry.js";
import { workspace } from "../lib/http.js";
import { arrange, customizing, onChange, visible } from "./layout.js";
import { guarded, once, wrap } from "./item.js";
import { resizable } from "./resize.js";

function active() {
  const panels = visible("panel");
  const wanted = load(`panel-tab:${workspace()}`);
  return panels.find((p) => p.key === wanted) || panels[0] || null;
}

export function select(key) { save(`panel-tab:${workspace()}`, key); render(); }

export function render() {
  const entries = arrange("panel").filter((e) => customizing() || !e.hidden);
  const now = active();
  document.body.classList.toggle("no-panel", !entries.length);
  $("panelTabs").replaceChildren(...entries.map((entry) => wrap("panel", entry, h("button", {
    type: "button", role: "tab", class: `right-tab${entry.item === now ? " active" : ""}`, "aria-selected": String(entry.item === now),
    dataset: { panel: entry.item.key }, onclick: () => select(entry.item.key),
  }, entry.item.label))));
  $("panelBody").replaceChildren(...(now ? [once(`panel:${now.key}`, () => {
    const el = h("div", { class: "panel-pane", role: "tabpanel", "aria-label": now.label });
    guarded(now, "render", () => now.render(el));
    return el;
  })] : []));
}

export function setOpen(open) {
  document.body.classList.toggle("right-collapsed", !open);
  $("panelCollapse").setAttribute("aria-expanded", String(open));
  $("panelExpand").setAttribute("aria-expanded", String(open));
  if (!narrow()) save("panel-open", open);
}

export function init() {
  // On a phone it lies over the document, so it starts closed there (the « button opens it).
  setOpen(!narrow() && load("panel-open", true) !== false);
  $("panelCollapse").addEventListener("click", () => { setOpen(false); $("panelExpand").focus(); });
  $("panelExpand").addEventListener("click", () => { setOpen(true); $("panelCollapse").focus(); });
  resizable({ handle: $("rightResizer"), variable: "--right-w", key: "right-w", min: 220, max: 800, side: "right" });
}

watch("panel", render);
placeHooks.showPanel = (key) => { setOpen(true); select(key); };
onChange(render);
