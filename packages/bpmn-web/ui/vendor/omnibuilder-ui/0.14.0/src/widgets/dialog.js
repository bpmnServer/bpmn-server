// <ui-dialog heading="…">content</ui-dialog>: a modal dialog on the platform's <dialog> (focus kept inside, Escape
// closes, the page behind inert). open() / close(value); `ui-close` fires with the value. <ui-drawer side="right|left">
// the same, sliding from a side. confirm(text, { ok, cancel }) → Promise<boolean>.
import { Base, define, fire, uid } from './base.js';
export class UiDialog extends Base {
  #dialog;
  connectedCallback() {
    if (this.#dialog) return;
    const id = uid('dlg');
    const d = document.createElement('dialog');
    d.className = this.localName === 'ui-drawer' ? `ui-drawer ui-drawer-${this.getAttribute('side') || 'right'}` : 'ui-dialog';
    d.setAttribute('aria-labelledby', `${id}-h`);
    const head = document.createElement('header'); head.className = 'ui-dialog-head';
    const h = document.createElement('h2'); h.id = `${id}-h`; h.textContent = this.getAttribute('heading') || '';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'ui-dialog-close'; x.textContent = '×'; x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', () => this.close(null));
    head.append(h, x);
    const body = document.createElement('div'); body.className = 'ui-dialog-body';
    body.append(...this.childNodes);
    d.append(head, body);
    d.addEventListener('close', () => fire(this, 'ui-close', { value: d.returnValue === '' ? null : this.value ?? null }));
    d.addEventListener('click', (ev) => { if (ev.target === d) this.close(null); });
    this.append(d);
    this.#dialog = d;
  }
  get body() { this.connectedCallback(); return this.#dialog.querySelector('.ui-dialog-body'); }
  get open() { return !!this.#dialog?.open; }
  show() { this.connectedCallback(); if (!this.#dialog.open) this.#dialog.showModal(); return this; }
  close(value) { this.value = value; this.#dialog?.close(value === null || value === undefined ? '' : 'value'); }
}
export class UiDrawer extends UiDialog {}
define('ui-dialog', UiDialog);
define('ui-drawer', UiDrawer);

export function confirm(text, { heading = 'Are you sure?', ok = 'OK', cancel = 'Cancel', danger = false, doc = document } = {}) {
  const d = doc.createElement('ui-dialog'); d.setAttribute('heading', heading);
  doc.body.append(d);
  const p = doc.createElement('p'); p.textContent = text;
  const bar = doc.createElement('div'); bar.className = 'ui-dialog-actions';
  const no = doc.createElement('button'); no.type = 'button'; no.className = 'ui-button'; no.textContent = cancel;
  const yes = doc.createElement('button'); yes.type = 'button'; yes.className = `ui-button ${danger ? 'ui-button-danger' : 'ui-button-primary'}`; yes.textContent = ok;
  bar.append(no, yes); d.body.append(p, bar);
  return new Promise((resolve) => {
    no.addEventListener('click', () => d.close(false)); yes.addEventListener('click', () => d.close(true));
    d.addEventListener('ui-close', (ev) => { resolve(ev.detail.value === true); d.remove(); }, { once: true });
    d.show(); yes.focus();
  });
}
