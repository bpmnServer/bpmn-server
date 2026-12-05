// What every page of the shell uses: escaping, chips, the data (the server's, or a page's sample file with ?fixture),
// a toast, a drawer, a tree.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const chip = (kind, text, title = '') => `<span class="chip ${kind}"${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</span>`;
export const fixtureMode = new URLSearchParams(location.search).has('fixture');

/** A page's data: GET /ui/data/<name>, or its sample file (fixtures/<name>.json) with ?fixture. */
export async function load(name) {
  const res = await fetch(fixtureMode ? `fixtures/${name}.json` : `data/${name}`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
  if (res.status === 401 || res.redirected && /login/.test(res.url)) { location.href = '/login?returnTo=' + encodeURIComponent(location.pathname + location.hash); return null; }
  if (!res.ok) throw new Error(`${name}: ${res.status} ${(await res.json().catch(() => ({}))).error ?? res.statusText}`);
  return res.json();
}
/** POST /ui/data/<name> with JSON; the answer. The CSRF token as today's pages send it (a meta or the cookie). */
export async function post(name, body) {
  const token = document.querySelector('meta[name="csrf-token"]')?.content ?? decodeURIComponent((document.cookie.match(/(?:^|; )_csrf=([^;]*)/) ?? [])[1] ?? '');
  const res = await fetch(`data/${name}`, { method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(token ? { 'x-csrf-token': token } : {}) }, body: JSON.stringify(body) });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(answer.error ?? res.statusText);
  return answer;
}

/** How long ago, in a few words. */
export function ago(at) {
  if (!at) return '';
  const s = (Date.now() - new Date(at).getTime()) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(at).toLocaleDateString();
}

let toastTimer;
export function toast(text) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.append(el); }
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

/** A drawer on the right: its title and HTML; null closes it. */
export function drawer(title, html) {
  document.getElementById('drawer')?.remove();
  if (title == null) return;
  const el = document.createElement('div');
  el.id = 'drawer'; el.className = 'drawer';
  el.innerHTML = `<header><h2>${esc(title)}</h2><button class="btn" data-close>Close</button></header><div class="in">${html}</div>`;
  el.querySelector('[data-close]').onclick = () => el.remove();
  document.body.append(el);
}

/**
 * The tree: nodes ({ id, name, kids }), the one selected, a count for each (HTML, or ''), the act its buttons do.
 * The root is the application, the groups and their artifacts below it.
 */
export function tree(nodes, { selected, count = () => '', root = 'This application', act = 'node' }) {
  const node = (n, depth) => `<li><button class="${selected === n.id ? 'on' : ''}" data-act="${act}" data-id="${esc(n.id)}" style="padding-left:${8 + depth * 14}px">
      ${esc(n.name)}<span class="n">${count(n)}</span></button>${n.kids?.length ? `<ul>${n.kids.map(k => node(k, depth + 1)).join('')}</ul>` : ''}</li>`;
  return `<ul class="tree">${node({ id: 'root', name: root, kids: nodes }, 0)}</ul>`;
}
