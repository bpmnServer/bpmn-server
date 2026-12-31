// <ui-tabs><section data-tab="Label">…</section>…</ui-tabs>: one section shown at a time under a strip of tabs
// (arrow keys, Home and End between them). `selected` (the index); `ui-change` fires with it.
import { Base, define, fire, uid } from './base.js';
export class UiTabs extends Base {
  #tabs = []; #panes = [];
  connectedCallback() {
    if (this.#tabs.length) return;
    const id = uid('tabs');
    this.classList.add('ui-tabs');
    const strip = document.createElement('div'); strip.className = 'ui-tab-strip'; strip.setAttribute('role', 'tablist');
    this.#panes = [...this.children].filter((c) => c.dataset.tab !== undefined);
    this.#tabs = this.#panes.map((pane, i) => {
      const t = document.createElement('button'); t.type = 'button'; t.className = 'ui-tab'; t.setAttribute('role', 'tab');
      t.id = `${id}-t${i}`; t.textContent = pane.dataset.tab;
      pane.id ||= `${id}-p${i}`; pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', t.id); pane.classList.add('ui-tab-pane');
      t.setAttribute('aria-controls', pane.id);
      t.addEventListener('click', () => this.select(i));
      strip.append(t); return t;
    });
    strip.addEventListener('keydown', (ev) => {
      const n = this.#tabs.length, at = this.selected;
      const to = { ArrowRight: (at + 1) % n, ArrowLeft: (at - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
      if (to !== undefined) { this.select(to); this.#tabs[to].focus(); ev.preventDefault(); }
    });
    this.prepend(strip);
    this.select(Number(this.getAttribute('selected') || 0), false);
  }
  get selected() { return Math.max(0, this.#tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')); }
  select(i, tell = true) {
    this.#tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; this.#panes[j].hidden = i !== j; });
    if (tell) fire(this, 'ui-change', { selected: i });
  }
}
define('ui-tabs', UiTabs);
