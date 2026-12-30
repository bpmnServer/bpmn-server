// The `app` layout (docs/architecture.md, 2b): for the people who use an application. A top bar (the brand, the menu
// of pages, the header actions, who is signed in), the page in the main area, nothing else: no navigator, no dock.
// On a narrow screen the menu folds behind a button. The address is the page's: #/<page address>[?params]. A page
// with a `layout` (a page's tree, docs/layout.md) is drawn from it, each panel by the `pagePanel` of its name.
import { renderLayout } from '../pages/render.js';
import { placed, homeOf } from './placement.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The page an address names, and its params: `#/cases?status=open` → { address: 'cases', params: { status: 'open' } }. */
export function parseAddress(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { address: decodeURIComponent(path), params: Object.fromEntries(new URLSearchParams(query)) };
}
export const addressOf = (page) => page.address ?? page.id;

export function appLayout(root, { host, flavor, me, doc = root.ownerDocument, win = doc.defaultView }) {
  root.classList.add('ui-app');
  root.innerHTML = `<header class="ui-topbar">
      <button type="button" class="ui-menu-toggle" aria-expanded="false" aria-controls="ui-menu" aria-label="Menu">☰</button>
      <a class="ui-brand" href="${esc(flavor.brand?.href ?? '#/')}">${flavor.brand?.logo ? `<img src="${esc(flavor.brand.logo)}" alt="" width="28" height="28">` : ''}<span>${esc(flavor.brand?.name ?? flavor.title)}</span></a>
      <nav id="ui-menu" class="ui-menu" aria-label="Pages"></nav>
      <div class="ui-actions" data-place="header"></div>
      <div class="ui-me" data-place="me"></div>
    </header>
    <main class="ui-main" id="ui-main" tabindex="-1"></main>
    <div class="ui-toasts" role="status" aria-live="polite"></div>`;
  const menu = root.querySelector('.ui-menu'), main = root.querySelector('.ui-main'), actions = root.querySelector('.ui-actions');
  const toggle = root.querySelector('.ui-menu-toggle');
  menu.addEventListener('click', (ev) => {
    const b = ev.target.closest('.ui-menu-group-button');
    for (const other of menu.querySelectorAll('.ui-menu-group-button')) if (other !== b) { other.setAttribute('aria-expanded', 'false'); other.nextElementSibling.hidden = true; }
    if (b) { const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); b.nextElementSibling.hidden = !open; }
  });
  doc.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') for (const b of menu.querySelectorAll('.ui-menu-group-button[aria-expanded="true"]')) { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; b.focus(); } });
  doc.addEventListener('click', (ev) => { if (!menu.contains(ev.target)) for (const b of menu.querySelectorAll('.ui-menu-group-button')) { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; } });
  toggle.addEventListener('click', () => { const open = toggle.getAttribute('aria-expanded') !== 'true'; toggle.setAttribute('aria-expanded', String(open)); root.classList.toggle('ui-menu-open', open); });
  const context = () => ({ me, flavor, address: parseAddress(win.location.hash) });

  /** The menu (placement.js): the flavor's `regions.menu` (or `menu`), for this person, else every page by its order. */
  const menuEntries = () => placed(host.registry, flavor, 'menu', 'app', context());
  const pagesOf = (entries) => entries.flatMap((e) => (e.group ? pagesOf(e.items) : [e.item]));
  const homePage = () => {
    const all = host.registry.list('page', context()), home = homeOf(flavor, me);
    return (home && all.find((p) => p.id === home)) || host.registry.list('home', context())[0] || pagesOf(menuEntries())[0] || null;
  };
  const link = (e, current) => `<a href="#/${esc(addressOf(e.item))}" data-page="${esc(e.item.id)}"${e.item === current ? ' aria-current="page"' : ''}>${esc(e.label)}</a>`;
  // a group: a menu button and its pages (ui-menu-group; opened by a click, closed by Escape or a click elsewhere)
  const group = (g, current) => `<div class="ui-menu-group"><button type="button" class="ui-menu-group-button" aria-expanded="false" aria-haspopup="true"${pagesOf(g.items).includes(current) ? ' data-current' : ''}>${esc(g.label)}</button><div class="ui-menu-group-items" hidden>${g.items.map((e) => (e.group ? group(e, current) : link(e, current))).join('')}</div></div>`;

  function drawChrome() {
    const { address } = parseAddress(win.location.hash);
    const current = address ? host.registry.list('page', context()).find((p) => addressOf(p) === address) : homePage();
    menu.innerHTML = menuEntries().map((e) => (e.group ? group(e, current) : link(e, current))).join('');
    actions.replaceChildren(...placed(host.registry, flavor, 'header', 'app', context()).map(({ item: a, label }) => {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'ui-action'; b.textContent = label; b.dataset.action = a.id;
      b.addEventListener('click', () => a.run?.(context())); return b;
    }));
    root.querySelector('.ui-me').textContent = me ? me.name : '';
  }

  let stop = null;
  async function drawPage() {
    const { address, params } = parseAddress(win.location.hash);
    const page = address ? host.registry.list('page', context()).find((p) => addressOf(p) === address) : homePage();
    drawChrome();
    root.classList.remove('ui-menu-open'); toggle.setAttribute('aria-expanded', 'false');
    if (typeof stop === 'function') { try { stop(); } catch (err) { console.error(err); } }
    stop = null; main.replaceChildren();
    if (!page) { main.innerHTML = address ? `<h1>Not found</h1><p>No page “${esc(address)}” here: the plugin that has it may be off.</p>` : '<p class="ui-empty">No page yet: this flavor turns on no plugin with a page.</p>'; return; }
    main.dataset.page = page.id;
    doc.title = `${page.label ?? page.id} · ${flavor.title}`;
    try {
      if (page.layout) stop = renderLayout(main, page.layout, { panel: (name, el, cell) => { const p = host.registry.get('pagePanel', name); if (!p) throw new Error('no panel of that name is on'); return p.render(el, { ...context(), params, cell }); }, label: (cell) => cell.name ?? host.registry.get('pagePanel', cell.panel)?.label ?? cell.panel });
      else if (page.element) { const el = doc.createElement(page.element); el.params = params; main.append(el); }
      else stop = await page.render(main, { ...context(), params });
    } catch (err) {
      console.error(`page ${page.id}`, err);
      main.insertAdjacentHTML('beforeend', `<p class="ui-error" role="alert">${esc(page.label ?? page.id)} failed: ${esc(err.message)}</p>`);
    }
  }

  const toasts = root.querySelector('.ui-toasts');
  const notify = (text, { kind = 'info' } = {}) => {
    const t = doc.createElement('div'); t.className = `ui-toast ui-toast-${kind}`; t.textContent = text; toasts.append(t);
    win.setTimeout(() => t.remove(), 5000);
  };
  const navigation = {
    go: (address) => { win.location.hash = `#/${String(address).replace(/^#?\/?/, '')}`; },
    open: (item) => { if (item?.href) win.location.hash = item.href.startsWith('#') ? item.href : `#/${item.href}`; },
    showPanel: () => {},
    current: () => parseAddress(win.location.hash).address,
  };
  win.addEventListener('hashchange', drawPage);
  const unsubscribe = host.registry.subscribe(() => drawChrome());
  return { draw: drawPage, notify, navigation, close: () => { win.removeEventListener('hashchange', drawPage); unsubscribe(); } };
}
