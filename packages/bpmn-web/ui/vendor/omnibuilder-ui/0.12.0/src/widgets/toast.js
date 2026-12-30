// toast(text, { kind, timeout }) shows a message in the page's corner (one region for every toast, announced
// politely; an error assertively); <ui-toast-region> is that region.
import { Base, define } from './base.js';
export class UiToastRegion extends Base { connectedCallback() { this.classList.add('ui-toasts'); this.setAttribute('role', 'status'); this.setAttribute('aria-live', 'polite'); } }
define('ui-toast-region', UiToastRegion);
export function toast(text, { kind = 'info', timeout = 5000, doc = document } = {}) {
  let region = doc.querySelector('ui-toast-region');
  if (!region) { region = doc.createElement('ui-toast-region'); doc.body.append(region); }
  const t = doc.createElement('div');
  t.className = `ui-toast ui-toast-${kind}`; t.textContent = text;
  if (kind === 'error') t.setAttribute('role', 'alert');
  const close = doc.createElement('button'); close.type = 'button'; close.className = 'ui-toast-close'; close.textContent = '×'; close.setAttribute('aria-label', 'Dismiss');
  close.addEventListener('click', () => t.remove()); t.append(close);
  region.append(t);
  if (timeout) setTimeout(() => t.remove(), timeout);
  return () => t.remove();
}
