// <ui-chip kind="success|warning|error|info|neutral" removable>text</ui-chip>: a short label; removable adds a
// button that fires `ui-remove`.
import { Base, define, fire } from './base.js';
export class UiChip extends Base {
  connectedCallback() {
    if (this.dataset.drawn) return; this.dataset.drawn = '1';
    this.classList.add('ui-chip', `ui-chip-${this.getAttribute('kind') || 'neutral'}`);
    if (this.hasAttribute('removable')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ui-chip-remove'; b.textContent = '×';
      b.setAttribute('aria-label', `Remove ${this.textContent.trim()}`);
      b.addEventListener('click', () => { if (fire(this, 'ui-remove', { text: this.textContent.trim() }, true)) this.remove(); });
      this.append(b);
    }
  }
}
define('ui-chip', UiChip);
