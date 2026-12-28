// The shell: the menu (three environments, seven places) and the page in the hash (#workbench?view=testing). A page is
// a module with title, render(params) and, optionally, act(name, element). Places not in the shell yet open today's
// pages, which stay as they are until their page here replaces them.
import { esc, load, fixtureMode } from './lib.js';
import { go, setRouteResolver } from './route.js';
import * as workbench from './pages/workbench.js';
import * as admin from './pages/admin.js';
import * as frame from './pages/frame.js';
import * as cases from './pages/cases.js';
import * as catalog from './pages/catalog.js';
import * as welcome from './pages/welcome.js';

const PAGES = { workbench, admin, frame, cases, catalog, welcome };
/** A place still on today's page: shown framed in the shell (pages/frame.js). */
const within = (to, base) => base === '/' || base === '/dashboard' ? to === base : to === base || to.startsWith(base + '/');
const framed = (to, label, needs) => [`#frame?${new URLSearchParams({ to, title: label })}`, label, 'frame', p => within((p.to ?? '').split(/[?#]/)[0], to.split(/[?#]/)[0]), needs];
/**
 * The menu: the application's sections first (ui-shell.json: its pages, framed), then OWF's. Today's pages (classic) are
 * offered unless the application says `classic: false`: then only the new ones. `places` (ui-shell.json) offers only
 * those of OWF's places (a catalog site: ["catalog"]).
 */
const nav = shell => {
  const classic = shell?.classic !== false;
  const place = (key, item) => !shell?.places || shell.places.includes(key) ? [item] : [];
  const owf = [
    ['Work', [...place('tasks', framed('/ui/tasks/', 'Tasks')), ...place('cases', ['#cases', 'Cases', 'cases']),
      ...(classic ? place('analytics', framed('/dashboard/performance', 'Analytics')) : [])]],
    ['Design', [...place('workbench', ['#workbench', 'Design Workbench', 'workbench', p => p.view !== 'testing', 'design']),
      ...place('testing', ['#workbench?view=testing', 'Testing', 'workbench', p => p.view === 'testing', 'design']),
      ...place('catalog', ['#catalog', 'Model catalog', 'catalog', null, 'catalog'])]],
    ['Operations', [...place('admin', ['#admin', 'Administration', 'admin', null, 'administer']),
      ...(classic ? place('settings', framed('/dashboard/settings', 'Settings')) : [])]],
  ];
  // an application's section named as one of OWF's (Work, Design, Operations) adds its pages there, after OWF's
  const own = [];
  for (const s of shell?.sections ?? []) {
    const pages = s.pages.map(p => framed(p.to, p.label));
    const into = owf.find(([title]) => title.toLowerCase() === String(s.title).toLowerCase());
    if (into) into[1].push(...pages); else own.push([s.title, pages]);
  }
  return [...own, ...owf];
};
const more = shell => shell?.classic === false ? [] : [framed('/dashboard/notifications', 'Notifications'), ['/?owf', "Today's Workbench"]];
/** Where the shell opens: the application's home (an address, framed, or a page of the shell's: #catalog), else the
 * Workbench for a designer, else their tasks. */
const home = () => me.shell?.home?.startsWith('#') ? me.shell.home.slice(1)
  : me.shell?.home ? `frame?${new URLSearchParams({ to: me.shell.home, title: me.shell.brand ?? '' })}`
  : me.may?.design ? 'workbench' : `frame?${new URLSearchParams({ to: '/ui/tasks/', title: 'Tasks' })}`;

const app = document.getElementById('app');
let me = { may: {} };

export function route() {
  const [name, query] = (location.hash.slice(1) || 'workbench').split('?');
  const fallback = me.shell?.places && !me.shell.places.includes('workbench') ? home().split('?')[0] : 'workbench';
  return { name: PAGES[name] ? name : PAGES[fallback] ? fallback : 'workbench', params: Object.fromEntries(new URLSearchParams(query ?? '')) };
}
setRouteResolver(route);
export { go };

async function render() {
  const { name, params } = route();
  const page = PAGES[name];
  const link = ([href, label, pageName, active, needs]) => needs && !me.may?.[needs] ? '' :
    `<a href="${href}" class="${pageName === name && (!active || active(params)) ? 'on' : ''}">${esc(label)}${href.startsWith('#') ? '' : ' <span class="ext">↗</span>'}</a>`;
  const sections = nav(me.shell).map(([env, items]) => [env, items.map(link).join('')]).filter(([, html]) => html);
  // no menu for a guest where ui-shell.json says so (a catalog site): the page alone; sign-in is /login, typed
  const noMenu = me.guest && me.shell?.menu === false;
  // the site's home page (ui-shell.json welcome): its text given; "About this site" opens it again
  const about = me.shell?.welcome && name !== 'welcome' ? `<a href="#welcome?${esc(new URLSearchParams({ next: location.hash.slice(1) }).toString())}">About this site</a>` : '';
  const show = el => page.render(el, params, name === 'welcome' ? me.shell?.welcome : undefined);
  if (noMenu) {
    app.innerHTML = `<div class="shell no-menu">${about ? `<div class="about-site">${about}</div>` : ''}<div class="main" id="main"><div class="body muted">Loading…</div></div></div>`;
    try { await show(document.getElementById('main')); }
    catch (error) { document.getElementById('main').innerHTML = `<div class="body"><p class="note">${esc(error.message)}</p></div>`; }
    return;
  }
  app.innerHTML = `<div class="shell"><nav class="nav"><div class="brand">${esc(me.shell?.brand ?? 'OWF')}<span>${me.shell?.brand ? 'with OWF' : esc(me.version ?? '')}${fixtureMode ? ' · sample data' : ''}</span></div>
      ${sections.map(([env, html]) => `<h4>${esc(env)}</h4>${html}`).join('')}
      <div class="aside">${about}${more(me.shell).map(link).join('')}
        ${me.shell?.account ? `<a href="#frame?${esc(new URLSearchParams({ to: me.shell.account, title: 'My account' }).toString())}">My account</a>` : ''}
        ${me.guest ? `<a href="/login">Sign in</a>` : me.shell?.signOut ? `<a href="${esc(me.shell.signOut)}">Sign out</a>` : ''}
        <div class="who">${me.guest ? 'Guest' : esc(me.userName ?? '')}${me.environment ? ` · ${esc(me.environment)}` : ''}</div></div></nav>
    <div class="main" id="main"><div class="body muted">Loading…</div></div></div>`;
  try { await show(document.getElementById('main')); }
  catch (error) { document.getElementById('main').innerHTML = `<div class="body"><p class="note">${esc(error.message)}</p></div>`; }
}

app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { name } = route();
  if (PAGES[name].act) { e.preventDefault(); PAGES[name].act(el.dataset.act, el); }
});
addEventListener('hashchange', render);
me = (fixtureMode ? { userName: 'designer', may: { design: true, administer: true }, version: 'sample' } : await load('me').catch(() => ({ may: {} }))) ?? { may: {} };
// a first visit (or one who has not said not to be reminded): the site's home page first, then where the site opens
if (!location.hash) history.replaceState(null, '', '#' + (me.shell?.welcome && !welcome.dismissed() ? `welcome?${new URLSearchParams({ next: home() })}` : home()));
render();
