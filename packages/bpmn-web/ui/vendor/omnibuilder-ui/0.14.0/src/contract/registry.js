// The contributions plugins have added, by kind: listed in order (order, then label, then id), for the person and
// the moment (each contribution's `when` and `privilege`). The host's places draw from it and redraw when it changes.
import { KINDS, rank } from './kinds.js';

export class Registry {
  #items = [];
  #listeners = new Set();

  /** Add a plugin's contribution; returns a function that takes it away. */
  add(pluginId, kind, contribution) {
    if (!KINDS.includes(kind)) throw new Error(`${pluginId}: no contribution kind ${JSON.stringify(kind)}`);
    if (!contribution || typeof contribution.id !== 'string' || !contribution.id) throw new Error(`${pluginId}: a ${kind} needs an id`);
    if (this.#items.some((x) => x.kind === kind && x.id === contribution.id)) throw new Error(`${pluginId}: a ${kind} ${contribution.id} is there already`);
    const item = Object.freeze({ ...contribution, kind, plugin: pluginId });
    this.#items.push(item);
    this.#changed();
    return () => { const i = this.#items.indexOf(item); if (i >= 0) { this.#items.splice(i, 1); this.#changed(); } };
  }

  /** Take away every contribution of a plugin. */
  removePlugin(pluginId) {
    const before = this.#items.length;
    this.#items = this.#items.filter((x) => x.plugin !== pluginId);
    if (this.#items.length !== before) this.#changed();
  }

  /**
   * The contributions of a kind that apply: `context.me.rights` (or `.privilege`) at least each one's privilege, and
   * its `when(context)` true; in order.
   */
  list(kind, context = {}) {
    const mine = Math.max(rank(context.me?.privilege), ...(context.me?.rights || []).map(rank), context.me ? -1 : 99);
    return this.#items.filter((x) => x.kind === kind)
      .filter((x) => !x.privilege || rank(x.privilege) <= mine)
      .filter((x) => { try { return typeof x.when !== 'function' || !!x.when(context); } catch { return false; } })
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || String(a.label ?? '').localeCompare(String(b.label ?? '')) || a.id.localeCompare(b.id));
  }

  /** One contribution by kind and id, whatever its when. */
  get(kind, id) { return this.#items.find((x) => x.kind === kind && x.id === id) ?? null; }

  /** Every contribution of a plugin. */
  /** Every contribution, as added. */
  all() { return [...this.#items]; }

  ofPlugin(pluginId) { return this.#items.filter((x) => x.plugin === pluginId); }

  /** Listen to changes; returns a function that stops listening. */
  subscribe(listener) { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }

  #changed() { for (const l of this.#listeners) { try { l(); } catch { /* a listener's own fault */ } } }
}
