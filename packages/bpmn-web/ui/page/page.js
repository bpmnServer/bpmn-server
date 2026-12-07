// The page builder (docs/design/pages.md): a page is JSON (ui/page/pages/<name>.page.json, an application's changes
// over it: routes/pages.ts); this builds it. Its layout is a tree: `stack` (one under another), `split` (side by side,
// `sizes`, resizable), `drawer` (a side panel that hides while something is read), `tabs`; a leaf is a `panel` (by
// name, ui/page/panels.js) or another `page` (included, its params from this one's). `panels` gives each panel its
// options, or false: not on this page. `data` names what the page reads: `{ "case": "/ui/page/data/case/{case}" }`,
// its {params} from the address. A panel asks for another page by an action (`case.view`), never by its address:
// `actions` (ui/page/actions.json) says which page does it. Framed (an application's page in the shell, or a page
// embedded) it has no title line of its own.
import { esc } from '../lib.js';
import { PANELS } from './panels.js';

const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();
const params = () => Object.fromEntries(new URLSearchParams(location.search));
let ACTIONS = null;

/** A page by an action (`case.view`, `{ case }`): the directory's page for it, in this frame, its params on the address. */
export async function act(action, args = {}, { replace = false } = {}) {
    ACTIONS ??= await fetch('/ui/page/actions.json').then(r => r.json()).catch(() => ({}));
    const to = ACTIONS[action];
    if (!to) return false;
    const url = to.url ? to.url.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(args[k] ?? ''))
        : `/ui/page/${to.page}?${new URLSearchParams(Object.entries({ ...(to.params ?? {}), ...args }).filter(([, v]) => v != null && v !== ''))}`;
    if (replace) location.replace(url); else location.assign(url);
    return true;
}

/** A page's data: each source fetched once, its {params} filled; a source that fails is its error, for its panels to say. */
async function dataOf(page, p) {
    const out = {};
    await Promise.all(Object.entries(page.data ?? {}).map(async ([key, url]) => {
        const missing = [...url.matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(k => p[k] == null || p[k] === '');
        if (missing.length) { out[key] = { error: `No ${missing.join(', ')} given` }; return; }
        const res = await fetch(url.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(p[k])), { credentials: 'same-origin' }).catch(e => ({ ok: false, statusText: e.message }));
        // a source answered with a page, not data (the sign-in page, for someone not signed in): said as such
        const isJson = /json/.test(res.headers?.get?.('content-type') ?? '');
        out[key] = res.ok && isJson ? await res.json()
            : res.ok || res.redirected ? { error: 'Sign in to see this: it is for someone signed in.', signIn: true }
            : { error: (isJson ? (await res.json().catch(() => null))?.error : null) ?? `${res.status ?? ''} ${res.statusText ?? ''}`.trim() };
    }));
    return out;
}

/** One page built into `el`: its data read, its layout laid out, its panels drawn and wired. */
export async function buildPage(el, page, p = params(), { nested = false } = {}) {
    const data = await dataOf(page, p);
    const ctx = { page, params: p, data, act, el, nested, bus: new EventTarget(),
        opts: name => page.panels?.[name] === false ? null : { ...(PANELS[name]?.defaults ?? {}), ...(page.panels?.[name] ?? {}) },
        rebuild: async () => buildPage(el, page, p, { nested }) };
    const wires = [];
    const node = n => {
        if (!n) return '';
        if (n.panel) {
            const P = PANELS[n.panel], o = ctx.opts(n.panel);
            if (!P || !o) return '';
            const id = `p-${n.panel}-${wires.length}`;
            wires.push({ id, P, o: { ...o, ...n } });
            return `<section class="pg-panel pg-${n.panel}" id="${id}" data-panel="${n.panel}">${P.html(ctx, { ...o, ...n })}</section>`;
        }
        if (n.page) { const id = `inc-${wires.length}`; wires.push({ id, include: n }); return `<div class="pg-include" id="${id}"></div>`; }
        if (n.stack) return `<div class="pg-stack">${n.stack.map(node).join('')}</div>`;
        if (n.split) {
            const key = `owf.page.${page.page}.split`, kept = (() => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } })();
            const sizes = (kept ?? n.sizes ?? n.children.map(() => '1fr')).map(s => typeof s === 'number' ? `${s}px` : s);
            return `<div class="pg-split ${n.collapse === 'below' ? 'collapse' : ''}" data-key="${esc(key)}" style="grid-template-columns:${sizes.map((s, i) => i ? `6px ${s}` : s).join(' ')}">${n.children.map((c, i) => `${i ? `<span class="pg-resizer" data-i="${i}"></span>` : ''}<div class="pg-cell">${node(c)}</div>`).join('')}</div>`;
        }
        if (n.tabs) {
            const tabs = n.tabs.filter(t => ctx.opts(t.panel ?? t) !== null), on = p[n.param ?? 'tab'] && tabs.some(t => (t.panel ?? t) === p[n.param ?? 'tab']) ? p[n.param ?? 'tab'] : (tabs[0]?.panel ?? tabs[0]);
            return `<div class="pg-tabs"><nav>${tabs.map(t => { const k = t.panel ?? t; return `<button class="${k === on ? 'on' : ''}" data-tab="${esc(k)}" data-param="${esc(n.param ?? 'tab')}">${esc(t.label ?? PANELS[k]?.title ?? k)}</button>`; }).join('')}</nav>${node({ panel: on })}</div>`;
        }
        return '';
    };
    el.innerHTML = `${!nested && !framed && page.title && page.header !== false ? `<header class="pg-top"><h1>${esc(page.title)}</h1>${page.subtitle ? `<span class="muted">${esc(page.subtitle)}</span>` : ''}</header>` : ''}
      <div class="pg-body">${node(page.layout)}</div>`;
    // an included page first, listening for its params (a case chosen in a list beside it), then the panels
    const fill = (inc, from) => Object.fromEntries(Object.entries(inc.params ?? {}).map(([k, v]) => [k, String(v).replace(/\{(\w+)\}/g, (_, x) => from[x] ?? '')]));
    for (const w of wires.filter(w => w.include)) {
        const at = el.querySelector(`#${w.id}`);
        const inner = await fetch(`/ui/page/${w.include.page}.json`).then(r => r.ok ? r.json() : null);
        if (!inner) { at.innerHTML = `<p class="pad muted">No page ${esc(w.include.page)}.</p>`; continue; }
        ctx.bus.addEventListener('params', e => buildPage(at, inner, fill(w.include, e.detail), { nested: true }));
        const ip = fill(w.include, p);
        if (Object.values(ip).every(v => v)) await buildPage(at, inner, ip, { nested: true });
        else at.innerHTML = `<p class="pad muted">${esc(w.include.empty ?? 'Choose one.')}</p>`;
    }
    for (const w of wires.filter(w => !w.include)) w.P.wire?.(ctx, el.querySelector(`#${w.id}`), w.o);
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { const q = new URLSearchParams(location.search); q.set(b.dataset.param, b.dataset.tab); history.replaceState(null, '', `${location.pathname}?${q}`); ctx.rebuild(); });
    el.querySelectorAll('.pg-split').forEach(split => split.querySelectorAll(':scope > .pg-resizer').forEach(r => r.onmousedown = e => {
        e.preventDefault();
        const cell = r.previousElementSibling, x0 = e.clientX, w0 = cell.getBoundingClientRect().width;
        document.body.classList.add('pg-resizing');
        const cols = () => [...split.children].filter(c => c.classList.contains('pg-cell')).map(c => `${Math.round(c.getBoundingClientRect().width)}px`);
        const move = ev => { const all = cols(); all[Number(r.dataset.i) - 1] = `${Math.max(200, w0 + ev.clientX - x0)}px`; all[all.length - 1] = 'minmax(0, 1fr)'; split.style.gridTemplateColumns = all.map((s, i) => i ? `6px ${s}` : s).join(' '); };
        const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('pg-resizing');
            const all = cols(); all[all.length - 1] = '1fr'; try { localStorage.setItem(split.dataset.key, JSON.stringify(all.map((s, i) => i < all.length - 1 ? parseInt(s) : s))); } catch { } };
        document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    }));
    return ctx;
}

// the page this document is: its JSON in it (routes/pages.ts)
const own = document.getElementById('page-json');
if (own) {
    const page = JSON.parse(own.textContent);
    document.title = page.title ? `${page.title} · OWF` : 'OWF';
    if (framed) document.body.classList.add('pg-framed');
    buildPage(document.getElementById('app'), page).catch(e => { document.getElementById('app').innerHTML = `<p class="pad">The page could not be drawn: ${esc(e.message)}</p>`; });
}
