// Stacked pages, as the Node Workbench's (after Andy Matuschak's sliding panes): a page tool, remembered in this
// browser. While on, a link to a file of the workspace in the open file opens that file in a pane to the right of the
// page it was clicked in, instead of replacing it, so a trail of pages reads left to right; a link in a pane closes
// the panes after it first. A pane's ⤢ makes its file the document; its × closes it (and those after it). Any
// other navigation shows the document alone again. Ctrl/Cmd+click and a middle click still open a kept tab. Not on
// a narrow window (800px or less). The frame knows links by their address (#/<ws>/<path>), never a viewer's own.
import { h } from "../lib/dom.js";
import { parse } from "../lib/address.js";
import { workspace } from "../lib/http.js";
import { load, save } from "../lib/store.js";
import { nav } from "../state.js";
import { show } from "./file-view.js";

const KEY = "stacked-pages";
const MAX_PANES = 3;   // beside the document; opening one more closes the earliest
const NARROW = 800;

export const enabled = () => load(KEY, false) === true;

/** Turns stacked pages on or off; off closes every pane. */
export function setEnabled(on) {
  save(KEY, on ? true : null);
  for (const el of document.querySelectorAll(".doc-stack")) {
    el.classList.toggle("stacked", on);
    if (!on) for (const pane of el.querySelectorAll(":scope > .doc-stack-pane")) pane.remove();
  }
}

/** The document's body inside its stack (the first pane); a file shown inside a pane has no stack of its own. */
export function around(body, path) {
  return h("div", { class: `doc-stack${enabled() ? " stacked" : ""}`, dataset: { path } }, body);
}

/** Opens `path` in a pane after `from` (the document's body or a pane), closing the panes after `from` first. */
async function openPane(stackEl, from, path) {
  const panes = [...stackEl.children];
  for (const el of panes.slice(panes.indexOf(from) + 1)) el.remove();
  if (stackEl.children.length > MAX_PANES) stackEl.children[1]?.remove();
  const content = h("div", { class: "doc-stack-content" });
  const pane = h("section", { class: "doc-stack-pane", dataset: { path }, "aria-label": path.split("/").pop() },
    h("div", { class: "doc-stack-controls" },
      h("button", { type: "button", class: "doc-stack-open", title: "Make this page the document", "aria-label": `Open ${path} as the document`, onclick: () => nav.open(path) }, "⤢"),
      h("button", { type: "button", class: "doc-stack-close", title: "Close this page (and those after it)", "aria-label": `Close ${path}`, onclick: () => {
        const all = [...stackEl.children];
        for (const el of all.slice(all.indexOf(pane))) el.remove();
      } }, "×")),
    content);
  stackEl.append(pane);
  pane.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "end" });
  await show(content, path, { inStack: true });
}

// A plain click on a link to a file of this workspace, in a page of a stack, while stacked pages are on.
document.addEventListener("click", (event) => {
  if (!enabled() || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (window.innerWidth <= NARROW || document.body.dataset.customizing) return;
  const a = event.target.closest?.("a[href^='#/']");
  const stackEl = a?.closest(".doc-stack");
  if (!a || !stackEl) return;
  const target = parse(a.getAttribute("href"));
  if (target.workspace !== workspace() || !target.path) return;
  const from = [...stackEl.children].find((el) => el.contains(a));
  // A link to a heading of the page it is in is the viewer's to follow.
  if (target.path === (from?.dataset.path || stackEl.dataset.path)) return;
  event.preventDefault();
  event.stopPropagation();
  openPane(stackEl, from, target.path);
}, true);
