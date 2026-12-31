// What the widgets share. Each is a custom element in the light DOM (the page's tokens and the product's CSS reach
// it), defined once under its `ui-` name, whatever copy of the framework defines it first.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let n = 0;
export const uid = (p = 'ui') => `${p}-${++n}`;
export function define(name, cls) { if (globalThis.customElements && !customElements.get(name)) customElements.define(name, cls); return cls; }
export const Base = globalThis.HTMLElement ?? class {};
/** Fires a widget's event: named `ui-<what>`, so a native event of its contents (a form's submit, an input's change)
 *  never reads as the widget's. A bubbling, composed CustomEvent; returns false when a listener called preventDefault. */
export const fire = (el, type, detail, cancelable = false) => el.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true, cancelable }));
