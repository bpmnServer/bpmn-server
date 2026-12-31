// From the MDE repository (packages/pages/src/nesting.js at 50da57af), where it was written; the framework's copy now.
// Records nested under a parent of their own kind (projects with sub-projects): the forest the Tree panel draws
// (react/TreePanel.jsx), and the rows a search keeps. No React, so the page check and the tests use it too.
// A row is { key, values }, as page.view(name) gives it; the parent is values[parentField] (an id, or { id }).

/** The rows as a forest: each row's children by its key, the roots (no parent, or a parent not among the rows). */
export function forest(rows, parentField) {
    const byKey = new Map(rows.map(r => [String(r.key), r]));
    const children = new Map(), roots = [];
    for (const r of rows) {
        const p = r.values[parentField];
        const parentKey = p && typeof p === 'object' ? p.id : p;
        if (parentKey != null && parentKey !== '' && byKey.has(String(parentKey)) && String(parentKey) !== String(r.key)) {
            const list = children.get(String(parentKey)) ?? [];
            list.push(r);
            children.set(String(parentKey), list);
        } else roots.push(r);
    }
    return { roots, children, byKey };
}

/** The keys to show for a search: every match, and each of its ancestors (so a match is reached from its root). */
export function withAncestors(rows, parentField, matches) {
    const byKey = new Map(rows.map(r => [String(r.key), r]));
    const shown = new Set();
    for (const m of matches) {
        let r = m;
        const seen = new Set();
        while (r && !seen.has(String(r.key))) {
            seen.add(String(r.key));
            shown.add(String(r.key));
            const p = r.values[parentField];
            r = byKey.get(String(p && typeof p === 'object' ? p.id : p));
        }
    }
    return shown;
}
