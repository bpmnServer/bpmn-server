// A column's width, dragged by its handle (or the arrow keys on it), between bounds; remembered in this browser.
import { load, save } from "../lib/store.js";

/**
 * @param {{ handle: HTMLElement, variable: string, key: string, min: number, max: number, side: "left"|"right" }} o
 */
export function resizable({ handle, variable, key, min, max, side }) {
  const clamp = (w) => Math.max(min, Math.min(max, Math.round(w)));
  const set = (w) => { document.body.style.setProperty(variable, `${clamp(w)}px`); handle.setAttribute("aria-valuenow", String(clamp(w))); };
  const width = () => parseInt(getComputedStyle(document.body).getPropertyValue(variable), 10) || min;
  const stored = load(key);
  if (typeof stored === "number") set(stored);
  handle.setAttribute("aria-valuemin", String(min));
  handle.setAttribute("aria-valuemax", String(max));
  handle.tabIndex = 0;
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const start = width();
    handle.setPointerCapture(event.pointerId);
    handle.classList.add("active");
    document.body.classList.add("resizing");
    const moveTo = (e) => set(start + (side === "left" ? e.clientX - startX : startX - e.clientX));
    const end = () => {
      handle.removeEventListener("pointermove", moveTo);
      handle.classList.remove("active");
      document.body.classList.remove("resizing");
      save(key, width());
    };
    handle.addEventListener("pointermove", moveTo);
    handle.addEventListener("pointerup", end, { once: true });
    handle.addEventListener("pointercancel", end, { once: true });
  });
  handle.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key];
    if (!step) return;
    event.preventDefault();
    set(width() + (side === "left" ? step : -step));
    save(key, width());
  });
}
