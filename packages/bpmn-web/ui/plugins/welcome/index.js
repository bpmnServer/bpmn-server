// A site's welcome page, as a plugin of @omnibuilder/ui: what the site is for, in the words its flavor gives it
// (settings: title, text, points, links, start, next, about). A visitor sees it at their first visit to the home page,
// and at each visit after until they tick "Don't remind me next time" (kept in this browser, for this site); About
// this site, in the header, opens it again. It was OWF's shell page ui/pages/welcome.js (ui-shell.json's welcome).

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Where the visitor said not to be shown it again: this browser, this site (the shell's key: one choice for both). */
const DISMISSED = `owf-welcome-dismissed:${location.host}`;
const dismissed = () => { try { return localStorage.getItem(DISMISSED) === 'yes'; } catch { return false; } };
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export function activate(host) {
  const { navigation } = host.services;
  const s = host.settings ?? {};
  const w = { title: typeof s.title === 'string' ? s.title : null, text: strings(s.text), points: strings(s.points),
    links: (Array.isArray(s.links) ? s.links : []).filter((l) => l && typeof l.label === 'string' && typeof l.href === 'string'),
    start: typeof s.start === 'string' ? s.start : 'Continue', next: typeof s.next === 'string' ? s.next : '' };
  const styles = document.createElement('link');
  styles.rel = 'stylesheet'; styles.href = new URL('./welcome.css', import.meta.url).href;
  document.head.append(styles);
  host.contribute('page', {
    id: 'welcome', label: 'Welcome', address: 'welcome',
    render(el) {
      const link = (l) => (l.href.startsWith('#') || l.href.startsWith('/')
        ? `<a class="btn" href="${esc(l.href)}">${esc(l.label)}</a>`
        : `<a class="btn" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} <span class="ext">↗</span></a>`);
      el.innerHTML = `<div class="owf-welcome"><div class="welcome-card">
          ${w.title ? `<h1>${esc(w.title)}</h1>` : ''}
          ${w.text.map((p) => `<p>${esc(p)}</p>`).join('')}
          ${w.points.length ? `<ul class="welcome-points">${w.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
          ${w.links.length ? `<div class="welcome-links">${w.links.map(link).join('')}</div>` : ''}
          <div class="welcome-close">
            <label class="welcome-dismiss"><input type="checkbox" ${dismissed() ? 'checked' : ''}> Don't remind me next time</label>
            <button type="button" class="btn primary welcome-start">${esc(w.start)}</button>
          </div></div></div>`;
      el.querySelector('.welcome-start').addEventListener('click', () => {
        try { if (el.querySelector('.welcome-dismiss input').checked) localStorage.setItem(DISMISSED, 'yes'); else localStorage.removeItem(DISMISSED); } catch { /* not kept */ }
        navigation.go(w.next);
      });
      return () => { el.textContent = ''; };
    },
  });
  host.contribute('headerAction', { id: 'welcome.about', label: typeof s.about === 'string' ? s.about : 'About this site', run: () => navigation.go('welcome') });
  // a first visit to the home page: the welcome first (the home page stays the site's, so Back leaves it)
  if (!dismissed() && !navigation.current()) navigation.go('welcome');
  return () => styles.remove();
}
