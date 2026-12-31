// Customize: the places' tools arranged on the page itself. While on, a bar on top (Reset, Cancel, Save); every
// tool shows, outlined, a hidden one faded; a click (or Space, Enter) hides or shows it; the arrow keys or a drag
// move it within its place. Nothing else reacts to a click meanwhile. Escape cancels. Saved per workspace in this
// browser (layout.js).
import { h } from "../lib/dom.js";
import * as layout from "./layout.js";

let bar = null;

function item(target) { return target.closest?.("[data-key][data-place]"); }

function onClick(event) {
  if (!layout.customizing() || bar?.contains(event.target)) return;
  event.preventDefault();
  event.stopPropagation();
  const el = item(event.target);
  if (el) { const key = el.dataset.key; layout.toggle(el.dataset.place, key); refocus(key); }
}

function refocus(key) { queueMicrotask(() => document.querySelector(`[data-key="${CSS.escape(key)}"][data-place]`)?.focus()); }

function onKey(event) {
  if (!layout.customizing()) return;
  if (event.key === "Escape") { event.preventDefault(); stop(false); return; }
  const el = item(event.target);
  if (!el) return;
  const { place, key } = el.dataset;
  if (event.key === " " || event.key === "Enter") { event.preventDefault(); layout.toggle(place, key); refocus(key); }
  const delta = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (delta) { event.preventDefault(); layout.move(place, key, { delta }); refocus(key); }
}

let dragged = null;
function onDragStart(event) { const el = item(event.target); if (!layout.customizing() || !el) return; dragged = el.dataset; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", el.dataset.key); }
function onDragOver(event) { const el = item(event.target); if (dragged && el && el.dataset.place === dragged.place) event.preventDefault(); }
function onDrop(event) {
  const el = item(event.target);
  if (!dragged || !el || el.dataset.place !== dragged.place) return;
  event.preventDefault();
  if (el.dataset.key !== dragged.key) layout.move(dragged.place, dragged.key, { before: el.dataset.key });
  dragged = null;
}

export function start() {
  if (layout.customizing()) return;
  layout.begin();
  document.body.dataset.customizing = "on";
  bar = h("div", { class: "customize-bar", role: "toolbar", "aria-label": "Customize" },
    h("strong", {}, "Customize"),
    h("span", { class: "customize-status" }, "Click a tool to hide or show it; drag it, or use the arrow keys, to move it."),
    h("button", { type: "button", onclick: () => layout.reset() }, "Reset"),
    h("button", { type: "button", onclick: () => stop(false) }, "Cancel"),
    h("button", { type: "button", class: "customize-save", onclick: () => stop(true) }, "Save"));
  document.body.append(bar);
  queueMicrotask(() => document.querySelector("[data-key][data-place]")?.focus());
}

export function stop(keep) {
  if (!layout.customizing()) return;
  if (keep) layout.commit(); else layout.cancel();
  delete document.body.dataset.customizing;
  bar?.remove();
  bar = null;
  document.getElementById("customizeBtn")?.focus();
}

document.addEventListener("click", onClick, true);
document.addEventListener("keydown", onKey, true);
document.addEventListener("dragstart", onDragStart);
document.addEventListener("dragover", onDragOver);
document.addEventListener("drop", onDrop);
