// <ui-tree>: .items = [{ id, label, children?, expanded? }] as a tree (role tree: arrow keys up and down, right opens
// or goes in, left closes or goes out, Home, End; Enter chooses). `ui-select` fires with the item; .selected = id.
import { Base, define, esc, fire } from './base.js';
export class UiTree extends Base {
  #items = []; #open = new Set(); #selected = null;
  set items(v) { this.#items = v || []; for (const it of walk(this.#items)) if (it.expanded) this.#open.add(it.id); this.#draw(); }
  get items() { return this.#items; }
  set selected(id) { this.#selected = id; this.#draw(); }
  get selected() { return this.#selected; }
  connectedCallback() { this.classList.add('ui-tree'); this.setAttribute('role', 'tree'); if (this.getAttribute('label')) this.setAttribute('aria-label', this.getAttribute('label')); this.#draw(); }
  #draw(focusId) {
    if (!this.isConnected) return;
    const li = (it, level) => {
      const kids = it.children?.length, open = this.#open.has(it.id);
      return `<li role="treeitem" data-id="${esc(it.id)}" aria-level="${level}"${kids ? ` aria-expanded="${open}"` : ''} aria-selected="${it.id === this.#selected}" tabindex="-1">`
        + `<span class="ui-tree-row" style="padding-left:calc(${level - 1} * var(--ui-space-5))"><span class="ui-tree-twisty" aria-hidden="true">${kids ? (open ? '▾' : '▸') : ''}</span>${esc(it.label)}</span>`
        + (kids && open ? `<ul role="group">${it.children.map((c) => li(c, level + 1)).join('')}</ul>` : '') + '</li>';
    };
    this.innerHTML = `<ul class="ui-tree-root">${this.#items.map((it) => li(it, 1)).join('')}</ul>`;
    const visible = this.#visible();
    const focus = visible.find((x) => x.dataset.id === (focusId ?? this.#selected)) ?? visible[0];
    if (focus) focus.tabIndex = 0;
    if (focusId && focus) focus.focus();
    this.onclick = (ev) => {
      const item = ev.target.closest('[role="treeitem"]'); if (!item) return; ev.stopPropagation();
      const it = this.#find(item.dataset.id);
      if (ev.target.closest('.ui-tree-twisty') && it.children?.length) this.#toggle(it.id); else this.#choose(it);
    };
    this.onkeydown = (ev) => this.#key(ev);
  }
  #visible() { return [...this.querySelectorAll('[role="treeitem"]')]; }
  #find(id) { return [...walk(this.#items)].find((x) => String(x.id) === String(id)); }
  #toggle(id, open = !this.#open.has(id)) { if (open) this.#open.add(id); else this.#open.delete(id); this.#draw(id); }
  #choose(it) { this.#selected = it.id; this.#draw(it.id); fire(this, 'ui-select', { item: it }); }
  #key(ev) {
    const all = this.#visible(), cur = ev.target.closest('[role="treeitem"]'), at = all.indexOf(cur);
    if (at < 0) return;
    const it = this.#find(cur.dataset.id), kids = it.children?.length, open = this.#open.has(it.id);
    const go = (i) => { if (all[i]) { all.forEach((x) => (x.tabIndex = -1)); all[i].tabIndex = 0; all[i].focus(); } ev.preventDefault(); };
    switch (ev.key) {
      case 'ArrowDown': return go(at + 1);
      case 'ArrowUp': return go(at - 1);
      case 'Home': return go(0);
      case 'End': return go(all.length - 1);
      case 'ArrowRight': ev.preventDefault(); if (kids && !open) return this.#toggle(it.id, true); if (kids) return go(at + 1); return;
      case 'ArrowLeft': ev.preventDefault(); if (kids && open) return this.#toggle(it.id, false); { const parent = cur.parentElement.closest('[role="treeitem"]'); if (parent) go(all.indexOf(parent)); } return;
      case 'Enter': case ' ': ev.preventDefault(); return this.#choose(it);
    }
  }
}
function* walk(items) { for (const it of items || []) { yield it; yield* walk(it.children); } }
define('ui-tree', UiTree);
