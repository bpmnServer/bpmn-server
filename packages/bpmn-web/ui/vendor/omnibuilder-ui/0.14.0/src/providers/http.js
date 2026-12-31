// A JSON client for a provider: the product's own address, its own sign-in (a header the site gives, such as OWF's
// x-api-key, or the browser's cookies), a refusal thrown with its status and the product's message.
export function jsonClient(base, { fetch: f = globalThis.fetch?.bind(globalThis), headers = {}, credentials = 'include' } = {}) {
  const root = String(base).endsWith('/') ? String(base) : `${base}/`;
  const url = (p) => new URL(String(p).replace(/^\//, ''), typeof location !== 'undefined' ? new URL(root, location.href) : root).href;
  async function call(method, p, body, extra = {}) {
    const r = await f(url(p), { method, credentials, headers: { accept: 'application/json', ...headers, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...extra }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const text = r.status === 204 ? '' : await r.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) { const m = data?.error?.message ?? data?.error ?? data?.message ?? `${method} ${p}: ${r.status}`; throw Object.assign(new Error(typeof m === 'string' ? m : JSON.stringify(m)), { status: r.status }); }
    return { data, headers: r.headers };
  }
  return { url, get: (p, h) => call('GET', p, undefined, h).then((x) => x.data), raw: call, post: (p, b) => call('POST', p, b ?? {}).then((x) => x.data), patch: (p, b) => call('PATCH', p, b).then((x) => x.data) };
}
export const q = (o = {}) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString(); return s ? `?${s}` : ''; };
export const e = encodeURIComponent;
