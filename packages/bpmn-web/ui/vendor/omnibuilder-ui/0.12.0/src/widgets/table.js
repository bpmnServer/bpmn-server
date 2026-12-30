// <ui-table>: .columns = [{ field, label, sortable, align, format(value, row) }], .rows = [...]; `selectable` makes a
// row choosable (click, Enter or Space; arrow keys between rows), firing `ui-select` with the row; a sortable column's
// header sorts (aria-sort), here or, with `sort="server"`, by firing `ui-sort` for the product to load; `page-size`
// pages the rows. Empty: `empty` text. On a narrow screen each row is a card (the column's label beside its value).
import { Base, define, esc, fire } from './base.js';
const cmp = (a, b) => (a === b ? 0 : a === null || a === undefined ? 1 : b === null || b === undefined ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true }));
export class UiTable extends Base {
  #columns = []; #rows = []; #sort = null; #page = 0; #selected = null;
  set columns(v) { this.#columns = v || []; this.#draw(); }
  get columns() { return this.#columns; }
  set rows(v) { this.#rows = v || []; this.#page = 0; this.#draw(); }
  get rows() { return this.#rows; }
  get sort() { return this.#sort; }
  set sort(v) { this.#sort = v; this.#draw(); }
  get selected() { return this.#selected; }
  connectedCallback() { this.classList.add('ui-table'); this.#draw(); }
  #sorted() {
    if (!this.#sort || this.getAttribute('sort') === 'server') return this.#rows;
    const { field, dir } = this.#sort;
    return [...this.#rows].sort((a, b) => cmp(a[field], b[field]) * (dir === 'desc' ? -1 : 1));
  }
  #draw() {
    if (!this.isConnected) return;
    const size = Number(this.getAttribute('page-size')) || 0;
    const all = this.#sorted(), pages = size ? Math.max(1, Math.ceil(all.length / size)) : 1;
    this.#page = Math.min(this.#page, pages - 1);
    const shown = size ? all.slice(this.#page * size, (this.#page + 1) * size) : all;
    const sel = this.hasAttribute('selectable');
    const head = this.#columns.map((c, i) => {
      const s = this.#sort?.field === c.field ? (this.#sort.dir === 'desc' ? 'descending' : 'ascending') : 'none';
      const inner = c.sortable ? `<button type="button" class="ui-sort" data-col="${i}">${esc(c.label ?? c.field)}<span class="ui-sort-mark" aria-hidden="true">${s === 'ascending' ? '▲' : s === 'descending' ? '▼' : ''}</span></button>` : esc(c.label ?? c.field);
      return `<th scope="col"${c.sortable ? ` aria-sort="${s}"` : ''}${c.align ? ` style="text-align:${esc(c.align)}"` : ''}>${inner}</th>`;
    }).join('');
    const body = shown.length ? shown.map((r, i) => `<tr${sel ? ` tabindex="${i === 0 ? 0 : -1}" data-row="${i}" aria-selected="${r === this.#selected}"` : ''}>${this.#columns.map((c) => {
      const v = c.format ? c.format(r[c.field], r) : r[c.field];
      return `<td data-label="${esc(c.label ?? c.field)}"${c.align ? ` style="text-align:${esc(c.align)}"` : ''}>${esc(v ?? '')}</td>`;
    }).join('')}</tr>`).join('') : `<tr class="ui-table-empty"><td colspan="${this.#columns.length || 1}">${esc(this.getAttribute('empty') || 'Nothing to show.')}</td></tr>`;
    const pager = size && pages > 1 ? `<nav class="ui-pager" aria-label="Pages"><button type="button" class="ui-button" data-go="-1"${this.#page === 0 ? ' disabled' : ''}>Previous</button><span>Page ${this.#page + 1} of ${pages}</span><button type="button" class="ui-button" data-go="1"${this.#page >= pages - 1 ? ' disabled' : ''}>Next</button></nav>` : '';
    const caption = this.getAttribute('caption');
    this.innerHTML = `<div class="ui-table-scroll"><table${sel ? ' role="grid"' : ''}>${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${pager}`;
    this.querySelectorAll('.ui-sort').forEach((b) => b.addEventListener('click', () => {
      const c = this.#columns[Number(b.dataset.col)];
      const dir = this.#sort?.field === c.field && this.#sort.dir === 'asc' ? 'desc' : 'asc';
      this.#sort = { field: c.field, dir };
      if (this.getAttribute('sort') === 'server') fire(this, 'ui-sort', this.#sort);
      this.#draw(); this.querySelector(`.ui-sort[data-col="${b.dataset.col}"]`)?.focus();
    }));
    this.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { this.#page += Number(b.dataset.go); this.#draw(); }));
    if (sel) {
      const rows = [...this.querySelectorAll('tbody tr[data-row]')];
      const choose = (tr) => { this.#selected = shown[Number(tr.dataset.row)]; rows.forEach((x) => x.setAttribute('aria-selected', String(x === tr))); fire(this, 'ui-select', { row: this.#selected }); };
      rows.forEach((tr, i) => {
        tr.addEventListener('click', () => choose(tr));
        tr.addEventListener('keydown', (ev) => {
          const to = ev.key === 'ArrowDown' ? i + 1 : ev.key === 'ArrowUp' ? i - 1 : ev.key === 'Home' ? 0 : ev.key === 'End' ? rows.length - 1 : null;
          if (to !== null && rows[to]) { tr.tabIndex = -1; rows[to].tabIndex = 0; rows[to].focus(); ev.preventDefault(); }
          else if (ev.key === 'Enter' || ev.key === ' ') { choose(tr); ev.preventDefault(); }
        });
      });
    }
  }
}
define('ui-table', UiTable);
