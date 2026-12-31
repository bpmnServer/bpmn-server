// Where the flavor puts things (schemas/flavor.schema.json, `regions`): each region of a layout lists what it shows, in
// order, each for the roles it names. A region the flavor leaves out shows what plugins contribute to it, by their
// order. A region's entry names a contribution by its id, of any kind that region takes (`TAKES`): a `tab` may go in the
// side panel, a `command` in the header; a menu's entry may be a group of entries (`{ group, items }`).
//   placed(registry, flavor, 'menu', 'app', context) → [{ kind, item, label }] or, for a group, { group, label, items }

/** The regions of each layout, and the contribution kinds each takes, the first its own (shown when not placed). */
export const REGIONS = {
  app: { menu: ['page'], header: ['headerAction', 'command'] },
  workbench: { tabs: ['tab', 'panel'], panel: ['panel', 'tab'], bottom: ['page', 'bottomItem', 'command'], header: ['headerAction', 'command'] },
};

/** The person's roles and rights together: an entry's `roles` matches any of them. */
const whoIs = (me) => new Set([...(me?.roles ?? []), ...(me?.rights ?? [])]);
const allowed = (entry, who) => !entry.roles?.length || entry.roles.some((r) => who.has(r));

/** The flavor's entries of a region (`menu` stands for regions.menu in the app layout), or null when it gives none. */
export function entriesOf(flavor, region, layout) {
  const r = flavor.regions?.[region];
  if (r) return r;
  if (region === 'menu' && layout === 'app' && flavor.menu) return flavor.menu;
  if (region === 'bottom' && layout === 'workbench' && flavor.menu) return flavor.menu;
  return null;
}

/** What a region shows, for this person: the flavor's entries found among the contributions, else every one of its own kind. */
export function placed(registry, flavor, region, layout, context = {}) {
  const takes = REGIONS[layout]?.[region] ?? [];
  const who = whoIs(context.me);
  const find = (id) => { for (const kind of takes) { const item = registry.get(kind, id); if (item) return { kind, item }; } return null; };
  const one = (entry) => {
    const e = typeof entry === 'string' ? { id: entry } : entry;
    if (!allowed(e, who)) return null;
    if (e.group) {
      const items = (e.items ?? []).map(one).filter(Boolean);
      return items.length ? { group: true, label: e.group, items } : null;
    }
    const found = find(e.id);
    if (!found) return null;
    // a contribution's own `when` (registry.list) still holds where the flavor places it
    const all = registry.list(found.kind, context);
    if (!all.includes(found.item)) return null;
    return { ...found, label: e.label ?? found.item.label ?? found.item.id };
  };
  const entries = entriesOf(flavor, region, layout);
  if (!entries) {
    const own = takes[0];
    return own ? registry.list(own, context).filter((c) => !(own === 'page' && c.menu === false)).map((item) => ({ kind: own, item, label: item.label ?? item.id })) : [];
  }
  return entries.map(one).filter(Boolean);
}

/** The home page's id for this person: `home` a page id, or entries [{ id, roles }] whose first allowed one wins. */
export function homeOf(flavor, me) {
  const h = flavor.home;
  if (!h || typeof h === 'string') return h ?? null;
  const who = whoIs(me);
  return h.map((e) => (typeof e === 'string' ? { id: e } : e)).find((e) => allowed(e, who))?.id ?? null;
}
