// Today's pages in the shell (#frame?to=/dashboard/settings): a page of this server, framed, keeps the shell's menu
// around it; framed, it draws no menu bar of its own (userAccess/pages.ts). Where it goes inside is kept in the address,
// so a reload or a link returns there. A place moves into the shell for good when its own page replaces this.
import { esc } from '../lib.js';

export const title = 'Page';

/** Only this server's pages: a path, never another site's address (//host, or /\host, which browsers read as one); not the shell itself. */
const safe = to => typeof to === 'string' && to.startsWith('/') && !/^\/[/\\]/.test(to) && !/^\/ui\/?([?#]|$)/.test(to) ? to : '/dashboard';
export { safe };

export async function render(el, params) {
  const to = safe(params.to);
  el.innerHTML = `<div class="head slim"><span class="muted small" id="frameTitle">${esc(params.title || '')}</span>
      <a class="btn" id="frameAlone" style="margin-left:auto" href="${esc(to)}" target="_blank" rel="noopener">Open by itself ↗</a></div>
    <iframe id="frame" class="framed-page" src="${esc(to)}" title="${esc(params.title || to)}"></iframe>`;
  const frame = el.querySelector('#frame');
  frame.addEventListener('load', () => {
    let doc;
    try { doc = frame.contentDocument; } catch { return; }     // left this server: nothing more to say
    if (!doc) return;
    const here = frame.contentWindow.location.pathname + frame.contentWindow.location.search + frame.contentWindow.location.hash;
    const heading = () => doc.querySelector('h1')?.textContent?.trim() || doc.title || '';
    el.querySelector('#frameTitle').textContent = heading();
    // a page that draws itself (an application's single-page app): its heading once drawn
    setTimeout(() => { try { el.querySelector('#frameTitle').textContent = heading(); } catch { } }, 700);
    el.querySelector('#frameAlone').href = here;
    // the address follows the page inside, without drawing again
    const q = new URLSearchParams({ to: here });
    history.replaceState(null, '', `${location.pathname}${location.search}#frame?${q}`);
  });
}
