// <ui-form fields='[{"name":"title","label":"Title","required":true},{"name":"due","type":"date"}]' submit="Save">:
// its fields (ui-field), checked on submit (the first wrong one focused, a summary announced); `ui-submit` fires with the
// values, cancelable; .values, .errors = { name: text } (the server's, shown at their fields).
import { Base, define, esc, fire } from './base.js';
import './field.js';
export class UiForm extends Base {
  #fields = [];
  set fields(v) { this._fields = v; if (this.isConnected) this.#draw(); }
  connectedCallback() { if (!this.querySelector('form')) this.#draw(); }
  #draw() {
    const spec = this._fields ?? JSON.parse(this.getAttribute('fields') || '[]');
    this.classList.add('ui-form');
    const form = document.createElement('form'); form.noValidate = true;
    const summary = document.createElement('div'); summary.className = 'ui-form-summary'; summary.setAttribute('role', 'alert'); summary.hidden = true;
    form.append(summary);
    this.#fields = spec.map((f) => {
      const el = document.createElement('ui-field');
      for (const k of ['name', 'label', 'type', 'hint']) if (f[k] !== undefined) el.setAttribute(k, f[k]);
      if (f.required) el.setAttribute('required', '');
      if (f.options) el.options = f.options;
      if (f.value !== undefined) el.setAttribute('value', f.value);
      form.append(el); return el;
    });
    const bar = document.createElement('div'); bar.className = 'ui-form-actions';
    bar.innerHTML = `<button type="submit" class="ui-button ui-button-primary">${esc(this.getAttribute('submit') || 'Save')}</button>${this.hasAttribute('cancel') ? `<button type="button" class="ui-button" data-cancel>${esc(this.getAttribute('cancel') || 'Cancel')}</button>` : ''}`;
    bar.querySelector('[data-cancel]')?.addEventListener('click', () => fire(this, 'ui-cancel', {}));
    form.append(bar);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const wrong = this.#fields.filter((f) => f.validate());
      summary.hidden = !wrong.length;
      summary.textContent = wrong.length === 1 ? '1 field needs attention.' : `${wrong.length} fields need attention.`;
      if (wrong.length) { wrong[0].control.focus(); return; }
      fire(this, 'ui-submit', { values: this.values }, true);
    });
    this.replaceChildren(form);
  }
  get values() { return Object.fromEntries(this.#fields.map((f) => [f.name, f.value])); }
  set values(v) { for (const f of this.#fields) if (f.name in (v || {})) f.value = v[f.name]; }
  set errors(map) { for (const f of this.#fields) f.error = map?.[f.name] || ''; }
}
define('ui-form', UiForm);
