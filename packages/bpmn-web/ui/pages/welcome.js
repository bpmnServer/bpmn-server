// The site's home page: what this site is for (ui-shell.json's `welcome`: its title, its text, its points, its links, the
// other site's too), shown at a visitor's first visit, and again each visit until they tick "Don't remind me next time"
// (kept in this browser). "About this site" opens it again. #welcome?next=<where the site opens> (the shell gives it).
import { esc } from '../lib.js';

export const title = 'Welcome';
/** Where the visitor said not to be shown it again: this browser, this site. */
export const DISMISSED = `owf-welcome-dismissed:${location.host}`;
export const dismissed = () => { try { return localStorage.getItem(DISMISSED) === 'yes'; } catch { return false; } };
let next = '';

export function render(el, params, welcome) {
  next = /^[a-z]+(\?.*)?$/.test(params.next ?? '') ? params.next : '';
  const w = welcome ?? { title: null, text: [], points: [], links: [], start: null };
  const link = l => l.href.startsWith('#') || l.href.startsWith('/')
    ? `<a class="btn" href="${esc(l.href)}">${esc(l.label)}</a>`
    : `<a class="btn" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} <span class="ext">↗</span></a>`;
  el.innerHTML = `<div class="body welcome"><div class="panel pad welcome-card">
      ${w.title ? `<h1>${esc(w.title)}</h1>` : ''}
      ${w.text.map(p => `<p>${esc(p)}</p>`).join('')}
      ${w.points.length ? `<ul class="welcome-points">${w.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      ${w.links.length ? `<div class="row welcome-links">${w.links.map(link).join('')}</div>` : ''}
      <div class="row welcome-close">
        <label class="welcome-dismiss"><input type="checkbox" id="welcome-dismiss" ${dismissed() ? 'checked' : ''}> Don't remind me next time</label>
        <button class="btn primary" data-act="welcome-start">${esc(w.start ?? 'Continue')}</button>
      </div>
    </div></div>`;
}

export function act(name) {
  if (name !== 'welcome-start') return;
  const box = document.getElementById('welcome-dismiss');
  try { if (box?.checked) localStorage.setItem(DISMISSED, 'yes'); else localStorage.removeItem(DISMISSED); } catch { /* not kept */ }
  location.hash = next || '';
}
