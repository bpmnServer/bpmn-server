// <ui-field label="Name" name="name" type="text|number|date|email|textarea|select|checkbox" required hint="…">:
// a labelled control with its hint and its error, tied by aria-describedby. `options` (for select): [{value,label}]
// or "a,b,c". .value, .error = 'text' (shown, aria-invalid), .validate() → the error or ''.
import { Base, define, esc, uid } from './base.js';
export class UiField extends Base {
  #control; #error;
  set options(v) { this._options = v; if (this.#control) this.#rebuild(); }
  connectedCallback() { if (!this.#control) this.#rebuild(); }
  #rebuild() {
    const id = uid('fld'), type = this.getAttribute('type') || 'text', label = this.getAttribute('label') || this.getAttribute('name') || '';
    const hint = this.getAttribute('hint');
    const value = this.#control ? this.value : this.getAttribute('value') ?? '';
    let opts = this._options ?? this.getAttribute('options') ?? [];
    if (typeof opts === 'string') opts = opts.split(',').map((x) => ({ value: x.trim(), label: x.trim() }));
    this.classList.add('ui-field');
    const describe = [hint ? `${id}-hint` : '', `${id}-err`].filter(Boolean).join(' ');
    const req = this.hasAttribute('required') ? ' required aria-required="true"' : '';
    const name = esc(this.getAttribute('name') || '');
    const control = type === 'textarea' ? `<textarea id="${id}" name="${name}" class="ui-input" aria-describedby="${describe}"${req}>${esc(value)}</textarea>`
      : type === 'select' ? `<select id="${id}" name="${name}" class="ui-input" aria-describedby="${describe}"${req}><option value=""></option>${opts.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(value) ? ' selected' : ''}>${esc(o.label ?? o.value)}</option>`).join('')}</select>`
      : type === 'checkbox' ? `<input id="${id}" name="${name}" type="checkbox" class="ui-check" aria-describedby="${describe}"${value === true || value === 'true' ? ' checked' : ''}>`
      : `<input id="${id}" name="${name}" type="${esc(type)}" class="ui-input" value="${esc(value)}" aria-describedby="${describe}"${req}>`;
    this.innerHTML = type === 'checkbox'
      ? `<div class="ui-field-check">${control}<label for="${id}">${esc(label)}</label></div>${hint ? `<p class="ui-field-hint" id="${id}-hint">${esc(hint)}</p>` : ''}<p class="ui-field-error" id="${id}-err" hidden></p>`
      : `<label for="${id}">${esc(label)}${req ? ' <span class="ui-required" aria-hidden="true">*</span>' : ''}</label>${control}${hint ? `<p class="ui-field-hint" id="${id}-hint">${esc(hint)}</p>` : ''}<p class="ui-field-error" id="${id}-err" hidden></p>`;
    this.#control = this.querySelector(`#${id}`); this.#error = this.querySelector(`#${id}-err`);
    this.#control.addEventListener('input', () => { if (this.error) this.validate(); });
  }
  get name() { return this.getAttribute('name'); }
  get control() { return this.#control; }
  get value() {
    const c = this.#control; if (!c) return this.getAttribute('value');
    if (c.type === 'checkbox') return c.checked;
    if (c.type === 'number') return c.value === '' ? null : Number(c.value);
    return c.value;
  }
  set value(v) { if (!this.#control) { this.setAttribute('value', v ?? ''); return; } if (this.#control.type === 'checkbox') this.#control.checked = !!v; else this.#control.value = v ?? ''; }
  get error() { return this.#error && !this.#error.hidden ? this.#error.textContent : ''; }
  set error(text) { if (!this.#error) return; this.#error.textContent = text || ''; this.#error.hidden = !text; this.#control.setAttribute('aria-invalid', String(!!text)); }
  validate() {
    const c = this.#control;
    const why = this.hasAttribute('required') && (this.value === '' || this.value === null || this.value === false) ? `${this.getAttribute('label') || 'This'} is required`
      : c.validity && !c.validity.valid ? c.validationMessage : '';
    this.error = why; return why;
  }
}
define('ui-field', UiField);
