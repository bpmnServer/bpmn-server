// The theme: Auto (the system's), Light or Dark, remembered in this browser ("mde-wb:theme"). A data-theme
// attribute on <html> picks the colours (frame.css, the current Workbench's variables); index.html applies the
// remembered one before the first paint. Plugins hear the theme in force through workbench.theme.
import { load, save } from "../lib/store.js";

export const CHOICES = [["system", "Auto"], ["light", "Light"], ["dark", "Dark"]];
const listeners = new Set();
const media = window.matchMedia?.("(prefers-color-scheme: dark)");

/** The choice: "system", "light" or "dark". */
export const choice = () => { const t = load("theme"); return CHOICES.some(([v]) => v === t) ? t : "system"; };
/** The theme in force: "light" or "dark". */
export const current = () => { const c = choice(); return c === "system" ? (media?.matches ? "dark" : "light") : c; };

function apply() {
  const c = choice();
  if (c === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", c);
  const now = current();
  for (const fn of [...listeners]) { try { fn(now); } catch (error) { console.error("theme listener", error); } }
}

export function set(value) { save("theme", CHOICES.some(([v]) => v === value) ? value : "system"); apply(); }

/** `fn(theme)` on each change of the theme in force; returns off(). */
export function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }

media?.addEventListener?.("change", () => { if (choice() === "system") apply(); });
apply();
