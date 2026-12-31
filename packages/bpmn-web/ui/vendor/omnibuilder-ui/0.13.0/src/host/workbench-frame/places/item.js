// What every tool in a place is wrapped in: its key and place (Customize finds it by them), and while
// customizing, focus, dragging and whether it is hidden. The wrapper takes no room of its own (display: contents)
// except while customizing. A tool a contributor renders itself is rendered once per workspace and kept.
import { h } from "../lib/dom.js";
import { customizing } from "./layout.js";

const rendered = new Map();

/** Forgets the tools rendered for the workspace left. */
export const forget = () => rendered.clear();

/** The element `make()` built for this key in this workspace (built the first time). */
export function once(key, make) {
  if (!rendered.has(key)) rendered.set(key, make());
  return rendered.get(key);
}

export function wrap(place, { item, hidden }, child) {
  const on = customizing();
  return h("span", {
    class: "place-item", dataset: { key: item.key, place, registrant: item.registrant }, "data-hidden": on && hidden,
    draggable: on ? "true" : null, tabindex: on ? "0" : null, role: on ? "button" : null,
    "aria-label": on ? `${item.label}${hidden ? " (hidden)" : ""}` : null, title: on ? `${item.label}: click to ${hidden ? "show" : "hide"}` : null,
  }, child);
}

/** An icon (text: an emoji or a symbol), hidden from screen readers since the label says it. */
export const icon = (text, cls = "item-icon") => text ? h("span", { class: cls, "aria-hidden": "true" }, text) : null;

/** Runs a contributor's function, reporting what it throws. */
export async function guarded(item, what, fn) {
  try { return await fn(); } catch (error) { console.error(`${item.key} ${what}`, error); return undefined; }
}
