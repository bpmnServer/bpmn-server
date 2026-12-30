// The core's Settings page (#/<workspace>/:settings[?tab=]), in tabs as the Node Workbench's:
//   Plugins     this workspace's plugins, each on or off with its settings (from its manifest: boolean, text, choice),
//               saved with PUT api/settings (its workbench.config.json);
//   Navigation  the navigation in use (read only);
//   Access      who may use this workspace (workbench.json's "access"), saved with PUT api/access;
// then the tabs plugins add (workbench.settingsTab: AI Assist's Integrations). The host takes a change from an admin only
// (on the Workbench's machine, or signed in): for anyone else the forms are disabled and say why, and a refused save
// shows the host's reason.
import { esc, h } from "../lib/dom.js";
import { getJson, sendJson, workspace, ws } from "../lib/http.js";
import { settingsTabs, watch } from "../registry.js";
import { app, mayChangeSettings } from "../state.js";
import { areas } from "./files-tab.js";

const PRIVILEGES = ["none", "viewer", "reviewer", "editor", "admin"];
const LINES = [
  ["localUser", "On this machine", "The person at the Workbench's own machine, signed in or not."],
  ["remoteSignedIn", "Another machine, signed in", "Anyone signed in (with Google) from elsewhere."],
  ["remoteAnonymous", "Another machine, not signed in", "Anyone who reaches this Workbench from elsewhere."],
];

/** A save's line: status text, and the buttons it governs. */
function saver(onSave, disabled) {
  const status = h("span", { class: "settings-status", role: "status", "aria-live": "polite" });
  const save = h("button", { type: "button", class: "settings-save", disabled: true }, "Save");
  const revert = h("button", { type: "button", class: "settings-revert", disabled: true }, "Revert");
  const touched = (any) => { save.disabled = disabled || !any; revert.disabled = !any; status.className = "settings-status"; status.textContent = any ? "Not saved yet." : ""; };
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.className = "settings-status";
    status.textContent = "Saving…";
    try { status.textContent = (await onSave()) || "Saved."; revert.disabled = true; }
    catch (error) {
      status.className = "settings-status error";
      status.setAttribute("role", "alert");
      status.textContent = `Not saved: ${error.message}`;
      save.disabled = disabled;
    }
  });
  return { status, save, revert, touched, line: h("div", { class: "settings-actions" }, save, revert, status) };
}

/** The Access tab: three lines and the people named, each a privilege; one save, checked whole by the host. */
async function accessPart(el, may) {
  el.replaceChildren(h("p", { class: "pending" }, "Loading the access…"));
  let shown;
  try { shown = await getJson(ws("api/access")); } catch (error) { el.replaceChildren(h("p", { class: "error", role: "alert" }, error.message)); return; }
  const disabled = !may.ok;
  const draft = structuredClone(shown.access);
  const privileges = shown.privileges || PRIVILEGES;
  const { line, touched, revert } = saver(async () => {
    shown = await sendJson("PUT", ws("api/access"), { access: draft });
    draw();
    return "Saved: in force from the next request.";
  }, disabled);
  revert.addEventListener("click", () => accessPart(el, may));
  const choose = (value, onChange, label) => {
    const select = h("select", { class: "settings-privilege", disabled, "aria-label": label }, privileges.map((p) => h("option", { value: p, selected: p === value }, p)));
    select.addEventListener("change", () => { onChange(select.value); touched(true); });
    return select;
  };
  const users = h("tbody", {});
  function drawUsers() {
    const entries = Object.entries(draft.users || {});
    users.replaceChildren(...entries.map(([email, privilege]) => h("tr", { dataset: { user: email } },
      h("td", {}, h("code", {}, email)),
      h("td", {}, choose(privilege, (v) => { draft.users[email] = v; }, `${email}'s privilege`)),
      h("td", {}, h("button", { type: "button", class: "settings-remove", disabled, onclick: () => { delete draft.users[email]; drawUsers(); touched(true); } }, "Remove")))));
    if (!entries.length) users.append(h("tr", {}, h("td", { colspan: 3, class: "settings-help" }, "No one named: signed-in people get the line above.")));
  }
  const email = h("input", { type: "email", class: "settings-email", placeholder: "name@example.com", disabled, "aria-label": "Email to add" });
  const newPrivilege = h("select", { class: "settings-privilege", disabled, "aria-label": "Privilege to add" }, privileges.filter((p) => p !== "none").map((p) => h("option", { value: p, selected: p === "viewer" }, p)));
  const said = h("span", { class: "settings-add-error error", role: "alert" });
  const add = h("button", { type: "button", class: "settings-add", disabled }, "Add");
  add.addEventListener("click", () => {
    const value = email.value.trim().toLowerCase();
    said.textContent = "";
    if (!/^[^@\s]+@[^@\s]+$/.test(value)) { said.textContent = "An email address, such as name@example.com."; return; }
    (draft.users ||= {})[value] = newPrivilege.value;
    email.value = "";
    drawUsers();
    touched(true);
  });
  function draw() {
    drawUsers();
    el.replaceChildren(...[
      h("p", { class: "settings-lede" }, "Who may use this workspace, and what they may do: a viewer looks, a reviewer answers reviews and writes notes, an editor changes, an admin also changes these settings. Kept in the project's ", h("code", {}, shown.file || "workbench.json"), ", so it goes with the project."),
      shown.error ? h("p", { class: "settings-note settings-refused", role: "alert" }, `${shown.error}. Until it is fixed the workspace is this machine's only.`) : null,
      shown.set ? null : h("p", { class: "settings-help" }, "Not set: this machine only (the default). Saving writes it."),
      h("fieldset", { class: "settings-group", id: "settingsAccess" }, h("legend", {}, "Everyone"),
        ...LINES.map(([key, label, help]) => h("div", { class: "settings-row", dataset: { line: key } },
          h("label", { class: "settings-label" }, label, h("span", { class: "settings-help settings-row-help" }, help)),
          h("div", { class: "settings-control" }, choose(draft[key], (v) => { draft[key] = v; }, label))))),
      h("fieldset", { class: "settings-group", id: "settingsUsers" }, h("legend", {}, "People, by their sign-in"),
        h("table", { class: "settings-users" }, h("thead", {}, h("tr", {}, h("th", {}, "Email"), h("th", {}, "Privilege"), h("th", {}))), users),
        h("div", { class: "settings-control settings-add-row" }, email, newPrivilege, add, said),
        h("p", { class: "settings-help" }, "A signed-in person gets the highest of their own line, Another machine signed in, and Another machine not signed in. Those the Workbench's process configuration names as admins are admins in every workspace.")),
      line].filter(Boolean));
  }
  draw();
}

function control(setting, value, disabled, onInput) {
  const id = `setting-${setting.plugin}-${setting.key}`;
  let input;
  if (setting.type === "boolean") input = h("input", { type: "checkbox", id, checked: value === true, disabled });
  else if (setting.type === "choice") input = h("select", { id, disabled }, (setting.choices || []).map((c) => h("option", { value: c, selected: c === value }, c)));
  else input = h("input", { type: "text", id, value: value ?? "", disabled });
  input.addEventListener(setting.type === "text" ? "input" : "change", () => onInput(setting.type === "boolean" ? input.checked : input.value));
  return h("div", { class: "settings-row" },
    h("label", { class: "settings-label", for: id }, setting.label, h("span", { class: "settings-kind" }, setting.type)),
    h("div", { class: "settings-control" }, input));
}

function navigationPart() {
  const source = app.navigationSource;
  const list = source ? areas().filter((a) => a.label !== null) : [];
  return h("fieldset", { class: "settings-group", id: "settingsNavigation" },
    h("legend", {}, "Navigation"),
    h("p", { class: "settings-help" }, source === "default"
      ? "The project has no navigation file: the tree shows the Workbench's default for an MDE project (the Node Workbench's navigation.yaml), its areas where mde.json puts them."
      : source
      ? `The tree shows the areas of the project's ${source} (read only here; change the file to change them).`
      : "The project has no navigation file: the tree shows the whole folder."),
    list.length ? h("ul", { class: "settings-nav-list" }, list.map((a) => h("li", {}, h("strong", {}, a.label), " → ", h("code", {}, a.node.path || "/")))) : null,
    ...(app.navigationErrors || []).map((e) => h("p", { class: "error", role: "alert" }, e)),
    app.navigation ? h("details", {}, h("summary", {}, "As written"), h("pre", { class: "settings-raw" }, JSON.stringify(app.navigation, null, 2))) : null);
}

async function pluginsPart(el, may) {
  el.innerHTML = `<p class="pending">Loading the settings…</p>`;
  let plugins, settings;
  try { [{ plugins }, settings] = await Promise.all([getJson(ws("api/plugins")), getJson(ws("api/settings"))]); }
  catch (error) { el.innerHTML = `<h1>Settings</h1><p class="error" role="alert">${esc(error.message)}</p>`; return; }
  const disabled = !may.ok;
  // What the page shows and may send: each plugin's on/off and values, from the host's settings, else its defaults.
  const values = Object.fromEntries(plugins.map((p) => [p.id, {
    on: settings.plugins?.[p.id]?.on ?? p.on,
    settings: { ...Object.fromEntries((p.settings || []).map((s) => [s.key, s.default])), ...(settings.plugins?.[p.id]?.settings || {}) },
  }]));
  const changes = {};
  const status = h("span", { class: "settings-status", role: "status", "aria-live": "polite" });
  const save = h("button", { type: "button", class: "settings-save", disabled: true }, "Save");
  const revert = h("button", { type: "button", disabled: true }, "Revert");
  const touched = () => { const any = Object.keys(changes).length > 0; save.disabled = disabled || !any; revert.disabled = !any; status.textContent = any ? "Not saved yet." : ""; };
  const change = (plugin, fn) => { fn(changes[plugin] || (changes[plugin] = {})); touched(); };

  const groups = plugins.map((p) => h("fieldset", { class: "settings-group", dataset: { plugin: p.id } },
    h("legend", {}, p.label, " ", h("code", { class: "settings-kind" }, p.id)),
    h("div", { class: "settings-row settings-component-switch" },
      h("label", { class: "settings-label", for: `plugin-on-${p.id}` }, "On in this workspace"),
      h("div", { class: "settings-control" }, (() => {
        const box = h("input", { type: "checkbox", id: `plugin-on-${p.id}`, checked: values[p.id].on, disabled });
        box.addEventListener("change", () => change(p.id, (c) => { c.on = box.checked; }));
        return box;
      })())),
    ...(p.settings || []).map((s) => control({ ...s, plugin: p.id }, values[p.id].settings[s.key], disabled, (v) => change(p.id, (c) => { (c.settings ||= {})[s.key] = v; }))),
    (p.capabilities || []).length ? h("p", { class: "settings-help" }, `Needs: ${p.capabilities.join(", ")}.`) : null,
    p.client ? null : h("p", { class: "settings-help" }, p.on ? "No browser part." : "Its browser part loads once it is on."),
    app.failed.includes(p.id) ? h("p", { class: "error" }, "Its browser part failed to load (see the console).") : null));

  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "Saving…";
    status.className = "settings-status";
    try {
      await sendJson("PUT", ws("api/settings"), { plugins: changes });
      for (const k of Object.keys(changes)) delete changes[k];
      touched();
      status.textContent = "Saved. The plugins are reloaded.";
      el.dispatchEvent(new CustomEvent("settings-saved", { bubbles: true }));
    } catch (error) {
      status.className = "settings-status error";
      status.setAttribute("role", "alert");
      status.textContent = `Not saved: ${error.message}`;
      save.disabled = disabled;
    }
  });
  revert.addEventListener("click", () => pluginsPart(el, may));

  el.replaceChildren(...[
    h("p", { class: "settings-lede" }, "This workspace's plugins, kept in ", h("code", {}, settings.file || "workbench.config.json"), "."),
    ...(plugins.length ? groups : [h("p", { class: "empty" }, "This Workbench includes no plugins: it is the core alone.")]),
    plugins.length ? h("div", { class: "settings-actions" }, save, revert, status) : null].filter(Boolean));
}

// The page drawn last: its tab bar follows the plugins' tabs (they may register after it is drawn).
let redrawTabs = null;
watch("settings", () => redrawTabs?.());

export async function render(el, params = {}) {
  const may = mayChangeSettings(workspace());
  const bar = h("div", { class: "settings-tabs", role: "tablist", "aria-label": "Settings" });
  const body = h("div", { class: "settings-tab-body" });
  const panels = new Map();          // tab id → its panel, drawn the first time it is shown
  let tabs = [];
  let wanted = params.tab || "plugins";   // the tab asked for (by ?tab= or a click), shown once it is there
  const show = (tab) => {
    for (const b of bar.children) b.setAttribute("aria-selected", String(b.dataset.tab === tab.id));
    for (const [id, box] of panels) box.hidden = id !== tab.id;
    if (panels.has(tab.id)) return;
    const box = h("div", { class: "settings-tab-panel", role: "tabpanel", dataset: { tab: tab.id } });
    panels.set(tab.id, box);
    body.append(box);
    Promise.resolve(tab.render(box)).catch((error) => box.replaceChildren(h("p", { class: "error", role: "alert" }, error.message)));
  };
  const drawTabs = () => {
    tabs = [
      { id: "plugins", label: "Plugins", render: (box) => pluginsPart(box, may) },
      { id: "navigation", label: "Navigation", render: (box) => box.replaceChildren(navigationPart()) },
      { id: "access", label: "Access", render: (box) => accessPart(box, may) },
      ...settingsTabs().map((t) => ({ id: t.id, label: t.label, key: t.key, render: (box) => t.render(box, { canChange: may.ok, why: may.why }) })),
    ];
    bar.replaceChildren(...tabs.map((t) => h("button", { type: "button", role: "tab", class: "settings-tab", dataset: { tab: t.id, key: t.key || `core.${t.id}` },
      onclick: () => { wanted = t.id; show(t); } }, t.label)));
    show(tabs.find((t) => t.id === wanted) || tabs[0]);
  };
  el.replaceChildren(h("div", { class: "settings-page" },
    h("h1", {}, "Settings"),
    may.ok ? null : h("p", { class: "settings-note settings-refused", role: "note", id: "settingsRefused" }, may.why),
    bar, body));
  redrawTabs = () => { if (bar.isConnected) drawTabs(); };
  drawTabs();
}
