// <ui-menu label="Actions" items='[{"id":"a","label":"Edit"},{"separator":true},{"id":"d","label":"Delete","danger":true}]'>
// or .items = [...]: a button that opens a list of actions (arrow keys, Escape, Home, End; a letter jumps). `select`
// fires with the item's id; an item may be disabled.
import { Base, define, esc, fire, uid } from './base.js';
export class UiMenu extends Base {
  #items = []; #button; #list;
  set items(v) { this.#items = v || []; if (this.#list) this.#draw(); }
  get items() { return this.#items; }
  connectedCallback() {
    if (this.#button) return;
    if (this.hasAttribute('items')) this.#items = JSON.parse(this.getAttribute('items'));
    const id = uid('menu');
    this.classList.add('ui-menu-widget');
    this.#button = document.createElement('button'); this.#button.type = 'button'; this.#button.className = 'ui-button';
    this.#button.textContent = this.getAttribute('label') || 'Menu';
    this.#button.setAttribute('aria-haspopup', 'menu'); this.#button.setAttribute('aria-expanded', 'false'); this.#button.setAttribute('aria-controls', id);
    this.#list = document.createElement('ul'); this.#list.id = id; this.#list.className = 'ui-menu-list'; this.#list.setAttribute('role', 'menu'); this.#list.hidden = true;
    this.#button.addEventListener('click', () => (this.#list.hidden ? this.openMenu() : this.closeMenu()));
    this.#button.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowDown') { this.openMenu(); ev.preventDefault(); } });
    this.#list.addEventListener('keydown', (ev) => this.#key(ev));
    this.#list.addEventListener('click', (ev) => { const li = ev.target.closest('[role="menuitem"]'); if (li && li.getAttribute('aria-disabled') !== 'true') this.#choose(li.dataset.id); });
    document.addEventListener('pointerdown', (ev) => { if (!this.contains(ev.target)) this.closeMenu(false); });
    this.append(this.#button, this.#list);
    this.#draw();
  }
  #draw() {
    this.#list.innerHTML = this.#items.map((it) => it.separator ? '<li role="separator" class="ui-menu-sep"></li>'
      : `<li role="menuitem" tabindex="-1" data-id="${esc(it.id)}" class="ui-menu-item${it.danger ? ' ui-menu-danger' : ''}"${it.disabled ? ' aria-disabled="true"' : ''}>${esc(it.label)}</li>`).join('');
  }
  get #entries() { return [...this.#list.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')]; }
  openMenu() { this.#list.hidden = false; this.#button.setAttribute('aria-expanded', 'true'); this.#entries[0]?.focus(); }
  closeMenu(focus = true) { if (this.#list.hidden) return; this.#list.hidden = true; this.#button.setAttribute('aria-expanded', 'false'); if (focus) this.#button.focus(); }
  #choose(id) { this.closeMenu(); fire(this, 'ui-select', { id }); }
  #key(ev) {
    const all = this.#entries, at = all.indexOf(document.activeElement);
    const go = (i) => { all[(i + all.length) % all.length]?.focus(); ev.preventDefault(); };
    if (ev.key === 'ArrowDown') go(at + 1); else if (ev.key === 'ArrowUp') go(at - 1);
    else if (ev.key === 'Home') go(0); else if (ev.key === 'End') go(all.length - 1);
    else if (ev.key === 'Escape') { this.closeMenu(); ev.preventDefault(); }
    else if (ev.key === 'Enter' || ev.key === ' ') { if (at >= 0) { this.#choose(all[at].dataset.id); ev.preventDefault(); } }
    else if (ev.key === 'Tab') this.closeMenu(false);
    else if (ev.key.length === 1) { const i = all.findIndex((x, j) => j > at && x.textContent.toLowerCase().startsWith(ev.key.toLowerCase())); const k = i >= 0 ? i : all.findIndex((x) => x.textContent.toLowerCase().startsWith(ev.key.toLowerCase())); if (k >= 0) go(k); }
  }
}
define('ui-menu', UiMenu);
