// The shell: the menu (three environments, seven places) and the page in the hash (#workbench?view=testing). A page is
// a module with title, render(params) and, optionally, act(name, element). Places not in the shell yet open today's
// pages, which stay as they are until their page here replaces them.
import { esc, load, fixtureMode } from './lib.js';
import * as workbench from './pages/workbench.js';
import * as admin from './pages/admin.js';
import * as frame from './pages/frame.js';
import * as cases from './pages/cases.js';

const PAGES = { workbench, admin, frame, cases };
/** A place still on today's page: shown framed in the shell (pages/frame.js). */
const within = (to, base) => base === '/' || base === '/dashboard' ? to === base : to === base || to.startsWith(base + '/');
const framed = (to, label, needs) => [`#frame?${new URLSearchParams({ to, title: label })}`, label, 'frame', p => within((p.to ?? '').split(/[?#]/)[0], to.split(/[?#]/)[0]), needs];
const NAV = [
  ['Design', [['#workbench', 'Design Workbench', 'workbench', p => p.view !== 'testing'], ['#workbench?view=testing', 'Testing', 'workbench', p => p.view === 'testing']]],
  ['Work', [framed('/ui/tasks/', 'Tasks'), ['#cases', 'Cases', 'cases'], framed('/dashboard/performance', 'Performance')]],
  ['Operations', [['#admin', 'Administration', 'admin', null, 'administer'], framed('/dashboard/settings', 'Settings')]],
];
const MORE = [framed('/dashboard/playground', 'Playground', 'design'), framed('/dashboard/catalog', 'Model catalog', 'design'),
  framed('/dashboard/notifications', 'Notifications'), ['/?owf', "Today's Workbench"]];

const app = document.getElementById('app');
let me = { may: {} };

export function route() {
  const [name, query] = (location.hash.slice(1) || 'workbench').split('?');
  return { name: PAGES[name] ? name : 'workbench', params: Object.fromEntries(new URLSearchParams(query ?? '')) };
}
/** Goes to a page with its params (replacing them). */
export function go(name, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  location.hash = name + (q ? '?' + q : '');
}

async function render() {
  const { name, params } = route();
  const page = PAGES[name];
  const link = ([href, label, pageName, active, needs]) => needs && !me.may?.[needs] ? '' :
    `<a href="${href}" class="${pageName === name && (!active || active(params)) ? 'on' : ''}">${esc(label)}${href.startsWith('#') ? '' : ' <span class="ext">↗</span>'}</a>`;
  app.innerHTML = `<div class="shell"><nav class="nav"><div class="brand">OWF<span>${esc(me.version ?? '')}${fixtureMode ? ' · sample data' : ''}</span></div>
      ${NAV.map(([env, items]) => `<h4>${env}</h4>${items.map(link).join('')}`).join('')}
      <div class="aside">${MORE.map(link).join('')}
        <div class="who">${esc(me.userName ?? '')}${me.environment ? ` · ${esc(me.environment)}` : ''}</div></div></nav>
    <div class="main" id="main"><div class="body muted">Loading…</div></div></div>`;
  try { await page.render(document.getElementById('main'), params); }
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
render();
