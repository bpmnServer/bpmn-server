// The core's Details tab in the right side panel: what the host knows of the active file (its name, folder, size, when
// it changed, its kind by extension), and below it the sections plugins add (workbench.details): what a file *is*
// (a concept's type, its tags, its links) is a plugin's to say, never the core's. Drawn again when the active document
// changes, when the file changes on disk, and when the sections change; a section left empty is not shown (and one
// that empties or fills itself later hides or shows with it).
import { h } from "../lib/dom.js";
import { detailsSections, watch } from "../registry.js";
import { workspace } from "../lib/http.js";

/** A file's kind, from its extension only: the core never reads a file to say what it is. */
const KINDS = {
  md: "Markdown", markdown: "Markdown", json: "JSON", jsonl: "JSON Lines", yaml: "YAML", yml: "YAML", html: "HTML", htm: "HTML",
  css: "CSS", js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", ts: "TypeScript", tsx: "TypeScript", jsx: "JavaScript",
  rs: "Rust", py: "Python", sh: "Shell script", toml: "TOML", xml: "XML", svg: "SVG image", png: "PNG image", jpg: "JPEG image",
  jpeg: "JPEG image", gif: "GIF image", webp: "WebP image", pdf: "PDF", txt: "Text", csv: "CSV", sql: "SQL", dot: "Graphviz",
  mmd: "Mermaid", puml: "PlantUML", java: "Java", go: "Go", cs: "C#", lock: "Lock file",
};
export function kindOf(name) {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return KINDS[ext] || (ext ? `.${ext} file` : "File");
}

export function size(bytes) {
  if (!Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} byte${bytes === 1 ? "" : "s"}`;
  const units = ["KB", "MB", "GB"];
  let n = bytes / 1024, u = 0;
  while (n >= 1024 && u < units.length - 1) { n /= 1024; u++; }
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[u]} (${bytes.toLocaleString()} bytes)`;
}

function when(modified) {
  const date = new Date(modified);
  if (Number.isNaN(date.getTime())) return { text: "", title: "" };
  return { text: date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }), title: date.toISOString() };
}

let el = null;          // the panel's element, once drawn
let path = null;        // the active file (null: a page, or the home)
let pathIn = null;      // the workspace it is in: after a switch, until the new one's document is known, none
let drawing = 0;        // each draw's number: a late answer of an older one is dropped

async function draw() {
  if (!el) return;
  const mine = ++drawing;
  const isCurrent = () => mine === drawing && el?.isConnected;
  if (!path || pathIn !== workspace()) {
    el.replaceChildren(h("div", { class: "details" }, h("p", { class: "details-empty" }, "Open a file to see its details.")));
    return;
  }
  let stat;
  try { stat = await wb.files.stat(path); }
  catch (error) {
    if (!isCurrent()) return;
    el.replaceChildren(h("div", { class: "details" }, h("p", { class: "details-empty" }, `No details: ${error.message}`)));
    return;
  }
  if (!isCurrent()) return;
  const folder = stat.path.includes("/") ? stat.path.slice(0, stat.path.lastIndexOf("/")) : "";
  const changed = when(stat.modified);
  const row = (label, value, attrs = {}) => [h("dt", {}, label), h("dd", attrs, value)];
  const facts = h("dl", { class: "details-facts" },
    ...row("Kind", stat.kind === "folder" ? "Folder" : kindOf(stat.name), { "data-fact": "kind" }),
    ...row("Folder", folder || "(the workspace's own)", { class: "details-mono", "data-fact": "folder" }),
    ...(stat.kind === "folder" ? [] : row("Size", size(stat.size), { "data-fact": "size" })),
    ...row("Changed", changed.text, { title: changed.title, "data-fact": "modified" }));
  const sections = detailsSections().map((section) => {
    const body = h("div", { class: "details-section-body" });
    const box = h("section", { class: "details-section", dataset: { section: section.key }, hidden: true },
      h("h3", { class: "details-section-title" }, section.label), body);
    Promise.resolve()
      .then(() => section.render(body, { path: stat.path, stat, isCurrent }))
      .catch((error) => { console.error(`details ${section.key}`, error); body.replaceChildren(h("p", { class: "details-error" }, `${section.label}: ${error.message}`)); })
      .finally(() => { if (isCurrent()) box.hidden = !body.childNodes.length; });
    // A section that fills or empties itself later (a plugin's live content) shows or hides with it.
    new MutationObserver(() => { box.hidden = !body.childNodes.length; }).observe(body, { childList: true });
    return box;
  });
  el.replaceChildren(h("div", { class: "details", dataset: { path: stat.path } },
    h("h2", { class: "details-name", title: stat.path }, stat.name), facts, ...sections));
}

let wb = null;
/** Registers the tab (the core's workbench object); it follows the active document and the files. */
export function register(workbench) {
  wb = workbench;
  workbench.panel({ id: "details", label: "Details", order: 0, render: (panel) => { el = panel; draw(); } });
  workbench.events.on("document", (message) => { path = message.path || null; pathIn = message.workspace; draw(); });
  // After the plugins have heard of the change too (their caches dropped), so their sections read afresh.
  workbench.events.on("files", () => setTimeout(() => { if (path) draw(); }, 0));
  watch("details", () => draw());
}
