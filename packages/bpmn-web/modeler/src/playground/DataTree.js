// A value as a table with a tree (3.9, the Playground): a row per name (Name, Value, Type); an object's or a list's children
// under it, indented, opened and closed by its arrow. Used for the working copy, and for a case's save points, outbox and
// inbox. `onPick(path)` is called with a row's path (['employee', 'name'], [ 'items', 0 ]) when its name is clicked.

const typeOf = v => v === null ? 'null' : Array.isArray(v) ? `list (${v.length})` : typeof v === 'object' ? `object (${Object.keys(v).length})` : typeof v;
const leaf = v => {
    if (v === null) return 'null';
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v !== 'object') return String(v);
    const s = JSON.stringify(v);
    return s.length > 60 ? s.slice(0, 59) + '…' : s;
};
const isBranch = v => v !== null && typeof v === 'object' && Object.keys(v).length > 0;

/**
 * Draws `value` into `host` (replacing what was there). `open`: a Set of the paths open (kept between draws, so a
 * redraw after a run keeps them); `changed`: a Set of the top names a run changed (marked).
 */
export function drawDataTree(host, value, { open = new Set(), changed = new Set(), onPick, depth = 2 } = {}) {
    const table = document.createElement('table');
    table.className = 'pg-tree';
    const head = table.createTHead().insertRow();
    for (const h of ['Name', 'Value', 'Type']) head.appendChild(Object.assign(document.createElement('th'), { textContent: h }));
    const body = table.createTBody();
    const key = path => path.join('\u0001');

    const rows = (v, path, level) => {
        const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v ?? {});
        for (const [name, child] of entries) {
            const here = [...path, name];
            const branch = isBranch(child);
            // opened by default down to `depth`, unless closed by the person
            const k = key(here);
            const isOpen = open.has(k) || (!open.has('!' + k) && level < depth - 1);
            const tr = body.insertRow();
            if (level === 0 && changed.has(String(name))) tr.className = 'pg-tree-changed';
            const nameCell = tr.insertCell();
            nameCell.style.paddingLeft = (6 + level * 16) + 'px';
            const arrow = document.createElement('span');
            arrow.className = 'pg-tree-arrow';
            arrow.textContent = branch ? (isOpen ? '▾' : '▸') : '';
            if (branch) arrow.addEventListener('click', () => {
                if (isOpen) { open.delete(k); open.add('!' + k); } else { open.delete('!' + k); open.add(k); }
                drawDataTree(host, value, { open, changed, onPick, depth });
            });
            const label = document.createElement('code');
            label.className = 'pg-name';
            label.textContent = Array.isArray(v) ? `[${name}]` : String(name);
            label.title = onPick ? 'Insert its path' : '';
            if (onPick) label.addEventListener('click', () => onPick(here));
            nameCell.append(arrow, label);
            const valueCell = tr.insertCell();
            valueCell.className = 'pg-tree-value';
            valueCell.textContent = branch && isOpen ? '' : leaf(child);
            tr.insertCell().textContent = typeOf(child);
            if (branch && isOpen) rows(child, here, level + 1);
        }
    };
    if (value !== null && typeof value === 'object') rows(value, [], 0);
    if (!body.rows.length) {
        const tr = body.insertRow(), td = tr.insertCell();
        td.colSpan = 3; td.className = 'pg-muted';
        td.textContent = value !== null && typeof value === 'object' ? 'Empty.' : leaf(value);
    }
    host.replaceChildren(table);
    return table;
}

/** A path as a script writes it: data.employee.name, data.items[0], data['odd name']. */
export function pathText(path, { feel = false } = {}) {
    let text = feel ? '' : 'data';
    for (const part of path) {
        if (typeof part === 'number') text += `[${part}]`;
        else if (/^[A-Za-z_$][\w$]*$/.test(part)) text += (text ? '.' : '') + part;
        else text += feel ? `["${part}"]` : `[${JSON.stringify(part)}]`;
    }
    return text;
}
