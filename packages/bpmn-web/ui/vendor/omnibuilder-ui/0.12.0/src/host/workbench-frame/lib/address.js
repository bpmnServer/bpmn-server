// The frame's addresses (frame.js): read and written here, so the router and the document tabs agree on them.
//   #/<workspace>/                  the workspace's home
//   #/<workspace>/<path>            a file (or folder)
//   #/<workspace>/?q=<text>[&scope] search results (the same as :search?q=)
//   #/<workspace>/:<page>[?params]  a page: the core's settings and search, or a plugin's

// A file whose path starts with ":" or "?" keeps it escaped, so it is never read as a page or a search.
export const encodePath = (path) => path.split("/").map((part, i) => { const e = encodeURIComponent(part); return i === 0 && e.startsWith(":") ? `%3A${e.slice(1)}` : e; }).join("/");
export const query = (params) => { const q = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString(); return q ? `?${q}` : ""; };

export const fileHash = (workspace, path) => `#/${encodeURIComponent(workspace)}/${encodePath(path)}`;
export const pageHash = (workspace, id, params) => `#/${encodeURIComponent(workspace)}/:${encodeURIComponent(id)}${query(params)}`;
export const searchHash = (workspace, q, scope) => `#/${encodeURIComponent(workspace)}/${query({ q, scope: scope === "all" ? undefined : scope })}`;
export const homeHash = (workspace) => `#/${encodeURIComponent(workspace)}/`;

/** The address read: its workspace, and a page (with params), a file, or the home; `tail` is what follows the workspace. */
export function parse(hash) {
  const [, id = "", ...rest] = String(hash).replace(/^#/, "").split("/");
  const tail = rest.join("/");
  const out = { workspace: safe(id), page: null, params: {}, path: null, tail };
  if (tail.startsWith("?")) { out.page = "search"; out.params = Object.fromEntries(new URLSearchParams(tail.slice(1))); }
  else if (tail.startsWith(":")) {
    const [name, q = ""] = tail.slice(1).split("?");
    out.page = safe(name);
    out.params = Object.fromEntries(new URLSearchParams(q));
  } else if (tail) out.path = tail.split("/").map(safe).join("/");
  return out;
}
function safe(text) { try { return decodeURIComponent(text); } catch { return text; } }

/** What a document is, whatever the form of its address: a file's path, or a page with its params (in order). */
export function keyOf(address) {
  if (address.path !== null && address.path !== undefined) return `f:${address.path}`;
  if (address.page) return `p:${address.page}${query(Object.fromEntries(Object.entries(address.params || {}).sort(([a], [b]) => a.localeCompare(b))))}`;
  return null;
}
