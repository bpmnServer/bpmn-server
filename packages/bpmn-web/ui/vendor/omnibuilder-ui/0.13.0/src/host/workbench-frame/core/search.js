// The core's search: the box in the top bar, with its scope (all, names, text), and the results page in the main
// area (#/<workspace>/?q=<text>&scope=<scope>). The host searches file names and plain text (api/search).
import { esc, h } from "../lib/dom.js";
import { getJson, ws } from "../lib/http.js";
import { nav } from "../state.js";

export const SCOPES = [["all", "All"], ["names", "Names"], ["text", "Text"]];
let box = null;
let scopeSelect = null;

/** The search box (a header tool of the core's). */
export function renderBox(el) {
  scopeSelect = h("select", { id: "searchScope", "aria-label": "Search in", title: "Search in: file names, text, or both" },
    SCOPES.map(([v, label]) => h("option", { value: v }, label)));
  box = h("input", { id: "search", type: "search", placeholder: "Search…  (Ctrl+K)", "aria-label": "Search the workspace", autocomplete: "off" });
  list = h("ul", { id: "searchSuggest", class: "search-suggest", role: "listbox", "aria-label": "Search results", hidden: true });
  box.setAttribute("aria-controls", "searchSuggest");
  box.setAttribute("aria-autocomplete", "list");
  const form = h("form", { class: "header-search", role: "search", id: "searchForm" }, scopeSelect, box, list);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const active = list.querySelector("[aria-selected=true]");
    if (active && !list.hidden) { close(); active.dataset.file ? nav.open(active.dataset.file) : nav.search(box.value.trim(), scopeSelect.value); return; }
    const q = box.value.trim(); close(); if (q) nav.search(q, scopeSelect.value);
  });
  box.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(suggest, 180); });
  // A scope chosen while there is text asks again, the box focused (the list lives while the box has focus).
  scopeSelect.addEventListener("change", () => { if (box.value.trim()) { box.focus(); suggest(); } });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { close(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...list.querySelectorAll("li[role=option]")];
    if (list.hidden || !items.length) return;
    event.preventDefault();
    const at = items.findIndex((i) => i.getAttribute("aria-selected") === "true");
    const next = event.key === "ArrowDown" ? (at + 1) % items.length : (at <= 0 ? items.length - 1 : at - 1);
    items.forEach((i, n) => i.setAttribute("aria-selected", String(n === next)));
    items[next].scrollIntoView({ block: "nearest" });
  });
  list.addEventListener("mousedown", (event) => {      // before the box loses focus
    const item = event.target.closest("li[role=option]");
    if (!item) return;
    event.preventDefault(); close();
    // Ctrl/Cmd or the middle button: a kept tab (places/doc-tabs.js).
    item.dataset.file ? nav.open(item.dataset.file, { keep: event.ctrlKey || event.metaKey || event.button === 1 }) : nav.search(box.value.trim(), scopeSelect.value);
  });
  box.addEventListener("blur", () => { blurred = setTimeout(close, 120); });
  box.addEventListener("focus", () => { clearTimeout(blurred); if (box.value.trim() && list.children.length) list.hidden = false; });
  el.append(form);
}

// ---- results as you type: the first few, under the box; Enter or "All results" opens the results page ----------
const SUGGESTED = 8;
let list = null;
let timer = 0;
let asked = 0;
let blurred = 0;
// Closing also drops a question still on its way (typed, then Enter or Esc before it was answered).
function close() { clearTimeout(timer); asked++; if (list) { list.hidden = true; box?.setAttribute("aria-expanded", "false"); } }

async function suggest() {
  const q = box.value.trim();
  const scope = scopeSelect.value;
  const mine = ++asked;
  if (q.length < 2) { list.replaceChildren(); close(); return; }
  let answer;
  try { answer = await getJson(ws(`api/search?q=${encodeURIComponent(q)}&limit=${SUGGESTED * 4}`)); }
  catch (error) { if (mine === asked) { list.replaceChildren(h("li", { class: "search-suggest-note" }, error.message)); list.hidden = false; } return; }
  if (mine !== asked || box.value.trim() !== q) return;          // a newer question, or the box changed
  const results = answer.results.filter((r) => scope === "all" || (scope === "names" ? r.match === "name" : r.match === "text"));
  const items = results.slice(0, SUGGESTED).map((r) => h("li", { role: "option", "aria-selected": "false", "data-file": r.path, title: r.path },
    h("span", { class: "search-suggest-name" }, r.name),
    h("span", { class: "search-suggest-path" }, `${r.path}${r.line ? `:${r.line}` : ""}`),
    r.text ? h("span", { class: "search-suggest-text" }, r.text.trim()) : null));
  const more = results.length > SUGGESTED || answer.truncated ? `All results (${results.length}${answer.truncated ? "+" : ""})…` : "Open as a page…";
  list.replaceChildren(...(items.length ? items : [h("li", { class: "search-suggest-note" }, "Nothing found.")]),
    h("li", { role: "option", "aria-selected": "false", class: "search-suggest-all" }, more));
  list.hidden = false;
  box.setAttribute("aria-expanded", "true");
}

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && box?.isConnected) { event.preventDefault(); box.focus(); box.select(); }
});

/** The results page. */
export async function renderResults(el, { q = "", scope = "all" } = {}) {
  if (box) box.value = q;
  if (scopeSelect) scopeSelect.value = SCOPES.some(([v]) => v === scope) ? scope : "all";
  el.innerHTML = `<p class="pending">Searching…</p>`;
  if (!q.trim()) { el.innerHTML = `<h1>Search</h1><p class="empty">Type what to look for in the box above.</p>`; return; }
  try {
    const answer = await getJson(ws(`api/search?q=${encodeURIComponent(q)}&limit=200`));
    const results = answer.results.filter((r) => scope === "all" || (scope === "names" ? r.match === "name" : r.match === "text"));
    const where = { all: "names and text", names: "file names", text: "text" }[scope] || "names and text";
    el.innerHTML = `<h1>Search: ${esc(q)}</h1><div class="path">${results.length} result${results.length === 1 ? "" : "s"} in ${where}${answer.truncated ? " (more not shown)" : ""}</div>` +
      (results.length ? `<ul class="results">${results.map((r) => `<li><button type="button" data-file="${esc(r.path)}">${esc(r.name)}</button>
        <div class="where">${esc(r.path)}${r.line ? `:${r.line}` : ""}</div>${r.text ? `<div class="text">${esc(r.text)}</div>` : ""}</li>`).join("")}</ul>` : `<p class="empty">Nothing found.</p>`);
    el.querySelector(".results")?.addEventListener("click", (event) => { const b = event.target.closest("button[data-file]"); if (b) nav.open(b.dataset.file); });
  } catch (error) { el.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`; }
}
