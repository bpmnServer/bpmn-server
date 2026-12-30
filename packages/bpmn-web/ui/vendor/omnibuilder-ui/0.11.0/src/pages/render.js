// A page's layout tree (docs/layout.md) drawn in the DOM: groups side by side or one above the other by their sizes
// (a share of the group, or "auto": as tall as its contents), tabs, panels together under one bar; each leaf's panel
// drawn by `panel(name, element, cell)`, which may return a function to clean up. On a phone (`phone: true`, or a
// narrow screen when `phone` is left out) the tree is forPhone's: one column. No framework of the page's own: the
// host app's `page` contributions with a `layout`, and any product, call it.
import { forPhone, check } from './tree.js';

const NARROW = '(max-width: 720px)';

export function renderLayout(el, root, { panel, label = (cell) => cell.name ?? cell.panel ?? '', phone, doc = el.ownerDocument } = {}) {
  const win = doc.defaultView;
  const narrow = phone ?? (win?.matchMedia ? win.matchMedia(NARROW).matches : false);
  const problems = check(root);
  if (problems.length) throw new Error(`the layout: ${problems.join('; ')}`);
  const tree = narrow ? forPhone(root) : root;
  const cleanups = [];
  const make = (tag, cls, attrs = {}) => { const x = doc.createElement(tag); if (cls) x.className = cls; for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); return x; };

  function leaf(cell, bar = true) {
    const box = make('section', 'ui-cell', { 'data-cell': cell.id });
    if (cell.classNames) box.classList.add(...[].concat(cell.classNames));
    if (bar && cell.controls?.bar !== false && label(cell)) { const h = make('h2', 'ui-cell-bar'); h.textContent = label(cell); box.append(h); }
    const body = make('div', 'ui-cell-body');
    box.append(body);
    if (cell.panel) {
      try { const stop = panel(cell.panel, body, cell); if (typeof stop === 'function') cleanups.push(stop); else if (stop?.then) stop.then((s) => typeof s === 'function' && cleanups.push(s)).catch((e) => failed(body, cell, e)); }
      catch (e) { failed(body, cell, e); }
    } else box.classList.add('ui-cell-empty');
    return box;
  }
  function failed(body, cell, e) {
    console.error(`panel ${cell.panel}`, e);
    const p = make('p', 'ui-error', { role: 'alert' }); p.textContent = `${cell.panel}: ${e.message}`; body.append(p);
  }

  function draw(cell, bar = true) {
    if (!cell) return make('div', 'ui-cell-empty');
    if (!cell.group) return leaf(cell, bar);
    const g = cell.group;
    if (g.presentation === 'tabs') {
      const box = make('section', 'ui-tabs', { 'data-cell': cell.id });
      const strip = make('div', 'ui-tab-strip', { role: 'tablist' });
      const panes = g.cells.map((c, i) => {
        const tab = make('button', 'ui-tab', { type: 'button', role: 'tab', id: `${cell.id}-tab-${i}`, 'aria-selected': String(i === 0), 'aria-controls': `${cell.id}-pane-${i}` });
        tab.textContent = c.name ?? label(c) ?? c.id;
        const pane = make('div', 'ui-tab-pane', { role: 'tabpanel', id: `${cell.id}-pane-${i}`, 'aria-labelledby': tab.id });
        pane.hidden = i !== 0;
        pane.append(draw(c, false));
        tab.addEventListener('click', () => select(i));
        strip.append(tab);
        return { tab, pane };
      });
      const select = (i) => panes.forEach((p, j) => { p.tab.setAttribute('aria-selected', String(i === j)); p.pane.hidden = i !== j; });
      strip.addEventListener('keydown', (ev) => {
        const at = panes.findIndex((p) => p.tab.getAttribute('aria-selected') === 'true');
        const to = ev.key === 'ArrowRight' ? (at + 1) % panes.length : ev.key === 'ArrowLeft' ? (at - 1 + panes.length) % panes.length : -1;
        if (to >= 0) { select(to); panes[to].tab.focus(); ev.preventDefault(); }
      });
      box.append(strip, ...panes.map((p) => p.pane));
      return box;
    }
    const box = make('div', `ui-group ui-group-${g.orientation}`, { 'data-cell': cell.id });
    if (g.together) {
      box.classList.add('ui-together');
      const h = make('h2', 'ui-cell-bar'); h.textContent = g.cells.map(label).filter(Boolean).join(' · ');
      const wrap = make('section', 'ui-cell', { 'data-cell': `${cell.id}-together` });
      const inner = make('div', `ui-group ui-group-${g.orientation}`);
      g.cells.forEach((c, i) => inner.append(sized(draw(c, false), g, i)));
      wrap.append(h, inner); box.append(wrap);
      return box;
    }
    g.cells.forEach((c, i) => box.append(sized(draw(c, bar), g, i)));
    return box;
  }
  function sized(node, g, i) {
    const s = g.sizes?.[i];
    if (s === 'auto' || s === undefined) node.style.flex = '0 0 auto';
    else node.style.flex = `${s} 1 0`;
    return node;
  }

  el.replaceChildren(draw(tree));
  el.classList.add('ui-layout');
  return () => { for (const c of cleanups.splice(0)) { try { c(); } catch (e) { console.error(e); } } };
}
