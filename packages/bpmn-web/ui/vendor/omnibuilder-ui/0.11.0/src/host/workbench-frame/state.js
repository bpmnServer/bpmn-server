// What the frame knows of the workspace it shows, shared by the core's modules; and the frame's router, filled in
// by frame.js. A change is announced by name: "workspaces", "tree", "selected", "live", "plugins".

export const app = {
  /** GET api/workspaces: the workspaces one may use, whether one is an admin, and who one is. */
  workspaces: [], admin: false, you: null,
  /** The workspace's files (api/files/tree) and its navigation file's data (api/navigation). */
  tree: null, areas: null, navigation: null, navigationSource: null, navigationErrors: [],
  /** The file open in the main area, and whether the event stream is connected. */
  selected: null, live: false,
  /** GET api/plugins, and the ids of those whose client failed. */
  plugins: [], failed: [],
};

const listeners = new Map();
export function on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); }
export function emit(name) { for (const fn of listeners.get(name) || []) { try { fn(); } catch (error) { console.error(name, error); } } }

/** The workspace entry of the one shown. */
export const entry = (id) => app.workspaces.find((w) => w.id === id) || null;

/** The router: frame.js sets these. */
export const nav = {
  /** @type {(path: string, options?: { keep?: boolean }) => void} */ open: () => {},
  /** @type {(id: string, params?: Record<string,string>, options?: { keep?: boolean }) => void} */ openPage: () => {},
  /** @type {(q: string, scope?: string) => void} */ search: () => {},
};

/** The privileges, least first: each can do everything the ones before it can. */
export const PRIVILEGES = ["none", "viewer", "reviewer", "editor", "admin"];
/** This person's privilege in a workspace ("none" when it isn't listed). */
export const privilegeOf = (workspaceId) => entry(workspaceId)?.privilege || "none";
/** Whether this person's privilege in a workspace is at least `privilege`. */
export const may = (workspaceId, privilege) => PRIVILEGES.indexOf(privilegeOf(workspaceId)) >= PRIVILEGES.indexOf(privilege);
/** A privilege's name to show: "Editor". */
export const privilegeLabel = (privilege) => privilege.charAt(0).toUpperCase() + privilege.slice(1);

/** Whether this person may change the workspace's settings, and if not, why. */
export function mayChangeSettings(workspaceId) {
  const local = app.you ? app.you.local : app.admin;
  if (!may(workspaceId, "admin")) return { ok: false, why: `Settings are changed by an admin; you are ${privilegeOf(workspaceId)} here.` };
  if (!local && !app.you?.signedIn) return { ok: false, why: "Settings are changed by an admin on the Workbench's machine or signed in; you are not signed in." };
  return { ok: true, why: "" };
}
