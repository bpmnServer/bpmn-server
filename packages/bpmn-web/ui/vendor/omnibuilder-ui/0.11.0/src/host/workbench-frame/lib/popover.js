// A button that opens a popover (a menu, the workspace switcher, who you are): click or Enter opens it, Escape
// or a click elsewhere closes it and focus goes back to the button; in a menu the arrow keys move between items.
const open = new Set();

function closeAll(except) { for (const p of [...open]) if (p !== except) p.close(false); }

document.addEventListener("pointerdown", (event) => {
  for (const p of [...open]) if (!p.wrap.contains(event.target)) p.close(false);
});

/**
 * Wires `button` to show and hide `panel` (both inside `wrap`).
 * @param {{ wrap: HTMLElement, button: HTMLElement, panel: HTMLElement, onOpen?: () => void }} parts
 */
export function popover({ wrap, button, panel, onOpen }) {
  panel.hidden = true;
  button.setAttribute("aria-expanded", "false");
  const items = () => [...panel.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"]), button:not([disabled]), input, select, a[href]')];
  const self = {
    wrap,
    open(focusFirst = false) {
      closeAll(self);
      onOpen?.();
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      open.add(self);
      if (focusFirst) items()[0]?.focus();
    },
    close(focusButton = true) {
      if (panel.hidden) return;
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      open.delete(self);
      if (focusButton) button.focus();
    },
  };
  button.addEventListener("click", () => (panel.hidden ? self.open() : self.close(false)));
  button.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    if (panel.hidden) self.open(true); else items()[0]?.focus();
  });
  wrap.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) { event.preventDefault(); event.stopPropagation(); self.close(); return; }
    if (panel.hidden || !["ArrowDown", "ArrowUp"].includes(event.key) || !panel.contains(event.target)) return;
    const list = items();
    const at = list.indexOf(document.activeElement);
    event.preventDefault();
    list[(at + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
  });
  return self;
}
