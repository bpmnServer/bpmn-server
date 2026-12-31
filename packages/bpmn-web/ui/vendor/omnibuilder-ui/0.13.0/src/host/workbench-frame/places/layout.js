// The arrangement of the places' tools: their order and which are hidden, per place, saved in this browser per
// workspace ("mde-wb:layout:<workspace>"; Customize changes it). While customizing, a working copy is changed and
// every tool shows, a hidden one marked; Save keeps it, Cancel drops it.
import { load, save } from "../lib/store.js";
import { itemsOf, PLACES } from "../registry.js";

let id = null;
let saved = {};
let working = null;
const listeners = new Set();

const copy = (x) => JSON.parse(JSON.stringify(x));
const current = () => working || saved;
const notify = () => { for (const fn of listeners) fn(); };

/** `fn()` after any change of the arrangement or of customizing. */
export const onChange = (fn) => listeners.add(fn);
export const customizing = () => working !== null;

export function useWorkspace(workspace) { id = workspace; saved = load(`layout:${workspace}`, {}) || {}; working = null; notify(); }

/** A place's items in their order, each with whether it is hidden. */
export function arrange(place) {
  const base = [...itemsOf(place)].sort((a, b) => a.order - b.order || a.seq - b.seq);
  const { order = [], hidden = [] } = current()[place] || {};
  const known = order.map((k) => base.find((i) => i.key === k)).filter(Boolean);
  const rest = base.filter((i) => !order.includes(i.key));
  // A tool the arrangement does not name yet goes where its own order puts it among those it does.
  const all = [...known];
  for (const item of rest) {
    const at = all.findIndex((x) => !order.includes(x.key) ? false : x.order > item.order);
    if (at < 0) all.push(item); else all.splice(at, 0, item);
  }
  return all.map((item) => ({ item, hidden: hidden.includes(item.key) && item.key !== "core.customize" }));
}

export const visible = (place) => arrange(place).filter((x) => !x.hidden).map((x) => x.item);

function edit(place, fn) {
  const entry = working[place] || (working[place] = { order: arrange(place).map((x) => x.item.key), hidden: [] });
  if (!entry.order.length) entry.order = arrange(place).map((x) => x.item.key);
  fn(entry);
  notify();
}

export function begin() { if (!working) { working = copy(saved); notify(); } }
export function cancel() { working = null; notify(); }
export function commit() { if (!working) return; saved = working; working = null; save(`layout:${id}`, saved); notify(); }
export function reset() { if (working) { working = {}; notify(); } }

export function toggle(place, key) {
  if (key === "core.customize") return;
  edit(place, (e) => { e.hidden = e.hidden.includes(key) ? e.hidden.filter((k) => k !== key) : [...e.hidden, key]; });
}

/** Moves a tool by `delta` places, or (`before` a key) in front of another tool of the place. */
export function move(place, key, { delta = 0, before = undefined } = {}) {
  edit(place, (e) => {
    const from = e.order.indexOf(key);
    if (from < 0) return;
    e.order.splice(from, 1);
    let to = before !== undefined ? (before === null ? e.order.length : e.order.indexOf(before)) : from + delta;
    if (to < 0) to = before !== undefined ? e.order.length : 0;
    e.order.splice(Math.min(to, e.order.length), 0, key);
  });
}

export { PLACES };
