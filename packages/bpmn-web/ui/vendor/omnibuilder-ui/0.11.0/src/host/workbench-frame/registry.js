// The frame's registry: what the core and each plugin contribute, per place, and the object a contributor gets,
// `workbench` (ARCHITECTURE.md, "The client"). The core registers its own items through the same object, as the
// registrant "core"; a plugin's are dropped when the frame leaves the workspace that loaded it.
//
// The places, and what each holds:
//   header  the top bar, beside the search: headerAction and menu
//   tabs    the tab strip above the navigator: tab
//   bottom  the buttons below the navigator: bottomItem with run
//   footer  the line under them: bottomItem with render (a control of its own: the theme, the index status)
//   panel   the right side panel's tabs: panel
//   project the Files tab's Project view (the project's activity, as the Node Workbench's Project tab): projectItem
//   page    the open file's tools, in its toolbar (as the Node Workbench's document tools): pageTool
//   settings the Settings page's tabs, after the core's Plugins, Navigation and Access: settingsTab
// and, with no place of their own, page (a full view in the main area) and viewer (shows a file).

import { getJson, rel, ws, workspace } from "./lib/http.js";
import * as theme from "./core/theme.js";
import { app, may, privilegeOf } from "./state.js";

export const PLACES = ["header", "tabs", "bottom", "footer", "panel"];

const state = {
  /** place → items: { key, registrant, kind, id, label, icon, order, seq, run?, render?, items? } */
  items: Object.fromEntries(PLACES.map((p) => [p, []])),
  /** page id → { key, registrant, id, label, render } */
  pages: new Map(),
  /** { key, registrant, id, label, matches, render, workbench } */
  viewers: [],
  /** { registrant, kind, fn } */
  listeners: [],
  /** the Details tab's sections: { key, registrant, id, label, order, seq, render } */
  details: [],
  /** the Files tab's Project view: { key, registrant, id, label, icon, order, seq, run?, render? } */
  project: [],
  /** the open file's tools: { key, registrant, id, label, icon, order, seq, run, when?, pressed? } */
  pageTools: [],
  /** the Settings page's tabs a plugin adds: { key, registrant, id, label, order, seq, render } */
  settingsTabs: [],
  /** the home's drawers (a plugin's landing): { key, registrant, id, order, seq, render } */
  home: [],
  /** what plugins offer one another by name: name → { registrant, fn } */
  services: new Map(),
  /** registrant → its settings (this workspace's) */
  settings: new Map(),
  seq: 0,
};

// ---- what the places' renderers hear --------------------------------------------------------------------------
const watchers = new Map();
const dirty = new Set();
/** `fn()` runs (once per task) after the items of `place` change. */
export function watch(place, fn) { watchers.set(place, fn); }

/** What a place offers back to plugins (set by the place's module): the panel's showPanel(key). */
export const placeHooks = { showPanel: null };
function changed(place) {
  if (!dirty.size) queueMicrotask(() => { const all = [...dirty]; dirty.clear(); for (const p of all) watchers.get(p)?.(); });
  dirty.add(place);
}

export const itemsOf = (place) => state.items[place];
export const pageOf = (id) => state.pages.get(id) || null;
export const pages = () => [...state.pages.values()];
/** The tools a file offers (each tool's `when`, else every file), in their order; a `when` that throws: not offered. */
export const pageToolsFor = (stat) => [...state.pageTools].filter((t) => { try { return !t.when || Boolean(t.when(stat)); } catch { return false; } })
  .sort((a, b) => a.order - b.order || a.seq - b.seq);
/** The Details tab's sections, in their order. */
export const settingsTabs = () => [...state.settingsTabs].sort((a, b) => a.order - b.order || a.seq - b.seq);
export const detailsSections = () => [...state.details].sort((a, b) => a.order - b.order || a.seq - b.seq);
/** The home's drawer: the plugin's with the lowest order (null: the core's home). */
/** The Project view's items, in their order. */
export const projectItems = () => [...state.project].sort((a, b) => a.order - b.order || a.seq - b.seq);
export const homeDrawer = () => [...state.home].sort((a, b) => a.order - b.order || a.seq - b.seq)[0] || null;
/** The viewers that can show a file, the core's as-is view last. */
export const viewersFor = (stat) => state.viewers.filter((v) => { try { return v.matches(stat); } catch (error) { console.error(`viewer ${v.key}`, error); return false; } })
  .sort((a, b) => (a.registrant === "core") - (b.registrant === "core"));

/** A message of the workspace's event stream, to those listening for its kind. */
export function dispatch(message) {
  const kinds = [message.type];
  if (message.type === "plugin") kinds.push(`${message.plugin}:${message.kind}`);
  for (const l of [...state.listeners]) if (kinds.includes(l.kind)) {
    try { l.fn(message); } catch (error) { console.error(`${l.registrant} events.on(${l.kind})`, error); }
  }
}

/** Drops every plugin's contributions (leaving a workspace); the core's stay. */
export function dropPlugins() {
  const keep = (x) => x.registrant === "core";
  for (const p of PLACES) { state.items[p] = state.items[p].filter(keep); changed(p); }
  for (const [id, page] of state.pages) if (!keep(page)) state.pages.delete(id);
  state.viewers = state.viewers.filter(keep);
  state.details = state.details.filter(keep); changed("details");
  state.settingsTabs = state.settingsTabs.filter(keep); changed("settings");
  state.home = state.home.filter(keep); changed("home");
  state.project = state.project.filter(keep); changed("project");
  state.pageTools = state.pageTools.filter(keep); changed("page");
  for (const [name, s] of state.services) if (!keep(s)) state.services.delete(name);
  state.listeners = state.listeners.filter(keep);
  state.settings.clear();
}

// ---- checks -----------------------------------------------------------------------------------------------------
function need(spec, kind, fields) {
  if (!spec || typeof spec !== "object") throw new TypeError(`${kind}(spec): spec is an object`);
  if (typeof spec.id !== "string" || !/^[A-Za-z0-9][\w.-]*$/.test(spec.id)) throw new TypeError(`${kind}: id is a word (letters, digits, - _ .)`);
  if (typeof spec.label !== "string" || !spec.label.trim()) throw new TypeError(`${kind} ${spec.id}: label is text`);
  for (const [field, type] of Object.entries(fields)) {
    const optional = type.endsWith("?");
    const t = type.replace("?", "");
    if (spec[field] === undefined && optional) continue;
    const ok = t === "array" ? Array.isArray(spec[field]) : typeof spec[field] === t;
    if (!ok) throw new TypeError(`${kind} ${spec.id}: ${field} is a ${t}`);
  }
}

function place(name, registrant, kind, spec) {
  const key = `${registrant}.${spec.id}`;
  const list = state.items[name];
  const at = list.findIndex((i) => i.key === key);
  const item = { order: 50, ...spec, key, registrant, kind, seq: at >= 0 ? list[at].seq : ++state.seq };
  if (at >= 0) list[at] = item; else list.push(item);
  changed(name);
  return key;
}

// ---- the workbench object -----------------------------------------------------------------------------------------

/**
 * @typedef {object} Stat           a file's metadata (GET api/files/stat)
 * @property {string} path          relative to the workspace's folder
 * @property {string} name
 * @property {"file"|"folder"} kind
 * @property {number} size          bytes
 * @property {string} modified      ISO time
 *
 * @typedef {object} PageFile       the open file, as a page tool gets it
 * @property {string} path
 * @property {Stat} stat
 * @property {() => HTMLElement|null} element   what its viewer drew into (null before it is drawn)
 * @property {HTMLElement} button   the tool's own button (to place a popover by)
 *
 * @typedef {object} Workbench      what activate(workbench) gets
 * @property {string} workspace     the workspace's id
 * @property {string} plugin        the registrant's id ("core" for the frame's own)
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, render: (el: HTMLElement) => void|Promise<void>}) => string} tab
 *           a tab above the navigator; `render` fills its element once per workspace
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, run?: () => void, render?: (el: HTMLElement) => void}) => string} headerAction
 *           a button in the top bar (`run` on click), or a control of its own (`render`)
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, items: Array<{label: string, run?: () => void}|{separator: true}>}) => string} menu
 *           a menu in the top bar; an item with no `run` is a line of information
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, run?: () => void, render?: (el: HTMLElement) => void}) => string} bottomItem
 *           a button below the navigator (`run`), or a control of its own in the line under them (`render`)
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, run?: () => void, render?: (el: HTMLElement) => void|Promise<void>}) => string} projectItem
 *           an entry of the Files tab's Project view (the project's activity: its timeline, its reviews…): a link that
 *           runs `run`, or an entry `render` draws itself (once per workspace), such as a folder of the plugin's own
 * @property {(spec: {id: string, label: string, order?: number, render: (el: HTMLElement) => void|Promise<void>}) => string} panel
 *           a panel in the right side panel; tabs switch between panels
 * @property {(key: string) => void} showPanel
 *           brings a panel (the key panel() returned, or this plugin's panel id) to the front, opening the side panel
 * @property {(spec: {id: string, label: string, title?: (params: Record<string,string>) => string, icon?: string, render: (el: HTMLElement, params: Record<string,string>) => void|Promise<void>}) => string} page
 *           a page of the main area (#/<ws>/:<id>?<params>), shown in a document tab named by `title(params)`, else `label`
 *           a full view in the main area, at #/<workspace>/:<id>
 * @property {(spec: {id: string, label: string, matches: (stat: Stat) => boolean, render: (el: HTMLElement, stat: Stat, workbench: Workbench) => void|Promise<void>}) => string} viewer
 *           shows a file it matches; several matching: a switch, the core's "As is" among them
 * @property {(spec: {id: string, label: string, order?: number, render: (el: HTMLElement, file: {path: string, stat: Stat, isCurrent: () => boolean}) => void|Promise<void>}) => string} details
 *           a section of the core's Details tab (the right side panel) about the active file: `render` fills its element
 *           each time the file shown changes or changes on disk; a section it leaves empty is not shown
 * @property {(spec: {id: string, label: string, order?: number, render: (el: HTMLElement, context: {canChange: boolean, why: string}) => void|Promise<void>}) => string} settingsTab
 *           a tab of the core's Settings page, after its own (Plugins 10, Navigation 20, Access 30): `render` fills it when
 *           shown; `canChange` says whether this person may change settings here, `why` why not (the server decides anyway)
 * @property {(spec: {id: string, label: string, icon?: string, order?: number, when?: (stat: Stat) => boolean, pressed?: (file: PageFile) => boolean, run: (file: PageFile) => void|Promise<void>}) => string} pageTool
 *           a tool in the open file's toolbar, for the files `when` accepts (else every file), in its order (Edit 10,
 *           Contents 20, Stacked 30, Annotate 40, as the Node Workbench's); `pressed` makes it a toggle. `run` gets the
 *           file: { path, stat, element() (what its viewer drew into, null before), button }
 * @property {(path: string, options?: {keep?: boolean}) => void} open
 *           opens a file in the frame: in the preview tab, or with `keep` in a kept tab (Ctrl/Cmd+click, middle click)
 * @property {(spec: {id?: string, label: string, order?: number, render: (el: HTMLElement) => void|Promise<void>}) => string} home
 *           draws the workspace's home in place of the core's (the lowest order wins); left empty, the core's shows
 * @property {(name: string, fn: Function) => void} provide   offers a function to other plugins by name (one plugin a name)
 * @property {(name: string) => Function|null} service   a function another plugin provides (null: none on)
 * @property {(id: string) => boolean} hasPage   whether a page of that id is offered now (by any plugin)
 * @property {(id: string, params?: Record<string,string>, options?: {keep?: boolean}) => void} openPage   opens a page, the same way
 * @property {(path: string, init?: RequestInit) => Promise<Response>} api   fetch, under w/<ws>/api/<plugin>/
 * @property {{raw: (path: string) => Promise<Response>, stat: (path: string) => Promise<Stat>, tree: () => Promise<object>}} files
 * @property {{on: (kind: string, fn: (message: object) => void) => () => void}} events
 *           the workspace's event stream: "files" (changes on disk), "plugin" (any plugin's), "<plugin>:<kind>"; and the
 *           frame's "document": the active document changed ({ workspace, path, page, params, kept }; path and page
 *           null at the home); and "rendered": a file was drawn in its view ({ workspace, path, viewer, element }: the
 *           element the viewer drew into, to read or mark up, never to replace); returns off()
 * @property {Readonly<Record<string, unknown>>} settings   this plugin's settings in this workspace
 * @property {"none"|"viewer"|"reviewer"|"editor"|"admin"} privilege   this person's privilege in this workspace
 * @property {(privilege: string) => boolean} may   whether this person's privilege here is at least that one (what to
 *           offer; the server decides what goes through)
 * @property {string|null} you   the signed-in email address of this person (null: not signed in)
 * @property {string|null} signIn   where signing in starts (a link back to this page), while this person is not
 *           signed in and the Workbench offers it; else null
 * @property {{current: () => "light"|"dark", choice: () => string, on: (fn: (theme: "light"|"dark") => void) => () => void}} theme
 */

/**
 * The object a registrant gets. `nav` is the frame's router ({ open, openPage }).
 * @param {{ id: string }} registrant
 * @param {{ open: (path: string, options?: object) => void, openPage: (id: string, params?: object, options?: object) => void }} nav
 * @returns {Workbench}
 */
export function workbenchFor(registrant, nav) {
  const id = registrant.id;
  const apiRoot = id === "core" ? "api/" : `api/${id}/`;
  const wb = {
    workspace: workspace(),
    plugin: id,
    tab(spec) { need(spec, "tab", { render: "function", icon: "string?" }); return place("tabs", id, "tab", spec); },
    headerAction(spec) {
      need(spec, "headerAction", { run: "function?", render: "function?", icon: "string?" });
      if (!spec.run && !spec.render) throw new TypeError(`headerAction ${spec.id}: run or render`);
      return place("header", id, "action", spec);
    },
    menu(spec) {
      need(spec, "menu", { items: "array", icon: "string?" });
      return place("header", id, "menu", spec);
    },
    bottomItem(spec) {
      need(spec, "bottomItem", { run: "function?", render: "function?", icon: "string?" });
      if (!spec.run && !spec.render) throw new TypeError(`bottomItem ${spec.id}: run or render`);
      return place(spec.render ? "footer" : "bottom", id, "bottom", spec);
    },
    panel(spec) { need(spec, "panel", { render: "function" }); return place("panel", id, "panel", spec); },
    projectItem(spec) {
      need(spec, "projectItem", { run: "function?", render: "function?", icon: "string?" });
      if (!spec.run === !spec.render) throw new TypeError(`projectItem ${spec.id}: run or render, one of them`);
      const key = `${id}.${spec.id}`;
      state.project = state.project.filter((x) => x.key !== key);
      state.project.push({ order: 50, ...spec, key, registrant: id, seq: state.seq++ });
      changed("project");
      return key;
    },
    showPanel(key) { placeHooks.showPanel?.(key.includes(".") ? key : `${id}.${key}`); },
    page(spec) {
      need(spec, "page", { render: "function" });
      const existing = state.pages.get(spec.id);
      if (existing && existing.registrant !== id) throw new TypeError(`page ${spec.id}: taken by ${existing.registrant}`);
      state.pages.set(spec.id, { ...spec, key: `${id}.${spec.id}`, registrant: id });
      return `${id}.${spec.id}`;
    },
    viewer(spec) {
      need(spec, "viewer", { matches: "function", render: "function" });
      const key = `${id}.${spec.id}`;
      state.viewers = state.viewers.filter((v) => v.key !== key);
      state.viewers.push({ ...spec, key, registrant: id, workbench: wb });
      return key;
    },
    pageTool(spec) {
      need(spec, "pageTool", { run: "function", icon: "string?", when: "function?", pressed: "function?" });
      const key = `${id}.${spec.id}`;
      state.pageTools = state.pageTools.filter((t) => t.key !== key);
      state.pageTools.push({ ...spec, key, registrant: id, order: Number.isFinite(spec.order) ? spec.order : 100, seq: state.seq++ });
      changed("page");
      return key;
    },
    details(spec) {
      need(spec, "details", { render: "function" });
      const key = `${id}.${spec.id}`;
      state.details = state.details.filter((d) => d.key !== key);
      state.details.push({ ...spec, key, registrant: id, order: Number.isFinite(spec.order) ? spec.order : 100, seq: state.seq++ });
      changed("details");
      return key;
    },
    settingsTab(spec) {
      need(spec, "settingsTab", { render: "function" });
      const key = `${id}.${spec.id}`;
      state.settingsTabs = state.settingsTabs.filter((x) => x.key !== key);
      state.settingsTabs.push({ ...spec, key, registrant: id, order: Number.isFinite(spec.order) ? spec.order : 100, seq: state.seq++ });
      changed("settings");
      return key;
    },
    home(spec) {
      need(spec, "home", { render: "function" });
      const key = `${id}.${spec.id || "home"}`;
      state.home = state.home.filter((x) => x.key !== key);
      state.home.push({ ...spec, key, registrant: id, order: Number.isFinite(spec.order) ? spec.order : 100, seq: state.seq++ });
      changed("home");
      return key;
    },
    provide(name, fn) {
      if (typeof name !== "string" || !name || typeof fn !== "function") throw new TypeError("provide(name, fn): a name and a function");
      const taken = state.services.get(name);
      if (taken && taken.registrant !== id) throw new TypeError(`service ${name}: provided by ${taken.registrant}`);
      state.services.set(name, { registrant: id, fn });
    },
    service: (name) => state.services.get(name)?.fn || null,
    open: (path, options) => nav.open(path, options),
    openPage: (page, params, options) => nav.openPage(page, params, options),
    hasPage: (page) => Boolean(pageOf(page)),
    api: (path, init) => fetch(ws(apiRoot + String(path).replace(/^\//, "")), init),
    files: {
      raw: (path) => fetch(ws(`api/files/raw?path=${encodeURIComponent(path)}`)),
      stat: (path) => getJson(ws(`api/files/stat?path=${encodeURIComponent(path)}`)),
      tree: () => getJson(ws("api/files/tree")),
    },
    events: {
      on(kind, fn) {
        if (typeof kind !== "string" || typeof fn !== "function") throw new TypeError("events.on(kind, fn)");
        const listener = { registrant: id, kind, fn };
        state.listeners.push(listener);
        return () => { state.listeners = state.listeners.filter((l) => l !== listener); };
      },
    },
    get settings() { return Object.freeze({ ...(state.settings.get(id) || {}) }); },
    get privilege() { return privilegeOf(workspace()); },
    may: (privilege) => may(workspace(), privilege),
    get you() { return app.you?.signedIn || null; },
    get signIn() { const offer = app.you?.signIn; return offer && !app.you?.signedIn ? `${offer.page}?then=${encodeURIComponent(location.hash)}` : null; },
    theme: { current: theme.current, choice: theme.choice, on: theme.on },
  };
  return wb;
}

/**
 * Loads the workspace's plugins that are on and have a client: imports each entry and calls its activate(workbench).
 * A plugin that fails is reported and left out; the others go on.
 * @returns {Promise<{ plugins: object[], failed: string[] }>}
 */
export async function loadPlugins(nav) {
  const [{ plugins }, settings] = await Promise.all([getJson(ws("api/plugins")), getJson(ws("api/settings")).catch(() => ({ plugins: {} }))]);
  const failed = [];
  for (const plugin of plugins.filter((p) => p.on && p.client)) {
    const values = Object.fromEntries((plugin.settings || []).map((s) => [s.key, s.default]));
    state.settings.set(plugin.id, { ...values, ...(settings.plugins?.[plugin.id]?.settings || {}) });
    try {
      const module = await import(new URL(rel(plugin.client), document.baseURI).href);
      await module.activate?.(workbenchFor({ id: plugin.id }, nav));
    } catch (error) {
      console.error(`plugin ${plugin.id}`, error);
      failed.push(plugin.id);
    }
  }
  return { plugins, failed };
}
