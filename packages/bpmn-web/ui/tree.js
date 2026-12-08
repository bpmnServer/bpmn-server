// One tree control (docs/design/pages-decisions.md B54), for any page or panel: nodes in levels, a node with children
// opened and closed (▸ ▾), the selected one marked and its branch open, which branches are open kept by the browser
// (by the tree's key). A node: { id, label, href?, count?, badge?: { text, title, cls }, dot?, title?, children? }.
// Keyboard: ↑ ↓ move, → opens (or goes in), ← closes (or goes up), Enter follows. Its first use: Settings' areas.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function load(key) { try { const v = localStorage.getItem(`owf.tree.${key}`); return v == null ? null : new Set(JSON.parse(v) ?? []); } catch { return null; } }
function keep(key, open) { try { localStorage.setItem(`owf.tree.${key}`, JSON.stringify([...open])); } catch { } }

/** The branch (ids, top down) leading to a node, or null. */
function branchOf(nodes, id, up = []) {
    for (const n of nodes) {
        if (n.id === id) return up;
        const found = n.children?.length ? branchOf(n.children, id, [...up, n.id]) : null;
        if (found) return found;
    }
    return null;
}

/**
 * The tree drawn in `el` and wired. `open`: the branches open at first (when the browser has none kept): all of the top
 * level unless said. `onSelect(node)`: a node chosen (else its href followed).
 */
export function mountTree(el, { nodes, key = 'tree', selected = null, open = null, onSelect = null }) {
    const kept = load(key);
    const opened = kept ?? new Set(open ?? nodes.filter(n => n.children?.length).map(n => n.id));
    // the selected node shown: its branch open, and its own children
    for (const id of branchOf(nodes, selected) ?? []) opened.add(id);
    if (selected) opened.add(selected);
    const byId = new Map();
    const item = (n, level) => {
        byId.set(n.id, n);
        const has = !!n.children?.length, isOpen = has && opened.has(n.id);
        const label = `<span class="tree-label">${esc(n.label)}${n.badge ? ` <span class="tree-badge ${esc(n.badge.cls ?? '')}" title="${esc(n.badge.title ?? '')}">${esc(n.badge.text)}</span>` : ''}${n.dot ? ' <span class="tree-dot" title="a change waits">●</span>' : ''}</span>${n.count ? `<span class="tree-count">${esc(n.count)}</span>` : ''}`;
        return `<li role="treeitem" aria-level="${level}" ${has ? `aria-expanded="${isOpen}"` : ''} data-id="${esc(n.id)}" class="${n.id === selected ? 'is-on' : ''}">
          <div class="tree-row" style="--level:${level}">${has ? `<button type="button" class="tree-toggle" tabindex="-1" aria-label="${isOpen ? 'Close' : 'Open'}">${isOpen ? '▾' : '▸'}</button>` : '<span class="tree-toggle-space"></span>'}
            ${n.href ? `<a class="tree-link" href="${esc(n.href)}" title="${esc(n.title ?? '')}">${label}</a>` : `<span class="tree-link" tabindex="0" title="${esc(n.title ?? '')}">${label}</span>`}</div>
          ${has && isOpen ? `<ul role="group">${n.children.map(c => item(c, level + 1)).join('')}</ul>` : ''}</li>`;
    };
    const draw = () => { byId.clear(); el.innerHTML = `<ul class="tree" role="tree">${nodes.map(n => item(n, 1)).join('')}</ul>`; };
    const toggle = (id, to) => {
        const now = opened.has(id), next = to ?? !now;
        if (next === now) return false;
        if (next) opened.add(id); else opened.delete(id);
        keep(key, opened); draw();
        el.querySelector(`li[data-id="${CSS.escape(id)}"] > .tree-row .tree-link`)?.focus();
        return true;
    };
    el.addEventListener('click', e => {
        const li = e.target.closest('li[data-id]'); if (!li) return;
        if (e.target.closest('.tree-toggle')) { e.preventDefault(); return toggle(li.dataset.id); }
        const n = byId.get(li.dataset.id);
        // a node without a page of its own opens and closes
        if (!n?.href) { if (n?.children?.length) toggle(n.id); }
        if (onSelect) { e.preventDefault(); onSelect(n); }
    });
    el.addEventListener('keydown', e => {
        const links = [...el.querySelectorAll('.tree-link')], at = links.indexOf(document.activeElement);
        if (at < 0) return;
        const li = links[at].closest('li[data-id]'), n = byId.get(li.dataset.id);
        if (e.key === 'ArrowDown') { e.preventDefault(); links[at + 1]?.focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); links[at - 1]?.focus(); }
        else if (e.key === 'ArrowRight' && n?.children?.length) { e.preventDefault(); if (!toggle(n.id, true)) links[at + 1]?.focus(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); if (!(n?.children?.length && toggle(n.id, false))) li.parentElement.closest('li[data-id]')?.querySelector(':scope > .tree-row .tree-link')?.focus(); }
        else if (e.key === 'Enter' && !n?.href && n?.children?.length) { e.preventDefault(); toggle(n.id); }
    });
    draw();
    return { redraw: draw, open: id => toggle(id, true), close: id => toggle(id, false) };
}
