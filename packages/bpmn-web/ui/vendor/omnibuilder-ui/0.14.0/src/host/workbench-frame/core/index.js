// The core's own items, registered through the same workbench object plugins get (as the registrant "core"):
// the Files tab, the Details tab of the side panel, the search box and who you are in the top bar, Settings below the navigator, the index status,
// Customize and the theme in the line under it, the Settings and Search pages, and the As is view.
import { h } from "../lib/dom.js";
import { popover } from "../lib/popover.js";
import { workspace, sendJson } from "../lib/http.js";
import { app, on, privilegeLabel, privilegeOf } from "../state.js";
import * as filesTab from "./files-tab.js";
import * as search from "./search.js";
import * as settingsPage from "./settings-page.js";
import { asIs } from "./file-view.js";
import * as theme from "./theme.js";
import * as details from "./details.js";
import * as customize from "../places/customize.js";
import * as stack from "./page-stack.js";

/** Who you are: this machine, signed in, or a guest; your access here; signing in and out, when this Workbench offers it. */
let userButton = null;
let userCard = null;
function fillUser() {
  if (!userButton) return;
  const local = app.you ? app.you.local : app.admin;
  const name = app.you?.signedIn || (local ? "This machine" : "Guest");
  const access = privilegeLabel(privilegeOf(workspace()));
  userButton.replaceChildren(
    h("span", { class: "user-avatar user-avatar-empty", "aria-hidden": "true" }, local ? "⌂" : "👤"),
    h("span", { class: "user-meta" }, h("span", { class: "user-name" }, name), h("span", { class: "user-role" }, access)));
  userButton.setAttribute("aria-label", `You: ${name}, ${access} here`);
  userCard.replaceChildren(
    h("strong", {}, name),
    h("p", {}, local ? "You use the Workbench on the machine it runs on." : app.you?.signedIn ? "You are signed in from another machine." : "You are on another machine, not signed in."),
    h("dl", {}, h("dt", {}, "Privilege here"), h("dd", {}, access), h("dt", {}, "Admin"), h("dd", {}, app.admin ? "yes: you may add and remove workspaces" : "no")),
    signInLine());
}
/** Where signing in starts (the sign-in page, coming back to this page), or null when it isn't offered. */
export function signInLink(label = `Sign in with ${app.you?.signIn?.with || ""}`) {
  const offer = app.you?.signIn;
  if (!offer || app.you?.signedIn) return null;
  return h("a", { class: "user-sign-in", href: `${offer.page}?then=${encodeURIComponent(location.hash)}` }, label);
}
function signInLine() {
  if (!app.you?.signIn) return h("p", { class: "settings-help" }, "Signing in isn't set up on this Workbench.");
  if (!app.you.signedIn) return h("p", {}, signInLink());
  const out = h("button", { type: "button", class: "user-sign-out" }, "Sign out");
  out.addEventListener("click", async () => {
    out.disabled = true;
    try { await sendJson("POST", "api/sign-in/out", {}); } catch { /* signed out or not, the page shows which */ }
    location.reload();
  });
  return h("p", {}, out);
}
function renderUser(el) {
  userButton = h("button", { type: "button", id: "userButton", class: "current-user-toggle", "aria-haspopup": "dialog" });
  userCard = h("div", { class: "current-user-popover", role: "dialog", "aria-label": "Who you are" });
  const wrap = h("div", { class: "current-user-wrap" }, userButton, userCard);
  fillUser();
  popover({ wrap, button: userButton, panel: userCard });
  el.append(wrap);
}
on("workspaces", fillUser);
on("workspace", fillUser);

/** What search covers: the files of the workspace it can see (hidden and git-ignored ones left out); live or not. */
let pill = null;
const count = (node) => (node?.children || []).reduce((n, c) => n + (c.kind === "file" ? 1 : count(c)), 0);
function fillIndexStatus() {
  if (!pill) return;
  const files = count(app.tree);
  const more = app.tree?.truncated ? "+" : "";
  pill.classList.toggle("live", app.live);
  pill.replaceChildren(h("span", { class: "index-status-dot", "aria-hidden": "true" }), `${files}${more} file${files === 1 ? "" : "s"}`);
  pill.title = `Search covers the names and text of ${files}${more} file${files === 1 ? "" : "s"} in this workspace (hidden and git-ignored files left out). ${app.live ? "Live: it follows changes on disk." : "Not connected: changes on disk show after a reload."}`;
  pill.setAttribute("aria-label", pill.title);
}
function renderIndexStatus(el) {
  pill = h("div", { id: "indexStatus", class: "index-status", role: "status" });
  fillIndexStatus();
  el.append(pill);
}
on("tree", fillIndexStatus);
on("live", fillIndexStatus);

function renderTheme(el) {
  const select = h("select", { id: "themeToggle", "aria-label": "Theme" }, theme.CHOICES.map(([v, label]) => h("option", { value: v }, label)));
  select.value = theme.choice();
  select.addEventListener("change", () => theme.set(select.value));
  el.append(h("label", { class: "theme-toggle", title: "Colour theme" }, h("span", { class: "theme-toggle-label" }, "Theme"), select));
}

/** @param {import("../registry.js").Workbench} wb */
export function register(wb) {
  wb.tab({ id: "files", label: "Files", order: 10, render: filesTab.render });
  details.register(wb);
  wb.headerAction({ id: "search", label: "Search", order: 10, render: search.renderBox });
  wb.headerAction({ id: "user", label: "Who you are", order: 100, render: renderUser });
  wb.bottomItem({ id: "settings", label: "Settings", icon: "⚙", order: 100, run: () => wb.openPage("settings") });
  wb.bottomItem({ id: "index-status", label: "Index status", order: 10, render: renderIndexStatus });
  wb.bottomItem({ id: "customize", label: "Customize", order: 20, render: (el) => el.append(h("button", { type: "button", id: "customizeBtn", class: "customize-btn", title: "Customize: move, hide or show the tools of the top bar, the navigator and the side panel", onclick: () => customize.start() }, "Customize")) });
  wb.bottomItem({ id: "theme", label: "Theme", order: 30, render: renderTheme });
  wb.page({ id: "settings", label: "Settings", render: settingsPage.render });
  wb.page({ id: "search", label: "Search", render: search.renderResults });
  wb.viewer({ id: "as-is", label: "As is", matches: () => true, render: asIs });
  wb.pageTool({ id: "stacked", label: "Stacked pages: open links beside this page instead of replacing it", icon: "⫼", order: 30,
    when: (stat) => stat.kind === "file", pressed: () => stack.enabled(), run: () => stack.setEnabled(!stack.enabled()) });
}
