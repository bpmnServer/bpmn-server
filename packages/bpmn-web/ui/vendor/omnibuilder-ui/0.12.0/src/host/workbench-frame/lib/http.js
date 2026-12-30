// The frame's HTTP: every URL is relative to the process's root (index.html's <base>), so the frame works behind a
// proxy's prefix (/wb-rust/). The server's own absolute paths (a plugin's client entry) are made relative too.

/** The server's absolute path, relative to the process's root. */
export const rel = (url) => String(url).replace(/^\//, "");

let current = null;
/** The workspace the frame shows; its routes are under w/<id>/. */
export const setWorkspace = (id) => { current = id; };
export const workspace = () => current;
export const ws = (path, id = current) => `w/${encodeURIComponent(id)}/${String(path).replace(/^\//, "")}`;

/** A request's error: its status and the server's reason (a Problem's "error"). */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function answer(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new HttpError(response.status, body.error || `${response.status} ${response.statusText}`);
  return body;
}

export const getJson = (url) => fetch(url, { headers: { accept: "application/json" } }).then(answer);
export const sendJson = (method, url, body) => fetch(url, { method, headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body) }).then(answer);
