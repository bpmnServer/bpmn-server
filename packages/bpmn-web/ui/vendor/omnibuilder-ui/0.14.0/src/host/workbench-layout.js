// The `workbench` layout (docs/architecture.md, 2b): for the people who design and look after an application. The top
// bar (brand, header actions, menus, who is signed in); the navigator on the left, its tabs the `tab` contributions,
// its buttons the `bottomItem`s; the page in the main area (the `page` of the address, else the home); the side panel
// on the right, its tabs the `panel` contributions. Each side folds (its button, Ctrl+B for the navigator), and is
// remembered in this browser. On a narrow screen the navigator and the side panel are drawers over the page.
// The MDE Workbench's own frame is the fuller form of this layout (plan, D8); this one is on the contract alone.
import { renderLayout } from '../pages/render.js';
import { parseAddress, addressOf } from './app-layout.js';
import { placed, homeOf } from './placement.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function workbenchLayout(root, { host, flavor, me, doc = root.ownerDocument, win = doc.defaultView }) {
  const key = `omnibuilder-ui:${flavor.id}:layout`;
  const saved = (() => { try { return JSON.parse(win.localStorage.getItem(key)) ?? {}; } catch { return {}; } })();
  const state = { nav: saved.nav ?? true, side: saved.side ?? true, tab: saved.tab ?? null, panel: saved.panel ?? null };
  const narrow = () => win.matchMedia?.('(max-width: 720px)').matches;
  if (narrow()) { state.nav = false; state.side = false; }
  const keep = () => { try { win.localStorage.setItem(key, JSON.stringify(state)); } catch { /* private mode */ } };

  root.classList.add('ui-app', 'ui-wb');
  root.innerHTML = `<header class="ui-topbar">
      <button type="button" class="ui-wb-toggle" data-toggle="nav" aria-controls="ui-nav" title="Show or hide the navigator (Ctrl+B)" aria-label="Navigator">☰</button>
      <a class="ui-brand" href="#/">${flavor.brand?.logo ? `<img src="${esc(flavor.brand.logo)}" alt="" width="28" height="28">` : ''}<span>${esc(flavor.brand?.name ?? flavor.title)}</span></a>
      <span class="ui-wb-spacer"></span>
      <div class="ui-actions" data-place="header"></div>
      <div class="ui-me"></div>
      <button type="button" class="ui-wb-toggle" data-toggle="side" aria-controls="ui-side" title="Show or hide the side panel" aria-label="Side panel">◧</button>
    </header>
    <div class="ui-wb-body">
      <aside id="ui-nav" class="ui-wb-nav" aria-label="Navigator"><div class="ui-tab-strip" role="tablist" aria-label="Navigator tabs"></div><div class="ui-wb-nav-body"></div><nav class="ui-wb-bottom" aria-label="Tools"></nav></aside>
      <main class="ui-main ui-wb-main" id="ui-main" tabindex="-1"></main>
      <aside id="ui-side" class="ui-wb-side" aria-label="Side panel"><div class="ui-tab-strip" role="tablist" aria-label="Side panels"></div><div class="ui-wb-side-body"></div></aside>
    </div>
    <div class="ui-toasts" role="status" aria-live="polite"></div>`;
  const $ = (s) => root.querySelector(s);
  const context = () => ({ me, flavor, address: parseAddress(win.location.hash) });
  const list = (kind) => host.registry.list(kind, context());

  function sides() {
    root.classList.toggle('ui-wb-nav-off', !state.nav);
    root.classList.toggle('ui-wb-side-off', !state.side || !placed(host.registry, flavor, 'panel', 'workbench', context()).length);
    for (const b of root.querySelectorAll('[data-toggle]')) b.setAttribute('aria-expanded', String(state[b.dataset.toggle]));
  }
  root.addEventListener('click', (ev) => { const b = ev.target.closest('[data-toggle]'); if (b) { state[b.dataset.toggle] = !state[b.dataset.toggle]; keep(); sides(); } });
  doc.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'b') { state.nav = !state.nav; keep(); sides(); ev.preventDefault(); } });

  /** A strip of tabs over a body: what the flavor places in `region` (placement.js), the chosen one drawn (once; kept while it is chosen). */
  function strip(region, stripEl, bodyEl, which) {
    const entries = placed(host.registry, flavor, region, 'workbench', context());
    const items = entries.map((e) => e.item), labels = new Map(entries.map((e) => [e.item, e.label]));
    // the one chosen, or the first while it is not (yet) there: the choice is kept for when it is
    const chosen = items.find((c) => c.id === state[which]) ?? items[0];
    // one tab is shown too: it names what the side holds
    stripEl.hidden = !items.length;
    stripEl.innerHTML = items.map((c) => `<button type="button" class="ui-tab" role="tab" data-id="${esc(c.id)}" aria-selected="${c === chosen}">${esc(labels.get(c))}</button>`).join('');
    stripEl.onclick = (ev) => { const t = ev.target.closest('[data-id]'); if (t) { state[which] = t.dataset.id; keep(); strip(region, stripEl, bodyEl, which); } };
    if (bodyEl.dataset.drawn === (chosen?.id ?? '')) return;
    bodyEl.dataset.drawn = chosen?.id ?? '';
    bodyEl.replaceChildren();
    if (chosen) { try { chosen.render?.(bodyEl, context()); } catch (err) { console.error(`${chosen.kind} ${chosen.id}`, err); bodyEl.textContent = `${chosen.label ?? chosen.id} failed: ${err.message}`; } }
  }

  function chrome() {
    $('.ui-me').textContent = me ? me.name : '';
    $('.ui-actions').replaceChildren(...placed(host.registry, flavor, 'header', 'workbench', context()).map(({ item: a, label }) => {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'ui-action'; b.textContent = label; b.dataset.action = a.id;
      b.addEventListener('click', () => a.run?.(context())); return b;
    }));
    // the navigator's foot: the flavor's `regions.bottom` (pages, bottom items, commands), else every page then every bottom item
    const flat = (es) => es.flatMap((e) => (e.group ? flat(e.items) : [e]));
    const given = !!(flavor.regions?.bottom || flavor.menu);
    const bottom = given ? flat(placed(host.registry, flavor, 'bottom', 'workbench', context()))
      : [...placed(host.registry, flavor, 'bottom', 'workbench', context()), ...list('bottomItem').map((item) => ({ kind: 'bottomItem', item, label: item.label ?? item.id }))];
    $('.ui-wb-bottom').innerHTML = bottom.map((e) => (e.kind === 'page'
      ? `<a class="ui-wb-link" href="#/${esc(addressOf(e.item))}" data-page="${esc(e.item.id)}">${esc(e.label)}</a>`
      : `<button type="button" class="ui-wb-link" data-bottom="${esc(e.item.id)}">${esc(e.label)}</button>`)).join('');
    $('.ui-wb-bottom').onclick = (ev) => { const b = ev.target.closest('[data-bottom]'); if (b) bottom.find((x) => x.kind !== 'page' && x.item.id === b.dataset.bottom)?.item.run?.(context()); };
    strip('tabs', $('.ui-wb-nav .ui-tab-strip'), $('.ui-wb-nav-body'), 'tab');
    strip('panel', $('.ui-wb-side .ui-tab-strip'), $('.ui-wb-side-body'), 'panel');
    const { address } = parseAddress(win.location.hash);
    for (const a of root.querySelectorAll('.ui-wb-bottom [data-page]')) a.toggleAttribute('aria-current', a.getAttribute('href') === `#/${address}`);
    sides();
  }

  let stop = null;
  async function draw() {
    chrome();
    const { address, params } = parseAddress(win.location.hash);
    const all = list('page');
    const home = homeOf(flavor, me);
    const page = address ? all.find((p) => addressOf(p) === address) : (home && all.find((p) => p.id === home)) || list('home')[0] || null;
    if (typeof stop === 'function') { try { stop(); } catch (err) { console.error(err); } }
    stop = null;
    const main = $('.ui-main'); main.replaceChildren();
    if (narrow()) { state.nav = false; state.side = false; sides(); }
    if (!page) { main.innerHTML = address ? `<h1>Not found</h1><p>No page “${esc(address)}” here: the plugin that has it may be off.</p>` : `<h1>${esc(flavor.title)}</h1><p class="ui-empty">Choose in the navigator.</p>`; return; }
    main.dataset.page = page.id;
    doc.title = `${page.label ?? page.id} · ${flavor.title}`;
    try {
      if (page.layout) stop = renderLayout(main, page.layout, { panel: (name, el, cell) => { const p = host.registry.get('pagePanel', name); if (!p) throw new Error('no panel of that name is on'); return p.render(el, { ...context(), params, cell }); }, label: (cell) => cell.name ?? host.registry.get('pagePanel', cell.panel)?.label ?? cell.panel });
      else stop = await page.render(main, { ...context(), params });
    } catch (err) { console.error(`page ${page.id}`, err); main.insertAdjacentHTML('beforeend', `<p class="ui-error" role="alert">${esc(page.label ?? page.id)} failed: ${esc(err.message)}</p>`); }
  }

  const toasts = $('.ui-toasts');
  const notify = (text, { kind = 'info' } = {}) => { const t = doc.createElement('div'); t.className = `ui-toast ui-toast-${kind}`; t.textContent = text; toasts.append(t); win.setTimeout(() => t.remove(), 5000); };
  const navigation = {
    go: (a) => { win.location.hash = `#/${String(a).replace(/^#?\/?/, '')}`; },
    open: (item) => { if (item?.href) win.location.hash = item.href.startsWith('#') ? item.href : `#/${item.href}`; },
    showPanel: (id) => { state.panel = id; state.side = true; keep(); chrome(); },
    current: () => parseAddress(win.location.hash).address,
  };
  win.addEventListener('hashchange', draw);
  const unsubscribe = host.registry.subscribe(() => chrome());
  return { draw, notify, navigation, close: () => { win.removeEventListener('hashchange', draw); unsubscribe(); } };
}
