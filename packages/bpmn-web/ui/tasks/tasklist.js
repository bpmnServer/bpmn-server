// The Tasklist: one page, six panels, every view customizable (from bpmn-internal's Tasklist prototype). In OWF
// (/ui/tasks/) it reads the server's data/tasklist.json, the person's tasks in the sample's shape, and sends what is
// done here to the server (serverSync): completed, claimed, released, assigned, started. With ?fixture it reads the
// sample (fixtures/tasklist.json) and keeps what is done in memory, as the prototype. Saved views go to localStorage.

import { Collaboration } from './collaboration.js';

// a person's own views (the built-in ones are the queues); v2: views and filters are one
const STORE = 'owf-tasklist-prototype-views-v6';
// the server's tasks, or the sample with ?fixture (nothing sent)
const FIXTURE = new URLSearchParams(location.search).has('fixture');
const DATA = FIXTURE ? 'fixtures' : 'data';
const app = document.getElementById('app');
// the site's pages (Project Work): here, the prototypes' folders; published as one site, its own
const SITE = window.OWF_SITE ?? { project: '../project-work/', tasks: './' };

const S = {
  data: null, views: [], viewId: null, cur: null,
  search: '', sel: null, autoNext: true, banner: null, customize: false,
  collapsed: {}, vals: {}, errors: {}, draft: '',
  // panel 4's tab: the task, or its case (diagram, simulation, timeline, documentation)
  tab: 'task', svgs: {}, sim: { pos: null, timer: null }, docEl: null,
  // the view being made ('new') or changed ('edit') in panel 2; null when panel 2 is closed
  editing: null, prevViewId: null,
  // collaboration: the component; the entity whose Share form is open ("task:t7"); where a new comment or attachment goes
  collab: null, sharing: null, on: 'task',
  // the entity whose collaboration menu is open ("task:t7", "instance:LA-1050")
  menu: null,
  // the panel in focus view (it takes the whole page), or null; not saved with the view
  focus: null,
  // watched views (by id) and the toolbar's Changes only
  watches: {}, changesOnly: false,
  // the Case tab's timeline: down the page, or across it; the browser keeps it
  timelineAcross: (() => { try { return localStorage.getItem('owf-tasklist-timeline') === 'across'; } catch { return false; } })(),
  // the tasks ticked in the list (multi-select), by id
  checked: new Set(),
  // the theme, the person's own (not a view's): light or dark, kept by the browser
  theme: (() => { try { return localStorage.getItem('owf-tasklist-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } })(),
  // the filter's More (task name, labels and case data, dates): open or not; not saved with the view
  more: false,
  // the attachment shown of each task's several selected (primaryViews), by task id
  pv: {},
  // the guide's step (a tour of the page, on the first visit and from View options), or -1 when it is not shown
  guide: -1,
};

// ---------- helpers ----------

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const me = () => S.data.user.userName;
const now = () => new Date(S.data.now);
/** When something done in this page happened: the sample's now, then a second later for each (so what is done after
 * "Mark all as seen" is newer than it). */
let ticks = 0;
const stamp = () => new Date(Date.parse(S.data.now) + (++ticks) * 1000).toISOString();
const caseOf = t => S.data.cases[t.instanceId] || { data: [], trail: [] };
const docOf = t => S.data.processes[t.processName]?.doc || { about: '', elements: {} };
const caseValue = (t, key) => (caseOf(t).data.find(d => d[0] === key) || [])[1] ?? '';
const nameOf = who => who === me() ? `${S.data.user.name} (you)` : S.collab.nameOf(who);
// the entities collaboration knows a task by: the task, and its instance
const taskRef = t => ({ type: 'task', id: t.id });
const caseRef = t => ({ type: 'instance', id: t.instanceId });
const person = () => ({ id: me(), groups: S.data.user.userGroups, teams: myTeams() });
const touches = (t, refs) => refs.some(r => (r.type === 'task' && r.id === t.id) || (r.type === 'instance' && r.id === t.instanceId));
const PRIORITY = { High: 3, Normal: 2, Low: 1 };

function ago(iso) {
  if (!iso) return '';
  const hours = (now() - new Date(iso)) / 36e5;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
function dueText(t) {
  if (!t.dueDate) return '';
  const day = d => Math.floor(new Date(d).getTime() / 864e5);
  const n = day(t.dueDate) - day(S.data.now);
  if (n === 0) return 'today';
  if (n === -1) return 'yesterday';
  if (n === 1) return 'tomorrow';
  return n < 0 ? `${-n} days ago` : `in ${n} days`;
}
const isOverdue = t => t.status === 'wait' && t.dueDate && new Date(t.dueDate) < now();
const size = bytes => bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// ---------- who sees what (the server decides this in OWF: hasPart, CaseAccess) ----------

/** The teams I am in (the directory's teams: people who work together, not a role). */
const myTeams = () => (S.data.directory.teams || []).filter(team => team.members.includes(me())).map(team => team.id);
const teamName = id => (S.data.directory.teams || []).find(team => team.id === id)?.name ?? id;
/** Whether I may claim it: offered to no one in particular, or to a group or a team of mine. */
function eligible(t) {
  const groups = t.candidateGroups || [], teams = t.candidateTeams || [];
  if (!groups.length && !teams.length) return true;
  return groups.some(g => S.data.user.userGroups.includes(g)) || teams.some(id => myTeams().includes(id));
}
/** Whom a task is offered to, said: groups, then teams. */
const offeredTo = t => [...(t.candidateGroups || []).map(g => `group ${g}`), ...(t.candidateTeams || []).map(id => `team ${teamName(id)}`)].join(', ');
// Work queues come from assignment; collaboration queues from the Collaboration component's relationships, on the
// task or on its case. All are queries over the same tasks.
const QUEUES = [
  { key: 'open', group: 'work', label: 'All open', test: t => t.status === 'wait' && (t.assignee === me() || (!t.assignee && eligible(t))) },
  { key: 'mine', group: 'work', label: 'Assigned to me', test: t => t.status === 'wait' && t.assignee === me() },
  { key: 'unassigned', group: 'work', label: 'Unassigned', test: t => t.status === 'wait' && !t.assignee && eligible(t) },
  { key: 'completed', group: 'work', label: 'Completed', test: t => t.status === 'end' && t.completedBy === me() },
  // completed in the last 7 days, by me or by others of my groups (a task I could have done)
  { key: 'recent', group: 'work', label: 'Recently completed', test: t => t.status === 'end' && now() - new Date(t.endedAt) <= 7 * 864e5 && (t.completedBy === me() || eligible(t)) },
  // every open task on a project's part, whoever has it: what a project is waiting on (Project Work)
  { key: 'project', group: 'work', label: 'Project work', test: t => !!t.target && t.status === 'wait' },
  { key: 'shared', group: 'collab', label: 'Shared with me', test: t => touches(t, S.collab.entities(person(), 'share')) },
  { key: 'bookmarked', group: 'collab', label: 'Bookmarked', test: t => touches(t, S.collab.entities(person(), 'bookmark')) },
  { key: 'following', group: 'collab', label: 'Following', test: t => touches(t, S.collab.entities(person(), 'follow')) },
  { key: 'mentions', group: 'collab', label: 'Mentions', test: t => touches(t, S.collab.mentioning(person())) },
];

// ---------- the list's columns ----------

const COLUMNS = {
  task: { name: 'Task', w: 'minmax(150px, 1.6fr)', value: t => t.ownLabel || t.name, strong: true },
  case: { name: 'Case', w: 'minmax(110px, 1.2fr)', value: t => t.caseLabel },
  process: { name: 'Process', w: 'minmax(100px, 1fr)', value: t => t.processName },
  employee: { name: 'Employee', w: 'minmax(90px, 1fr)', value: t => caseValue(t, 'Employee') },
  days: { name: 'Days', w: '48px', value: t => caseValue(t, 'Days') },
  due: { name: 'Due', w: 'minmax(80px, 0.9fr)', value: t => t.status === 'end' ? `done ${ago(t.endedAt)}` : (dueText(t) || '') },
  priority: { name: 'Priority', w: '70px', value: t => t.priority },
  assignee: { name: 'Assignee', w: 'minmax(80px, 0.9fr)', value: t => t.assignee ? nameOf(t.assignee) : 'Unassigned' },
  started: { name: 'Created', w: 'minmax(90px, 0.9fr)', value: t => ago(t.startedAt) },
  // what the work is on: a project's node (Project Work)
  target: { name: 'Target', w: 'minmax(120px, 1.2fr)', value: t => t.target?.path ?? '' },
};
const SORTS = { started: 'Created, oldest first', due: 'Due date', priority: 'Priority' };
/**
 * Sorting by any column (a header's click): each column's value to sort by, and which way it goes first (priority,
 * highest first; the rest ascending). A view keeps its column (`sort`) and its way (`order`).
 */
const SORT_VALUE = {
  task: t => (t.ownLabel || t.name).toLowerCase(), case: t => (t.caseLabel || '').toLowerCase(), process: t => t.processName.toLowerCase(),
  employee: t => String(caseValue(t, 'Employee')).toLowerCase(), days: t => Number(caseValue(t, 'Days')) || 0,
  due: t => t.dueDate ? new Date(t.dueDate).getTime() : Infinity, priority: t => PRIORITY[t.priority] || 0,
  assignee: t => t.assignee ? nameOf(t.assignee).toLowerCase() : '￿', started: t => new Date(t.startedAt).getTime(), target: t => (t.target?.path ?? '￿').toLowerCase(),
};
const firstOrder = key => key === 'priority' ? 'desc' : 'asc';
const orderOf = v => v.order || firstOrder(v.sort);

// ---------- the panels ----------

const PANELS = {
  filters: { no: 1, title: 'Filters', render: renderFilters },
  view: { no: 2, title: () => S.editing === 'new' ? 'New view' : `Edit view: ${S.cur.name}`, render: renderView },
  tasks: { no: 3, title: () => `Tasks · ${list().length}`, render: renderTasks, fixed: true },
  task: { no: 4, title: 'Task', render: renderTask, fixed: true },
  // what I can start: each process's start events (a person's), and those that start by themselves (a message, a timer)
  start: { no: 5, title: 'Start…', render: renderStart },
  case: { no: 6, title: 'Case details', render: renderCase },
};

// ---------- views: a whole page, named (Default, Ralph's Custom, Friday Tasks): its filter (queue, process,
// overdue), sort, columns and layout. Only views are in the toolbar's View list. The queues in panel 1 are filters:
// picking one, or refining, changes the current view until it is saved, saved as a new view, or reverted.

/** The views others shared with me (a view is an entity the Collaboration component shares, as a task is): read only. */
const sharedViews = () => (S.data.sharedViews || [])
  .filter(v => S.collab.relations({ type: 'view', id: v.id }, 'share').some(r => S.collab.covers(r.who, person())))
  .map(v => normView(clone(v)));
const viewById = id => S.views.find(v => v.id === id) ?? sharedViews().find(v => v.id === id);
const isShared = id => !S.views.some(v => v.id === id) && sharedViews().some(v => v.id === id);

// ---------- watching a view: what changed since I last looked. A watch keeps when I last looked (`since`), the tasks the
// view showed then (`seen`), the tasks I opened since (`opened`), and whether I am told (`notify`: each, daily, off). ----------

// a view's watch is its owner's: viewing as another person (Project Work), there is none
const watchOf = (id = S.viewId) => S.me0 && S.data.user !== S.me0 ? undefined : S.watches[id];
function persistWatches() { try { localStorage.setItem('owf-tasklist-watches', JSON.stringify(S.watches)); } catch { } }
/** What changed in a task since I last looked at it in this view (its case's history at it, comments, files), newest last. */
function changesOf(t, w) {
  const after = [w.since, w.opened?.[t.id]].filter(Boolean).sort().at(-1);
  const newer = at => at && at > after;
  const c = caseOf(t), tRef = taskRef(t), cRef = caseRef(t);
  return [
    ...c.trail.filter(e => e.text && (e.id === t.elementId || !e.id) && newer(e.at)).map(e => ({ at: e.at, text: `${e.text}${e.by ? ` (${e.by})` : ''}` })),
    ...[...S.collab.comments(tRef), ...S.collab.comments(cRef)].filter(x => newer(x.at)).map(x => ({ at: x.at, text: `a comment by ${S.collab.nameOf(x.by)}` })),
    ...[...S.collab.attachments(tRef), ...S.collab.attachments(cRef)].filter(x => newer(x.at)).map(x => ({ at: x.at, text: `${x.name} attached` })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}
/** A task\'s mark in a watched view: new (it was not in the view when I last looked), changed (with what), or none. */
function watchMark(t, w) {
  if (!w) return null;
  if (!w.seen.includes(t.id) && !w.opened?.[t.id]) return { kind: 'new', changes: [{ text: 'new in this view' }] };
  const changes = changesOf(t, w);
  return changes.length ? { kind: 'changed', changes } : null;
}
/** The tasks that left a watched view since I last looked, and why. */
function leftOf(w, shown) {
  if (!w) return [];
  const ids = new Set(shown.map(t => t.id));
  return w.seen.filter(id => !ids.has(id)).map(id => S.data.tasks.find(t => t.id === id)).filter(Boolean).map(t => ({
    t, why: t.status === 'end' ? `completed by ${nameOf(t.completedBy)}` : t.assignee && t.assignee !== me() ? `assigned to ${nameOf(t.assignee)}` : 'no longer matches the view',
  }));
}
/** In a watched view: how many changed (new, changed, left). */
function changeCount(w = watchOf()) {
  if (!w) return 0;
  const shown = list();
  return shown.filter(t => watchMark(t, w)).length + leftOf(w, shown).length;
}
const comparable = v => JSON.stringify([v.name, effectiveFilter(v.filter), v.sort, orderOf(v), v.columns, v.layout, v.top || [], [...(v.autohide || [])].sort(), v.widths || null, v.colWidths || {}, v.display || 'list', v.boardBy || 'state', !!v.groupTarget]);
const changed = () => !S.editing && viewById(S.viewId) && comparable(viewById(S.viewId)) !== comparable(S.cur);
function pickView(id) { S.viewId = id; S.cur = clone(viewById(id)); S.editing = null; S.banner = null; }

// ---------- the filter: one, the view's, in one panel (Filters: a side panel or a bar). The queue; a search; process,
// group, priority, overdue; and, under More, task name, business labels and case data, due and started dates. ----------

const FILTER_DEFAULTS = { queue: 'open', search: '', processName: '', group: '', priority: '', overdue: false, target: '', targetBelow: true, task: '', data: [], dueFrom: '', dueTo: '', startFrom: '', startTo: '' };
const fullFilter = f => ({ ...FILTER_DEFAULTS, ...f, data: (f?.data || []).map(r => ({ ...r })) });
/** The filter as it narrows: blank data rows (being filled in) do not count. */
const effectiveFilter = f => ({ ...fullFilter(f), data: fullFilter(f).data.filter(r => r.field && r.value !== '') });

function list(v = S.cur) {
  const f = effectiveFilter(v.filter);
  const queue = QUEUES.find(x => x.key === f.queue);
  let xs = S.data.tasks.filter(t => queue.test(t) && matchesFilter(t, f));
  const started = (a, b) => new Date(a.startedAt) - new Date(b.startedAt);
  // the completed queues: the latest completed first, unless the view sorts by something else
  if ((f.queue === 'completed' || f.queue === 'recent') && v.sort === 'started' && !v.order) return xs.sort((x, y) => new Date(y.endedAt) - new Date(x.endedAt));
  // by the view's column, its way; ties, oldest first
  const value = SORT_VALUE[v.sort] || SORT_VALUE.started, sign = orderOf(v) === 'desc' ? -1 : 1;
  return xs.sort((a, b) => {
    const x = value(a), y = value(b);
    return (x === y ? 0 : x === Infinity ? 1 : y === Infinity ? -1 : x < y ? -sign : sign) || started(a, b);
  });
}

const DATA_OPS = { contains: 'contains', eq: 'is', gt: 'more than', lt: 'less than' };
/** The models' business labels: each name once, with where each model reads it (as the dashboard's filter offers them). */
function labelFieldList() {
  const where = new Map();
  for (const [model, p] of Object.entries(S.data.processes))
    for (const l of p.labels || []) where.set(l.name, [...(where.get(l.name) || []), `${model}: ${l.path}`]);
  return [...where].map(([name, at]) => ({ name, where: at.join('; ') })).sort((a, b) => a.name.localeCompare(b.name));
}
/** A field's value for a task: "label:Days" from its model's label, "data:Days" from its case's data. */
function fieldValue(t, field) {
  const [kind, name] = [field.slice(0, field.indexOf(':')), field.slice(field.indexOf(':') + 1)];
  if (kind === 'label') {
    const l = (S.data.processes[t.processName]?.labels || []).find(x => x.name === name);
    return l ? caseValue(t, l.field) : '';
  }
  return caseValue(t, name);
}
const fieldName = field => field.slice(field.indexOf(':') + 1);
const dayOf = iso => (iso || '').slice(0, 10);
const dataFields = () => [...new Set(Object.values(S.data.cases).flatMap(c => c.data.map(d => d[0])))].sort();
const taskNames = () => [...new Set(S.data.tasks.map(t => t.name))].sort();
const groupNames = () => [...new Set(S.data.tasks.flatMap(t => t.candidateGroups || []))].sort();
function dataMatch(t, { field, op, value }) {
  const have = fieldValue(t, field);
  if (have === '') return false;
  const a = Number(have), b = Number(value), numbers = !isNaN(a) && !isNaN(b);
  if (op === 'contains') return String(have).toLowerCase().includes(value.toLowerCase());
  if (op === 'eq') return numbers ? a === b : String(have).toLowerCase() === value.toLowerCase();
  if (op === 'gt') return numbers ? a > b : String(have) > value;
  if (op === 'lt') return numbers ? a < b : String(have) < value;
  return true;
}
function matchesFilter(t, f) {
  const q = f.search.trim().toLowerCase();
  // the search also finds a project's part by its name (Web front end, Build)
  if (q && !`${t.ownLabel} ${t.caseLabel} ${t.processName} ${t.name} ${t.target?.path ?? ''}`.toLowerCase().includes(q)) return false;
  if (f.processName && t.processName !== f.processName) return false;
  if (f.group && !(t.candidateGroups || []).includes(f.group)) return false;
  if (f.priority && t.priority !== f.priority) return false;
  if (f.overdue && !isOverdue(t)) return false;
  // a project's target: the node, or any below it (Project Work)
  if (f.target && !(f.targetBelow === false ? t.target?.id === f.target : (t.target?.ids || []).includes(f.target))) return false;
  if (f.task && t.name !== f.task) return false;
  if (!f.data.every(row => dataMatch(t, row))) return false;
  if ((f.dueFrom || f.dueTo) && !t.dueDate) return false;
  if (f.dueFrom && dayOf(t.dueDate) < f.dueFrom) return false;
  if (f.dueTo && dayOf(t.dueDate) > f.dueTo) return false;
  if (f.startFrom && dayOf(t.startedAt) < f.startFrom) return false;
  if (f.startTo && dayOf(t.startedAt) > f.startTo) return false;
  return true;
}
/** What narrows the list, beyond the queue, as chips: [label, what clears it]. */
function filterChips(onlyMore = false) {
  const f = effectiveFilter(S.cur.filter), chips = [];
  if (!onlyMore) {
    if (f.search) chips.push([`"${f.search}"`, 'search']);
    if (f.processName) chips.push([f.processName, 'processName']);
    if (f.group) chips.push([`Group ${f.group}`, 'group']);
    if (f.priority) chips.push([`${f.priority} priority`, 'priority']);
    if (f.overdue) chips.push(['Overdue', 'overdue']);
    if (f.target) chips.push([`Target: ${(S.pwTargets || []).find(x => x.id === f.target)?.path ?? f.target}`, 'target']);
  }
  if (f.task) chips.push([`Task: ${f.task}`, 'task']);
  fullFilter(S.cur.filter).data.forEach((r, i) => { if (r.field && r.value !== '') chips.push([`${fieldName(r.field)} ${DATA_OPS[r.op]} ${r.value}`, `data:${i}`]); });
  if (f.dueFrom || f.dueTo) chips.push([`Due ${f.dueFrom || '…'} to ${f.dueTo || '…'}`, 'due']);
  if (f.startFrom || f.startTo) chips.push([`Started ${f.startFrom || '…'} to ${f.startTo || '…'}`, 'started']);
  return chips;
}
const filterSummary = () => [QUEUES.find(q => q.key === S.cur.filter.queue)?.label, ...filterChips().map(c => c[0])].join(' · ');

// the controls, for the side panel (stacked) and the bar (in a row)
function queueButtons(group, bar) {
  return QUEUES.filter(q => q.group === group && (q.key !== 'project' || S.pwTargets)).map(q => bar
    ? `<button type="button" class="fchip ${S.cur.filter.queue === q.key ? 'on' : ''}" data-act="queue" data-id="${q.key}" aria-pressed="${S.cur.filter.queue === q.key}">${esc(q.label)} <span class="count">${S.data.tasks.filter(q.test).length}</span></button>`
    : `<button type="button" class="queue ${S.cur.filter.queue === q.key ? 'on' : ''}" data-act="queue" data-id="${q.key}" aria-pressed="${S.cur.filter.queue === q.key}"><span>${esc(q.label)}</span><span class="count">${S.data.tasks.filter(q.test).length}</span></button>`).join('');
}
/**
 * The Project filter (Project Work): a dropdown of the project's breakdown, as a tree, each part with how many open tasks
 * are on it and below it in the queue and filters as they are, overdue ones said; a part picked narrows the list to it and
 * the parts below (or it alone). It is a filter: the view keeps it.
 */
/**
 * A part's place in the breakdown: the Project Work prototype's store, or, on a server, the application's tree of scopes
 * (ui-shell.json's scope). Both: the Project tab and dropdown failed on a server, which has no prototype store.
 */
const partParent = id => PW ? (PW.node(PWst, id)?.parent ?? null) : (S.scoped?.byId.get(id)?.parentId ?? null);
/** The parts above it, not itself. */
const partAncestors = id => PW ? PW.ancestry(PWst, id).slice(0, -1).map(a => a.id) : (S.scoped?.ancestry(id) ?? []).slice(0, -1);
const partName = id => PW ? (PW.node(PWst, id)?.name ?? id) : (S.scoped?.byId.get(id)?.path?.split(' › ').at(-1) ?? id);
/** The project's breakdown as a tree, with its counts: the Project tab's, and the Project dropdown's. */
function projectTree() {
  const f = fullFilter(S.cur.filter);
  const queue = QUEUES.find(q => q.key === f.queue);
  const base = S.data.tasks.filter(t => t.target && queue.test(t) && matchesFilter(t, { ...effectiveFilter(S.cur.filter), target: '' }));
  const count = id => base.filter(t => t.target.ids.includes(id));
  const kids = id => S.pwTargets.filter(x => partParent(x.id) === id);
  const q = (S.projFind || '').trim().toLowerCase();
  const row = x => {
    const n = count(x.id), late = n.filter(isOverdue).length, name = x.path.split(' › ').at(-1);
    const shut = (S.projShut ||= new Set()).has(x.id), hasKids = kids(x.id).length;
    return `<div class="pnode ${f.target === x.id ? 'on' : ''}" style="--depth:${q ? 0 : x.depth}">
        ${q ? '' : `<button type="button" class="twisty" data-act="proj-twisty" data-id="${esc(x.id)}" ${hasKids ? '' : 'disabled'} aria-label="${shut ? 'Open' : 'Close'} ${esc(name)}">${hasKids ? (shut ? '▸' : '▾') : '·'}</button>`}
        <button type="button" class="pname" data-act="target-pick" data-id="${esc(x.id)}" title="${esc(x.path)}">${esc(q ? x.path : name)}</button>
        ${late ? `<span class="late" title="${late} overdue">${late} late</span>` : ''}<span class="count ${n.length ? '' : 'zero'}">${n.length}</span>
      </div>`;
  };
  const visible = x => !q ? !partAncestors(x.id).some(id => S.projShut?.has(id)) : x.path.toLowerCase().includes(q);
  return `<input type="search" id="proj-find" data-act="proj-find" value="${esc(S.projFind || '')}" placeholder="Find a part" aria-label="Find a part of the project">
            <div class="pnode ${f.target ? '' : 'on'}"><button type="button" class="pname" data-act="target-pick" data-id="">All projects</button><span class="count">${base.length}</span></div>
            <div class="ptree">${S.pwTargets.filter(visible).map(row).join('') || '<p class="muted small">No part has that name.</p>'}</div>
            <label class="check small"><input type="checkbox" id="target-below" data-act="target-below" ${f.targetBelow === false ? '' : 'checked'}> with the parts below it</label>
            <p class="muted small menu-note">Counts: open tasks in this queue and filters, on the part and below.</p>
`;
}

function projectPicker() {
  const f = fullFilter(S.cur.filter), open = S.menu === 'project-picker';
  const chosen = S.pwTargets.find(x => x.id === f.target);
  const queue = QUEUES.find(q => q.key === f.queue);
  const base = S.data.tasks.filter(t => t.target && queue.test(t) && matchesFilter(t, { ...effectiveFilter(S.cur.filter), target: '' }));
  const count = id => base.filter(t => t.target.ids.includes(id));
  const kids = id => S.pwTargets.filter(x => partParent(x.id) === id);
  const q = (S.projFind || '').trim().toLowerCase();
  const row = x => {
    const n = count(x.id), late = n.filter(isOverdue).length, name = x.path.split(' › ').at(-1);
    const shut = (S.projShut ||= new Set()).has(x.id), hasKids = kids(x.id).length;
    return `<div class="pnode ${f.target === x.id ? 'on' : ''}" style="--depth:${q ? 0 : x.depth}">
        ${q ? '' : `<button type="button" class="twisty" data-act="proj-twisty" data-id="${esc(x.id)}" ${hasKids ? '' : 'disabled'} aria-label="${shut ? 'Open' : 'Close'} ${esc(name)}">${hasKids ? (shut ? '▸' : '▾') : '·'}</button>`}
        <button type="button" class="pname" data-act="target-pick" data-id="${esc(x.id)}" title="${esc(x.path)}">${esc(q ? x.path : name)}</button>
        ${late ? `<span class="late" title="${late} overdue">${late} late</span>` : ''}<span class="count ${n.length ? '' : 'zero'}">${n.length}</span>
      </div>`;
  };
  // the tree, a closed part's branch left out; a search: the parts whose path has it, flat
  const visible = x => !q ? !partAncestors(x.id).some(id => S.projShut?.has(id)) : x.path.toLowerCase().includes(q);
  return `
    <div class="field project-field">Project
      <div class="collab">
        <button type="button" class="project-btn ${f.target ? 'set' : ''} ${open ? 'on' : ''}" data-act="project-picker" aria-haspopup="dialog" aria-expanded="${open}" title="${esc(chosen?.path ?? 'Any part of any project')}">
          <span>${esc(chosen ? chosen.path.split(' › ').at(-1) : 'Any part')}</span><span class="count">${f.target ? count(f.target).length : base.length}</span> ▾</button>
        ${open ? `<div class="menu stays project-menu" role="dialog" aria-label="The project's parts">${projectTree()}</div>` : ''}
      </div>
    </div>`;
}

/**
 * Changed only: what changed since I last looked (new, changed, left), a filter as Overdue only is. It needs the view
 * watched (that is what remembers when I last looked): otherwise it is shown, off, and says so.
 */
function changedOnly() {
  const w = watchOf(), on = !!w && S.changesOnly;
  return `<label class="check ${w ? '' : 'unavailable'}" title="${w ? 'Only what changed since you last looked: new, changed, left' : 'Watch the view (its share icon) to see what changed since you last looked'}">
    <input type="checkbox" id="f-changed" data-act="changes-only" ${on ? 'checked' : ''} ${w && !S.editing ? '' : 'disabled'}> Changed only${w ? ` <span class="count">${changeCount(w)}</span>` : ''}</label>`;
}

/** side: in the side panel, where the project has its own tab (no dropdown). */
function quickControls(side = false) {
  const f = fullFilter(S.cur.filter), more = filterChips(true).length;
  const sel = (key, label, any, values) => `<label class="field">${label}<select id="f-${key}" data-act="f" data-key="${key}"><option value="">${any}</option>${values.map(v => `<option ${f[key] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  return `
    <label class="field fsearch">Search<input type="search" id="f-search" data-act="f-text" data-key="search" value="${esc(f.search)}" placeholder="Task, case or process"></label>
    ${sel('processName', 'Process', 'Any process', Object.keys(S.data.processes))}
    ${sel('group', 'Group', 'Any group', groupNames())}
    ${sel('priority', 'Priority', 'Any priority', ['High', 'Normal', 'Low'])}
    ${S.pwTargets && !side ? projectPicker() : ''}
    <label class="check"><input type="checkbox" id="f-overdue" data-act="f" data-key="overdue" ${f.overdue ? 'checked' : ''}> Overdue only</label>
    ${changedOnly()}
    <span class="row fbuttons">
      <button type="button" class="btn small ${S.more ? 'on' : ''}" data-act="more-toggle" aria-expanded="${S.more}">More${more ? ` (${more})` : ''} ${S.more ? '▴' : '▾'}</button>
      ${filterChips().length ? '<button type="button" class="btn small" data-act="filters-reset" title="Clear the search and every criterion (the queue stays)">Reset</button>' : ''}
    </span>`;
}
/** Under More: task name; business labels and case data; due and started dates. */
function moreControls(wide) {
  const f = fullFilter(S.cur.filter), fields = dataFields(), labels = labelFieldList();
  const rows = f.data.length ? f.data : [{ field: '', op: 'contains', value: '' }];
  return `
    <section class="adv ${wide ? 'wide' : ''}" aria-label="More criteria">
      <label class="field">Task name
        <select id="f-task" data-act="f" data-key="task"><option value="">Any task</option>${taskNames().map(n => `<option ${f.task === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      </label>
      <div class="field">Due between
        <span class="adv-dates"><input type="date" id="f-df" data-act="f" data-key="dueFrom" value="${f.dueFrom}" aria-label="Due from"> and <input type="date" id="f-dt" data-act="f" data-key="dueTo" value="${f.dueTo}" aria-label="Due to"></span>
      </div>
      <div class="field">Started between
        <span class="adv-dates"><input type="date" id="f-sf" data-act="f" data-key="startFrom" value="${f.startFrom}" aria-label="Started from"> and <input type="date" id="f-st" data-act="f" data-key="startTo" value="${f.startTo}" aria-label="Started to"></span>
      </div>
      <div class="field adv-data"><span>Business labels and case data</span>
        ${rows.map((r, i) => `
          <div class="adv-row">
            <select id="f-f${i}" data-act="f-data" data-row="${i}" data-key="field" aria-label="Field"><option value="">Field…</option>
              <optgroup label="Business labels">${labels.map(l => `<option value="label:${esc(l.name)}" title="${esc(l.where)}" ${r.field === 'label:' + l.name ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</optgroup>
              <optgroup label="Case data">${fields.map(x => `<option value="data:${esc(x)}" ${r.field === 'data:' + x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup></select>
            <select id="f-o${i}" data-act="f-data" data-row="${i}" data-key="op" aria-label="Operator">${Object.entries(DATA_OPS).map(([k, n]) => `<option value="${k}" ${r.op === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
            <input type="text" id="f-v${i}" data-act="f-data-text" data-row="${i}" data-key="value" value="${esc(r.value)}" aria-label="Value" placeholder="Value">
            <button type="button" class="tool" data-act="f-row-remove" data-row="${i}" aria-label="Remove this condition" ${rows.length === 1 ? 'disabled' : ''}>×</button>
          </div>`).join('')}
        <button type="button" class="btn small" data-act="f-row-add">+ Condition</button>
      </div>
      <div class="row adv-actions">
        <span class="small muted">${list().length} found</span>
        ${S.focus === 'tasks' ? '<button type="button" class="btn small" data-act="focus" data-id="tasks">⤡ Back to all panels</button>' : '<button type="button" class="btn small" data-act="search-full" title="The list over the whole page, with the filters above it">⤢ Full screen</button>'}
      </div>
    </section>`;
}
/** Collapsed: what More narrows by, as chips, each with ×. */
function moreChips() {
  const chips = filterChips(true);
  return chips.length ? `<div class="search-chips">${chips.map(([text, key]) => `<span class="fchip on">${esc(text)}<button type="button" class="tool" data-act="f-clear" data-key="${key}" aria-label="Remove ${esc(text)}">×</button></span>`).join('')}</div>` : '';
}

function renderFilters() {
  const chosen = (S.pwTargets || []).find(x => x.id === fullFilter(S.cur.filter).target);
  const tabs = S.pwTargets ? `<div class="filter-tabs" role="tablist">
      <button type="button" role="tab" class="${S.filterTab !== 'project' ? 'on' : ''}" aria-selected="${S.filterTab !== 'project'}" data-act="filter-tab" data-id="filters">Filters</button>
      <button type="button" role="tab" class="${S.filterTab === 'project' ? 'on' : ''}" aria-selected="${S.filterTab === 'project'}" data-act="filter-tab" data-id="project">Project${chosen ? `: ${esc(chosen.path.split(' › ').at(-1))}` : ''}</button>
    </div>` : '';
  if (S.pwTargets && S.filterTab === 'project') return `${tabs}<div class="project-tab">${projectTree()}</div>`;
  return `
    ${tabs}
    ${S.editing ? '' : `<div class="filters-share"><span class="muted small">The view: these filters and the page</span>${viewShareIcon()}</div>`}
    <div class="label">Work queues</div>
    <div class="stack-2">${queueButtons('work')}</div>
    <div class="label">Collaboration</div>
    <div class="stack-2">${queueButtons('collab')}</div>
    <div class="label">Narrow it</div>
    ${quickControls(true)}
    ${S.more ? moreControls(false) : moreChips()}`;
}

// Panel 2, the view editor: opened by New view or Edit view (top bar); what it changes shows at once, Save keeps it.
function renderView() {
  const procs = Object.keys(S.data.processes), shown = S.cur.layout.flat();
  const others = Object.keys(COLUMNS).filter(k => !S.cur.columns.includes(k));
  return `
    <label class="field">Name <input type="text" id="view-name" data-act="view-name" value="${esc(S.cur.name)}"></label>

    <div class="label">Tasks</div>
    <label class="field">Queue
      <select data-act="view-queue">${QUEUES.map(q => `<option value="${q.key}" ${S.cur.filter.queue === q.key ? 'selected' : ''}>${esc(q.label)}</option>`).join('')}</select>
    </label>
    <label class="field">Process
      <select data-act="process"><option value="">Any process</option>${procs.map(p => `<option ${S.cur.filter.processName === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
    </label>
    <label class="check"><input type="checkbox" data-act="overdue" ${S.cur.filter.overdue ? 'checked' : ''}> Overdue only</label>
    <label class="field">Sort by
      <span class="row"><select data-act="sort">${Object.entries(COLUMNS).map(([k, c]) => `<option value="${k}" ${S.cur.sort === k ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select data-act="sort-order" aria-label="Which way"><option value="asc" ${orderOf(S.cur) === 'asc' ? 'selected' : ''}>Ascending</option><option value="desc" ${orderOf(S.cur) === 'desc' ? 'selected' : ''}>Descending</option></select></span>
    </label>

    <div class="label">Columns, in order</div>
    <ol class="col-order">${S.cur.columns.map((k, i) => `
      <li><span>${esc(COLUMNS[k].name)}</span>
        <button type="button" class="tool" data-act="col-move" data-id="${k}" data-dir="-1" aria-label="Move ${esc(COLUMNS[k].name)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="tool" data-act="col-move" data-id="${k}" data-dir="1" aria-label="Move ${esc(COLUMNS[k].name)} down" ${i === S.cur.columns.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="tool" data-act="col-remove" data-id="${k}" aria-label="Remove ${esc(COLUMNS[k].name)}" ${S.cur.columns.length === 1 ? 'disabled' : ''}>×</button>
      </li>`).join('')}
    </ol>
    ${others.length ? `<label class="field">Add a column
      <select data-act="col-add"><option value="">Choose…</option>${others.map(k => `<option value="${k}">${esc(COLUMNS[k].name)}</option>`).join('')}</select></label>` : ''}

    <div class="label">Panels</div>
    ${Object.entries(PANELS).filter(([id]) => id !== 'view').map(([id, p]) => `
      <label class="check"><input type="checkbox" data-act="view-panel" data-id="${id}" ${p.fixed || shown.includes(id) ? 'checked' : ''} ${p.fixed ? 'disabled' : ''}> ${p.no} ${esc(typeof p.title === 'function' ? 'Tasks list' : p.title)}</label>`).join('')}
    <p class="muted small">To move panels: Customize panels, in the top bar.</p>

    <div class="row">
      <button type="button" class="btn primary" data-act="save-view">${S.editing === 'new' ? 'Create view' : 'Save'}</button>
      <button type="button" class="btn" data-act="cancel-view">Cancel</button>
      ${S.editing === 'edit' && S.cur.id !== 'default' ? '<button type="button" class="btn danger" data-act="delete-view">Delete</button>' : ''}
    </div>`;
}

/** The Tasks list's column selector: tick the columns; their order is set in Edit view. */
function columnsMenu() {
  return `
    <div class="menu stays columns-menu" role="menu" aria-label="Columns">
      ${Object.entries(COLUMNS).map(([k, c]) => `
        <label class="check"><input type="checkbox" data-act="column" data-id="${k}" ${S.cur.columns.includes(k) ? 'checked' : ''} ${S.cur.columns.length === 1 && S.cur.columns.includes(k) ? 'disabled' : ''}> ${esc(c.name)}</label>`).join('')}
      <p class="muted small">Their order: Edit view.</p>
    </div>`;
}

/**
 * Assign to…: a person (the assignee), a group or a team (whom it is offered to, no one has it until claimed). For one
 * task (`task:<id>`) or the ticked ones (`bulk`).
 */
function assignPicker(target) {
  const people = S.data.directory.people.filter(p => p.id !== me());
  return `
    <div class="menu stays assign-menu" role="dialog" aria-label="Assign to">
      <label class="field">Assign to
        <select id="assign-who-${esc(target)}" data-act="noop">
          <optgroup label="People"><option value="user:${esc(me())}">${esc(S.data.user.name)} (you)</option>${people.map(p => `<option value="user:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>
          <optgroup label="Groups">${S.data.directory.groups.map(g => `<option value="group:${esc(g)}">${esc(g)}</option>`).join('')}</optgroup>
          <optgroup label="Teams">${(S.data.directory.teams || []).map(team => `<option value="team:${esc(team.id)}">${esc(team.name)} (${team.members.length})</option>`).join('')}</optgroup>
        </select>
      </label>
      <p class="muted small">A person has it; a group or a team is offered it: one of them claims it.</p>
      <div class="row">
        <button type="button" class="btn primary small" data-act="assign-to" data-target="${esc(target)}">Assign</button>
        <button type="button" class="btn small" data-act="assign-cancel">Cancel</button>
      </div>
    </div>`;
}

/** The ticked tasks the list shows. */
const ticked = () => list().filter(t => S.checked.has(t.id));
/** Assign tasks to "user:<id>", "group:<name>" or "team:<id>": a person has it; a group or a team is offered it. */
function assignTasks(tasks, who) {
  const [kind, ...rest] = who.split(':'), id = rest.join(':');
  const whom = kind === 'user' ? nameOf(id) : kind === 'group' ? `group ${id}` : `team ${teamName(id)}`;
  let done = 0, skipped = 0;
  for (const t of tasks) {
    if (t.status !== 'wait') { skipped++; continue; }
    if (kind === 'user') t.assignee = id;
    else { t.assignee = null; t.candidateGroups = kind === 'group' ? [id] : []; t.candidateTeams = kind === 'team' ? [id] : []; }
    caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: kind === 'user' ? `Assigned to ${whom}` : `Offered to ${whom}` });
    done++;
  }
  return { done, skipped, whom };
}

/** A list column's width: the view's own (resized, in px), else its default. */
const colWidth = k => S.cur.colWidths?.[k] ? `${S.cur.colWidths[k]}px` : COLUMNS[k].w;

function renderTasks() {
  // watched: each task's mark (new, changed); Changes only, those alone; what left, under them
  const w = watchOf(), shownAll = list(), marks = new Map(shownAll.map(t => [t.id, watchMark(t, w)]));
  // what left the view: the view as saved; while it is being changed (another queue, a filter), what the change hides did not leave
  const xs = w && S.changesOnly ? shownAll.filter(t => marks.get(t.id)) : shownAll, left = changed() ? [] : leftOf(w, shownAll), cols = S.cur.columns, template = ['30px', ...cols.map(colWidth)].join(' ');
  const minWidth = `${30 + cols.reduce((n, k) => n + (S.cur.colWidths?.[k] || 90), 0)}px`;
  // the ticked ones among those shown; a tick on a task the filter hides is kept, and not counted
  const ticked = xs.filter(t => S.checked.has(t.id)), all = xs.length && ticked.length === xs.length;
  // the filters out of sight (hidden, or auto-hidden): what they are set to, here
  const filtersShown = topIds().includes('filters') || S.cur.layout.flat().includes('filters');
  const summary = S.focus !== 'tasks' && (!filtersShown || isAuto('filters')) ? `
    <div class="filter-summary"><span class="muted small">Filters:</span> <span>${esc(filterSummary())}</span>
      <button type="button" class="btn small" data-act="${filtersShown ? 'autohide' : 'filters-show'}" data-id="filters">${filtersShown ? 'Keep them open' : 'Show the filters'}</button></div>` : '';
  const arrow = k => S.cur.sort === k ? (orderOf(S.cur) === 'desc' ? ' ▼' : ' ▲') : '';
  const board = S.cur.display === 'board';
  const rowHtml = t => `
        <div class="trow ${t.id === S.sel ? 'on' : ''} ${S.checked.has(t.id) ? 'checked' : ''}" role="button" tabindex="0" data-act="select" data-id="${t.id}" aria-current="${t.id === S.sel}" style="grid-template-columns:${template};min-width:${minWidth}">
          <span class="td-check"><input type="checkbox" data-act="check" data-id="${t.id}" aria-label="Select ${esc(t.ownLabel || t.name)}" ${S.checked.has(t.id) ? 'checked' : ''}></span>
          ${cols.map((k, i) => {
            const overdue = k === 'due' && isOverdue(t), mark = i === 0 && marks.get(t.id);
            const badge = mark ? `<span class="wmark ${mark.kind}" title="${esc(mark.changes.map(c => c.text).join(' · '))}">${mark.kind === 'new' ? 'New' : 'Changed'}</span> ` : '';
            return `<span class="${COLUMNS[k].strong ? 'strong' : ''} ${overdue ? 'overdue' : ''}">${badge}${esc(COLUMNS[k].value(t))}${overdue ? ' · overdue' : ''}${mark?.kind === 'changed' ? `<span class="wwhat">${esc(mark.changes.at(-1).text)}${mark.changes.length > 1 ? ` +${mark.changes.length - 1}` : ''}</span>` : ''}</span>`;
          }).join('')}
        </div>`;
  // grouped by project part (Project Work): a heading for each part, its count, closed or open; the order of the breakdown
  const rowsOf = xs => {
    if (!S.cur.groupTarget || !S.pwTargets) return xs.map(rowHtml).join('');
    const order = id => { const k = S.pwTargets.findIndex(x => x.id === id); return k < 0 ? 1e6 : k; };
    const parts = [...new Set(xs.map(t => t.target?.id ?? ''))].sort((a, b) => order(a) - order(b));
    return parts.map(id => {
      const ts = xs.filter(t => (t.target?.id ?? '') === id), shut = S.groupShut?.has(id), path = ts[0]?.target?.path;
      return `<div class="trow group-head" role="button" tabindex="0" data-act="group-toggle" data-id="${esc(id)}" aria-expanded="${!shut}">
          <span>${shut ? '▸' : '▾'}</span><span class="strong">${esc(path ? path : 'Not on a project')}</span><span class="count">${ts.length}</span>
          ${id ? `<button type="button" class="link small" data-act="target-pick" data-id="${esc(id)}" title="Only this part's tasks">only these</button>` : ''}</div>
        ${shut ? '' : ts.map(rowHtml).join('')}`;
    }).join('');
  };
  return `
    <div class="list-tools">
      ${summary || '<span></span>'}
      <div class="row list-mode">
        <div class="seg-toggle" role="group" aria-label="Show the tasks as">
          <button type="button" class="${board ? '' : 'on'}" data-act="display" data-id="list" aria-pressed="${!board}">☰ List</button>
          <button type="button" class="${board ? 'on' : ''}" data-act="display" data-id="board" aria-pressed="${board}">▦ Board</button>
        </div>
        ${S.pwTargets && !board ? `<button type="button" class="btn small ${S.cur.groupTarget ? 'on' : ''}" data-act="group-target" aria-pressed="${!!S.cur.groupTarget}" title="A heading for each part of the project">⊟ By part</button>` : ''}
        ${board ? `<label class="board-by">by <select id="board-by" data-act="board-by" aria-label="The board's columns">${Object.entries(BOARD).map(([k, b]) => `<option value="${k}" ${boardBy() === k ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`
          : `<div class="collab">
          <button type="button" class="btn small ${S.menu === 'columns' ? 'on' : ''}" data-act="columns-menu" aria-haspopup="menu" aria-expanded="${S.menu === 'columns'}" title="Choose the columns">Columns ▾</button>
          ${S.menu === 'columns' ? columnsMenu() : ''}
        </div>`}
      </div>
    </div>
    ${w && (marks.size && [...marks.values()].some(Boolean) || left.length) ? `
      <div class="watch-bar" role="status">👁 <span>Since you last looked: <b>${[...marks.values()].filter(m => m?.kind === 'new').length} new</b>, <b>${[...marks.values()].filter(m => m?.kind === 'changed').length} changed</b>, <b>${left.length} left</b></span><button type="button" class="btn small" data-act="mark-seen">Mark all as seen</button></div>` : ''}
    ${ticked.length ? `
      <div class="bulk-bar" role="toolbar" aria-label="The ticked tasks">
        <b>${ticked.length} selected</b>
        <button type="button" class="btn small primary" data-act="bulk-claim">Assign to me</button>
        <div class="collab">
          <button type="button" class="btn small ${S.menu === 'assign:bulk' ? 'on' : ''}" data-act="assign-open" data-target="bulk" aria-haspopup="dialog" aria-expanded="${S.menu === 'assign:bulk'}">Assign to… ▾</button>
          ${S.menu === 'assign:bulk' ? assignPicker('bulk') : ''}
        </div>
        <button type="button" class="btn small" data-act="bulk-unassign">Unassign</button>
        <button type="button" class="btn small" data-act="check-none">Clear</button>
      </div>` : ''}
    ${board ? renderBoard(xs, marks) : `<div class="table">
      <div class="thead" style="grid-template-columns:${template};min-width:${minWidth}">
        <span class="th-check"><input type="checkbox" data-act="check-all" aria-label="Select every task shown" ${all ? 'checked' : ''} ${xs.length ? '' : 'disabled'}></span>${cols.map(k => `
        <span class="th ${S.cur.sort === k ? 'sorted' : ''}" draggable="true" data-coldrag="${k}" data-act="col-sort" data-id="${k}" role="columnheader" aria-sort="${S.cur.sort === k ? (orderOf(S.cur) === 'desc' ? 'descending' : 'ascending') : 'none'}" title="Click to sort by it (again: the other way); drag to move it; drag its right edge to resize it">${esc(COLUMNS[k].name)}${arrow(k)}<span class="th-resize" data-act="noop" data-colresize="${k}" role="separator" aria-orientation="vertical" aria-label="Resize the ${esc(COLUMNS[k].name)} column; double-click for its default width"></span></span>`).join('')}</div>
      ${rowsOf(xs)}
      ${left.map(({ t, why }) => `
        <div class="trow left" role="button" tabindex="0" data-act="select" data-id="${t.id}" style="grid-template-columns:${template};min-width:${minWidth}" title="Left this view since you last looked">
          <span class="td-check"></span><span><span class="wmark left">Left</span> ${esc(t.ownLabel || t.name)}<span class="wwhat">${esc(why)}</span></span>${cols.slice(1).map(() => '<span></span>').join('')}
        </div>`).join('')}
      ${xs.length || left.length ? '' : `<p class="empty">${w && S.changesOnly ? 'Nothing changed since you last looked.' : filterChips().length ? 'No tasks match the filters.' : 'No tasks in this view.'}</p>`}
    </div>`}`;
}

// ---------- the Board: the same tasks as the list, in columns (a Kanban). By state, by priority or by who has it, a card
// dragged to another column does what that column means: claim, unassign, assign, set the priority. By step (the
// process's user tasks), it does not move: the model moves a case, when its task is completed. ----------

const initials = name => String(name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const boardBy = () => BOARD[S.cur.boardBy] ? S.cur.boardBy : 'state';
const BOARD = {
  state: {
    name: 'State',
    lanes: () => [
      { id: 'unassigned', name: 'Unassigned', test: t => t.status === 'wait' && !t.assignee },
      { id: 'mine', name: 'Assigned to me', test: t => t.status === 'wait' && t.assignee === me() },
      { id: 'others', name: 'Assigned to others', test: t => t.status === 'wait' && t.assignee && t.assignee !== me() },
      // Done, when the queue holds completed tasks (Completed, Recently completed)
      ...(['completed', 'recent'].includes(fullFilter(S.cur.filter).queue) ? [{ id: 'done', name: 'Done', test: t => t.status === 'end' }] : []),
    ],
    // what a drop on a lane does, or why it does not
    drop: (t, lane) => {
      if (t.status !== 'wait') return 'A completed task stays done.';
      if (lane === 'mine') {
        if (t.assignee === me()) return null;
        if (t.assignee) return `It is ${nameOf(t.assignee)}'s: Assign to… gives it to someone else.`;
        if (!eligible(t)) return `It is offered to ${offeredTo(t)}, not to you.`;
        S.sel = t.id; actions.claim(); return null;
      }
      if (lane === 'unassigned') {
        if (!t.assignee) return null;
        if (t.assignee !== me()) return `Only ${nameOf(t.assignee)}, or Assign to…, can give it back.`;
        t.assignee = null; caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Unassigned' }); say('info', `"${t.ownLabel}" is back in Unassigned.`); return null;
      }
      if (lane === 'others') return 'To give it to someone: open it, Assign to…';
      return 'A task is done when its form is completed: open it.';
    },
  },
  step: {
    name: 'Step',
    // each process's user tasks, in the model's order; a filter on one process shows its steps alone
    lanes: xs => {
      const procs = [...new Set(xs.map(t => t.processName))];
      return procs.flatMap(p => Object.entries(S.data.processes[p]?.doc?.elements || {}).filter(([, e]) => e.type === 'userTask')
        .map(([id, e]) => ({ id: `${p}/${id}`, name: procs.length > 1 ? `${p} › ${e.name}` : e.name, test: t => t.processName === p && t.elementId === id })));
    },
    drop: () => 'A case moves to its next step when its task is completed: the model decides, not the board.',
  },
  priority: {
    name: 'Priority',
    lanes: () => ['High', 'Normal', 'Low'].map(p => ({ id: p, name: p, test: t => t.priority === p })),
    drop: (t, lane) => {
      if (t.status !== 'wait') return 'A completed task keeps its priority.';
      if (t.priority === lane) return null;
      t.priority = lane; caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: `Priority set to ${lane}` });
      say('info', `"${t.ownLabel}": priority ${lane}.`); return null;
    },
  },
  target: {
    name: 'Target',
    lanes: xs => [...new Set(xs.map(t => t.target?.path ?? ''))].sort().map(p => ({ id: p, name: p || `No ${(S.scoped?.label ?? 'target').toLowerCase()}`, test: t => (t.target?.path ?? '') === p })),
    drop: () => 'A task\'s target is its case\'s: start work on another node from the Project page.',
  },
  who: {
    name: 'Who has it',
    lanes: xs => [{ id: '', name: 'Unassigned', test: t => !t.assignee },
      ...[...new Set([me(), ...xs.map(t => t.assignee).filter(Boolean)])].map(id => ({ id, name: nameOf(id), test: t => t.assignee === id }))],
    drop: (t, lane) => {
      if (t.status !== 'wait') return 'A completed task stays with who completed it.';
      if ((t.assignee || '') === lane) return null;
      if (!lane) { t.assignee = null; caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Unassigned' }); say('info', `"${t.ownLabel}" is back in Unassigned.`); return null; }
      if (lane === me() && !t.assignee) { S.sel = t.id; actions.claim(); return null; }
      const { whom } = assignTasks([t], `user:${lane}`); say('ok', `"${t.ownLabel}" assigned to ${whom}.`); return null;
    },
  },
};

function renderBoard(xs, marks) {
  const by = BOARD[boardBy()], lanes = by.lanes(xs), moves = boardBy() !== 'step';
  const card = t => {
    const mark = marks.get(t.id), overdue = isOverdue(t), who = t.status === 'end' ? t.completedBy : t.assignee;
    return `
      <div class="card ${t.id === S.sel ? 'on' : ''} ${overdue ? 'is-overdue' : ''} pri-${esc(String(t.priority).toLowerCase())}" role="button" tabindex="0"
        data-act="select" data-id="${t.id}" ${moves ? `draggable="true" data-card="${t.id}"` : ''} aria-current="${t.id === S.sel}">
        ${mark ? `<span class="wmark ${mark.kind}" title="${esc(mark.changes.map(c => c.text).join(' · '))}">${mark.kind === 'new' ? 'New' : 'Changed'}</span>` : ''}
        <div class="card-title">${esc(t.ownLabel || t.name)}</div>
        <div class="muted small">${esc(t.caseLabel)}</div>
        <div class="card-foot">
          <span class="${overdue ? 'overdue' : 'muted'} small">${t.status === 'end' ? `done ${esc(ago(t.endedAt))}` : esc(dueText(t) || 'no due date')}${overdue ? ' · overdue' : ''}</span>
          <span class="pri small" title="Priority">${esc(t.priority)}</span>
          <span class="avatar ${who ? '' : 'none'}" title="${who ? esc(nameOf(who)) : esc(offeredTo(t) || 'Unassigned')}">${who ? esc(initials(nameOf(who).replace(' (you)', ''))) : '–'}</span>
        </div>
      </div>`;
  };
  return `
    ${moves ? '' : '<p class="muted small board-note">By step, a card does not move: a case goes to its next step when its task is completed.</p>'}
    <div class="board" style="grid-template-columns: repeat(${lanes.length}, minmax(165px, 1fr))">
      ${lanes.map(lane => {
        const cards = xs.filter(lane.test);
        return `
        <section class="lane" ${moves ? `data-lane="${esc(lane.id)}"` : ''} aria-label="${esc(lane.name)}">
          <header class="lane-head"><b>${esc(lane.name)}</b><span class="count">${cards.length}</span></header>
          <div class="lane-cards">${cards.map(card).join('') || '<p class="muted small lane-empty">Nothing here</p>'}</div>
        </section>`;
      }).join('') || '<p class="empty">No tasks in this view.</p>'}
    </div>`;
}

function renderTask() {
  const t = S.data.tasks.find(x => x.id === S.sel);
  if (!t) return '<p class="empty">Pick a task from the list.</p>';
  const mine = t.status === 'wait' && t.assignee === me();
  const canClaim = t.status === 'wait' && !t.assignee && eligible(t);
  const vals = t.status === 'end' ? (t.data || {}) : (S.vals[t.id] || {});
  const errors = S.errors[t.id] || {};
  const off = !mine ? 'disabled' : '';
  const fields = t.form.fields.map(f => {
    const id = `f-${t.id}-${f.id}`, required = (f.validation || []).some(v => v.name === 'required'), err = errors[f.id];
    const input = f.type === 'enum'
      ? `<select id="${id}" data-act="field" data-id="${f.id}" ${off} class="${err ? 'bad' : ''}"><option value="">Choose…</option>${(f.values || []).map(o => `<option value="${esc(o.id)}" ${vals[f.id] === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`
      : `<textarea id="${id}" rows="3" data-act="field" data-id="${f.id}" ${off} class="${err ? 'bad' : ''}">${esc(vals[f.id] || '')}</textarea>`;
    return `<div class="form-field"><label for="${id}">${esc(f.label)}${required ? ' <span class="req">*</span>' : ''}</label>${input}${err ? `<span class="error">${esc(err)}</span>` : ''}</div>`;
  }).join('');
  const primaryView = renderPrimaryView(t);
  const tRef = taskRef(t), cRef = caseRef(t);
  const shares = S.collab.relations(tRef, 'share'), followers = S.collab.relations(tRef, 'follow');
  const shared = S.collab.shareFor(person(), tRef, [cRef]);
  const talk = S.collab.comments(tRef).length + S.collab.comments(cRef).length;
  const files = S.collab.attachments(tRef).length + S.collab.attachments(cRef).length;
  const tab = (id, label) => `<button type="button" role="tab" data-act="tab" data-id="${id}" aria-selected="${S.tab === id}" class="${S.tab === id ? 'on' : ''}">${label}</button>`;
  // the task before and after it in the list: ‹ › (and ← → in focus view)
  const shownList = list(), at = shownList.findIndex(x => x.id === t.id);
  const nav = at < 0 ? '' : `
    <div class="item-nav" role="group" aria-label="The tasks of the list">
      <button type="button" class="tool" data-act="item-step" data-dir="-1" ${at === 0 ? 'disabled' : ''} aria-label="The task before" title="The task before">‹</button>
      <span class="muted small">${at + 1} of ${shownList.length}</span>
      <button type="button" class="tool" data-act="item-step" data-dir="1" ${at === shownList.length - 1 ? 'disabled' : ''} aria-label="The next task" title="The next task">›</button>
    </div>`;
  const head = `
    <button type="button" class="btn back" data-act="back">‹ Back to the list</button>
    <div class="task-crumbs"><span class="muted small">${esc(t.processName)} · ${esc(t.instanceId)}</span>${nav}</div>
    ${t.target && (PW || S.scoped) ? `<div class="project-crumbs" title="The part of the project this work is on: each, its tasks"><span class="label">Project</span> ${t.target.ids.map((id, i) => `${i ? '<span class="sep">›</span>' : ''}<button type="button" class="link" data-act="target-pick" data-id="${esc(id)}">${esc(partName(id))}</button>`).join('')}</div>` : ''}
    <div class="title-row"><h3 class="task-title">${esc(t.ownLabel || t.name)}</h3>${collabIcon(tRef, 'task')}</div>
    <div class="case-label">${esc(t.caseLabel)}</div>
    ${sharePanel(tRef, 'task')}
    <div class="facts">
      <div><span>Assigned to</span><b>${t.status === 'end' ? `Completed by ${esc(nameOf(t.completedBy))}` : t.assignee ? esc(nameOf(t.assignee)) : 'Unassigned'}</b></div>
      <div><span>Candidates</span>${offeredTo(t) ? esc(offeredTo(t)) : 'Anyone'}</div>
      <div><span>Shared with</span>${shares.length ? shares.map(r => esc(S.collab.nameOf(r.who))).join(', ') : 'No one'}</div>
      <div><span>Status</span>${t.status === 'end' ? 'Completed' : t.assignee ? 'In progress' : 'Waiting to be claimed'}</div>
      <div><span>Followers</span>${followers.length ? `${followers.length} ${followers.length === 1 ? 'person' : 'people'}` : 'None'}</div>
      <div><span>Due</span><span class="${isOverdue(t) ? 'overdue' : ''}">${t.dueDate ? dueText(t) : 'No due date'}</span></div>
      <div><span>Priority</span>${esc(t.priority)}</div>
      <div class="facts-actions">
        ${canClaim ? '<button type="button" class="btn primary" data-act="claim">Assign to me</button>' : ''}
        ${mine ? '<button type="button" class="btn" data-act="unassign">Unassign</button>' : ''}
        ${t.status === 'wait' ? `<div class="collab"><button type="button" class="btn ${S.menu === 'assign:task:' + t.id ? 'on' : ''}" data-act="assign-open" data-target="task:${t.id}" aria-haspopup="dialog" aria-expanded="${S.menu === 'assign:task:' + t.id}">Assign to… ▾</button>${S.menu === 'assign:task:' + t.id ? assignPicker('task:' + t.id) : ''}</div>` : ''}
      </div>
    </div>
    ${shared && !mine && !canClaim && t.status === 'wait' ? `<p class="shared-note">Shared with you by ${esc(S.collab.nameOf(shared.by))}, to ${shared.level === 'discuss' ? 'view and discuss' : 'view'}. Sharing does not let you complete it: that is for its assignee.</p>` : ''}
    <div class="tabs" role="tablist" aria-label="Task, case, discussion, attachments">
      ${tab('task', 'Task')}${tab('case', 'Case')}${tab('discussion', `Discussion (${talk})`)}${tab('attachments', `Attachments (${files})`)}
    </div>`;
  if (S.tab === 'case') return `${head}
    <div class="title-row case-row"><span><b>The case ${esc(t.instanceId)}</b> <span class="muted">· ${esc(t.caseLabel)}</span></span>${collabIcon(cRef, 'case')}</div>
    ${sharePanel(cRef, 'case')}${renderCaseTab(t)}`;
  if (S.tab === 'discussion') return head + renderDiscussion(t, shared);
  if (S.tab === 'attachments') return head + renderAttachments(t, shared);
  return `${head}
    <div class="instructions"><div class="label">What to do</div>${esc(t.instructions)}</div>
    ${primaryView}
    <form class="task-form" onsubmit="return false">
      ${t.status === 'wait' && !mine && !shared && t.form.fields.length ? '<p class="muted small">Assign the task to yourself to fill in its form.</p>' : ''}
      ${fields || '<p class="muted">This task has no form.</p>'}
      ${t.status === 'end' ? `<p class="done">Completed by ${esc(nameOf(t.completedBy))} · ${ago(t.endedAt)}. Read-only.</p>` : ''}
      ${mine ? `
        <div class="complete-row">
          <button type="button" class="btn go" data-act="complete">Complete</button>
          <label class="check"><input type="checkbox" data-act="auto-next" ${S.autoNext ? 'checked' : ''}> Then open the next task</label>
        </div>` : ''}
    </form>`;
}

/** A task's views: primaryViews (several), or primaryView (one), each with a src. */
const viewsOf = t => (t.primaryViews || (t.primaryView ? [t.primaryView] : [])).filter(v => v?.src);

/**
 * The task's selected attachments (primaryViews, our name for them): what it is about (a page, a map, an image), on a
 * dark stage so it stands apart from the task's own text. Several: ‹ 1 of 3 › and each by its name.
 */
function renderPrimaryView(t) {
  const views = viewsOf(t);
  if (!views.length) return '';
  const i = Math.min(S.pv[t.id] || 0, views.length - 1), view = views[i], n = views.length;
  const title = view.title || 'Primary view';
  const googleMap = /^https?:\/\/(?:maps|www)\.google\.com\/maps/i.test(view.src);
  const body = view.type === 'image'
    ? `<img src="${esc(view.src)}" alt="${esc(view.alt || title)}">`
    : `<iframe src="${esc(view.src)}" title="${esc(title)}" loading="lazy" ${googleMap ? 'allowfullscreen' : 'sandbox=""'} referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  return `
    <section class="primary-view" aria-labelledby="primary-view-title-${esc(t.id)}">
      <div class="primary-view-head">
        <div class="pv-what">
          <div class="label">${n > 1 ? 'Attachments' : 'Attachment'}</div>
          <h4 id="primary-view-title-${esc(t.id)}">${esc(title)}</h4>
        </div>
        ${n > 1 ? `
          <div class="pv-nav" role="group" aria-label="The task's attachments">
            <button type="button" class="tool" data-act="pv-step" data-id="${esc(t.id)}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="The attachment before" title="The attachment before">‹</button>
            <span>${i + 1} of ${n}</span>
            <button type="button" class="tool" data-act="pv-step" data-id="${esc(t.id)}" data-dir="1" ${i === n - 1 ? 'disabled' : ''} aria-label="The next attachment" title="The next attachment">›</button>
          </div>` : ''}
        <a class="btn small" href="${esc(view.src)}" target="_blank" rel="noreferrer">Open in new tab</a>
      </div>
      ${n > 1 ? `<div class="pv-tabs" role="tablist" aria-label="The task's attachments">${views.map((v, k) => `<button type="button" role="tab" aria-selected="${k === i}" class="${k === i ? 'on' : ''}" data-act="pv-go" data-id="${esc(t.id)}" data-i="${k}">${esc(v.title || `View ${k + 1}`)}</button>`).join('')}</div>` : ''}
      <div class="pv-stage">${body}</div>
      ${view.caption ? `<p class="small primary-view-caption">${esc(view.caption)}</p>` : ''}
    </section>`;
}

// ---------- collaboration: the same bar, form and tabs for any entity (a task, its case) ----------

const refKey = ref => `${ref.type}:${ref.id}`;

/** Bookmark, Follow, Share, Copy link: on the task, or (the Process tab) on the case. */
// one icon, on the task and on the case: it opens Bookmark, Follow, Share…, Copy link; its marks say what is on
const SHARE_ICON = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>`;

function collabIcon(ref, what) {
  const marked = S.collab.has(ref, 'bookmark', me()), following = S.collab.has(ref, 'follow', me());
  const key = refKey(ref), open = S.menu === key;
  const item = (act, label, on) => `<button type="button" role="menuitem${on === undefined ? '' : 'checkbox'}" ${on === undefined ? '' : `aria-checked="${on}"`} data-act="${act}" data-ref="${key}"><span class="tick">${on ? '✓' : ''}</span>${label}</button>`;
  return `
    <div class="collab">
      <button type="button" class="icon-btn ${open ? 'on' : ''}" data-act="collab-menu" data-ref="${key}" aria-haspopup="menu" aria-expanded="${open}" aria-label="Bookmark, follow, share or link to this ${what}" title="Bookmark, follow, share, copy link">
        ${SHARE_ICON}${marked ? '<span class="mark" title="Bookmarked">★</span>' : ''}${following ? '<span class="mark" title="Following">●</span>' : ''}
      </button>
      ${open ? `
        <div class="menu" role="menu" aria-label="This ${what}">
          ${item('bookmark', marked ? 'Bookmarked' : 'Bookmark', marked)}
          ${item('follow', following ? 'Following' : 'Follow', following)}
          ${item('share-open', 'Share…')}
          ${item('copy-link', 'Copy link')}
        </div>` : ''}
    </div>`;
}
const sharePanel = (ref, what) => S.sharing === refKey(ref) ? shareForm(ref, what) : '';

function shareForm(ref, what) {
  const key = refKey(ref), shares = S.collab.relations(ref, 'share');
  const people = S.data.directory.people.filter(p => p.id !== me());
  return `
    <div class="share-form">
      <div class="label">Share this ${what}</div>
      <p class="muted small">Whoever you share with can see it${what === 'case' ? ' and its tasks' : ''}, and discuss it if you allow, as far as the case's security policy lets them. They can not complete it.</p>
      <div class="row">
        <select data-act="share-who" aria-label="Share with">
          <optgroup label="People">${people.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>
          <optgroup label="Groups">${S.data.directory.groups.map(g => `<option value="group:${esc(g)}">${esc(g)}</option>`).join('')}</optgroup>
          <optgroup label="Teams">${(S.data.directory.teams || []).map(team => `<option value="team:${esc(team.id)}">${esc(team.name)}</option>`).join('')}</optgroup>
        </select>
        <select data-act="share-level" aria-label="What they may do">
          <option value="discuss">View and discuss</option><option value="view">View</option>
        </select>
        <button type="button" class="btn primary" data-act="share-add" data-ref="${key}">Share</button>
      </div>
      ${shares.map(r => `
        <div class="share-row"><span>${esc(S.collab.nameOf(r.who))}</span><span class="muted small">${r.level === 'discuss' ? 'view and discuss' : 'view'} · by ${esc(S.collab.nameOf(r.by))}</span>
          <button type="button" class="tool" data-act="unshare" data-ref="${key}" data-who="${esc(r.who)}" aria-label="Stop sharing with ${esc(S.collab.nameOf(r.who))}">×</button></div>`).join('')}
    </div>`;
}

const highlight = text => esc(text).replace(/@([\w.-]+)/g, (m, id) => S.data.directory.people.some(p => p.id === id) ? `<b class="mention">@${esc(S.collab.nameOf(id))}</b>` : m);
const canDiscuss = (t, shared) => t.assignee === me() || eligible(t) || shared?.level === 'discuss';

/** The task's and its case's comments, together, oldest first; a new one goes on the task or on the case. */
function renderDiscussion(t, shared) {
  const items = [...S.collab.comments(taskRef(t)).map(c => ({ ...c, on: 'task' })), ...S.collab.comments(caseRef(t)).map(c => ({ ...c, on: 'case' }))]
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  return `
    ${items.map(c => `
      <div class="comment ${c.mentions.includes(me()) ? 'mentions-me' : ''}">
        <div class="muted small"><b>${esc(nameOf(c.by))}</b> · ${ago(c.at)} · on the ${c.on}</div>
        <div>${highlight(c.text)}</div>
      </div>`).join('') || '<p class="muted small">No discussion yet.</p>'}
    ${canDiscuss(t, shared) ? `
      <label class="field">Comment <span class="muted">(type @ and an id to mention someone: ${S.data.directory.people.slice(1, 4).map(p => `@${esc(p.id)}`).join(', ')})</span>
        <textarea id="comment-draft" rows="3" data-act="draft">${esc(S.draft)}</textarea>
      </label>
      <div class="row">
        <select data-act="on" aria-label="Comment on">${onOptions()}</select>
        <button type="button" class="btn primary" data-act="comment">Comment</button>
      </div>` : '<p class="muted small">You may read this discussion, not add to it.</p>'}`;
}
const onOptions = () => `<option value="task" ${S.on === 'task' ? 'selected' : ''}>On this task</option><option value="case" ${S.on === 'case' ? 'selected' : ''}>On the whole case</option>`;

function renderAttachments(t, shared) {
  const items = [...S.collab.attachments(taskRef(t)).map(a => ({ ...a, on: 'task' })), ...S.collab.attachments(caseRef(t)).map(a => ({ ...a, on: 'case' }))];
  return `
    ${items.map(a => `
      <div class="file">
        ${a.kind === 'link' ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">🔗 ${esc(a.name)}</a>` : `<a href="#" data-act="noop">${esc(a.name)}</a>`}
        <span class="muted small">${a.kind === 'file' ? `${size(a.size)} · ` : ''}${esc(nameOf(a.by))} · on the ${a.on}</span>
      </div>`).join('') || '<p class="muted small">No files or links.</p>'}
    ${canDiscuss(t, shared) ? `
      <div class="row">
        <select data-act="on" aria-label="Attach to">${onOptions()}</select>
        <label class="btn">Attach a file<input type="file" data-act="attach" hidden></label>
        <button type="button" class="btn" data-act="attach-link">Add a link</button>
      </div>
      <p class="muted small">Files stay in this page: the prototype does not upload.</p>` : ''}`;
}

/**
 * Start…: the processes' start events. Those a person starts (a plain start event), when my groups allow it: Start makes
 * the case and its first task, mine. Those that start by themselves (a message from the application, a timer): shown, so
 * it is clear where such cases come from.
 */
/** The start events I may start: a person's (a plain start event), when my groups allow it. */
const startable = () => (S.data.starts || []).filter(x => x.kind === 'none' && (!x.groups?.length || x.groups.some(g => S.data.user.userGroups.includes(g))));
function renderStart() {
  const starts = S.data.starts || [];
  const mine = startable(), auto = starts.filter(x => x.kind !== 'none');
  const icon = kind => kind === 'timer' ? '<span class="start-icon" title="A timer start event" aria-hidden="true">⏱</span>'
    : kind === 'message' ? '<span class="start-icon" title="A message start event" aria-hidden="true">✉</span>'
    : '<span class="start-icon none" title="A start event: a person starts it" aria-hidden="true"></span>';
  return `
    <div class="starts">
      <div class="label">You can start</div>
      ${mine.map(x => `
        <div class="start-row">
          ${icon('none')}
          <div class="start-what"><b>${esc(x.name)}</b>
            <div class="muted small">${esc(x.processName)}${x.groups?.length ? ` · for ${esc(x.groups.join(', '))}` : ''}</div>
            <div class="small">${esc(x.about)}</div></div>
          <button type="button" class="btn small primary" data-act="start" data-id="${esc(x.id)}" aria-label="Start ${esc(x.name)}">Start</button>
        </div>`).join('') || '<p class="muted small">Nothing you may start.</p>'}
      ${PW ? `<div class="label">Project work: choose the part it is for</div>${PWst.processes.map(p => `
        <div class="start-row pw-start">
          ${icon('none')}
          <div class="start-what"><b>${esc(p.name)}</b><div class="small">${esc(p.about)}</div>
            <select id="pw-target-${esc(p.id)}" aria-label="The part of the project ${esc(p.name)} is for">${(S.pwTargets || []).map(x => `<option value="${esc(x.id)}" ${x.id === (S.cur.filter.target || 'p1') ? 'selected' : ''}>${'  '.repeat(x.depth)}${esc(x.depth ? x.path.split(' › ').at(-1) : x.path)}</option>`).join('')}</select></div>
          <button type="button" class="btn small primary" data-act="pw-start" data-id="${esc(p.id)}">Start</button>
        </div>`).join('')}` : ''}
      ${auto.length ? `<div class="label">Start by themselves</div>${auto.map(x => `
        <div class="start-row auto">
          ${icon(x.kind)}
          <div class="start-what"><b>${esc(x.name)}</b>
            <div class="muted small">${esc(x.processName)} · ${x.kind === 'timer' ? esc(x.when) : 'a message from your application'}</div>
            <div class="small">${esc(x.about)}</div></div>
        </div>`).join('')}` : ''}
    </div>`;
}

function renderCase() {
  const t = S.data.tasks.find(x => x.id === S.sel);
  if (!t) return '<p class="empty">No task selected.</p>';
  const c = caseOf(t);
  return `
    <dl class="data">
      <dt>Status</dt><dd>${esc(c.status)}, started ${ago(c.startedAt)}</dd>
      ${c.data.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
    </dl>
    <button type="button" class="btn small" data-act="tab" data-id="case">Diagram, timeline and simulation</button>
    ${renderItemDetails(t)}`;
}

/**
 * Item details: the selected task's item, as the instance page's Instance items shows it (bpmnServer4 3.8): its element,
 * status, times, who, due, priority; then what happened to it and why, in order (the case's trail at its element, and
 * the task's own events: claimed, unassigned); and what the model says of it.
 */
function renderItemDetails(t) {
  const c = caseOf(t), el = docOf(t).elements[t.elementId];
  const events = c.trail.filter(e => e.text && (e.id === t.elementId || !e.id));
  const row = (k, v) => v ? `<dt>${esc(k)}</dt><dd>${v}</dd>` : '';
  const who = t.status === 'end' ? `completed by ${esc(nameOf(t.completedBy))}` : t.assignee ? esc(nameOf(t.assignee)) : 'no one yet';
  return `
    <section class="item-details" aria-label="Item details">
      <div class="label sep">Item details</div>
      <dl class="data">
        ${row('Element', `${esc(t.name)} <span class="muted small">${esc(t.elementId)} · user task</span>`)}
        ${row('Item', `<code>${esc(t.id)}</code>`)}
        ${row('Status', t.status === 'end' ? 'ended' : 'waiting')}
        ${row('Started', esc(ago(t.startedAt)))}
        ${row('Ended', t.endedAt ? esc(ago(t.endedAt)) : '')}
        ${row('Who', who)}
        ${row('Offered to', esc(offeredTo(t)))}
        ${row('Due', t.dueDate ? `<span class="${isOverdue(t) ? 'overdue' : ''}">${esc(dueText(t))}</span>` : '')}
        ${row('Priority', esc(t.priority))}
      </dl>
      <div class="label">What happened, and why</div>
      <ol class="item-story">${events.map(e => `
        <li class="${e.state === 'wait' && !e.waited ? 'waiting' : ''}"><b>${esc(e.text)}</b><span class="muted small">${e.by ? ` ${esc(e.by)} ·` : ''} ${ago(e.at)}</span></li>`).join('') || '<li class="muted small">Nothing yet.</li>'}
      </ol>
      ${el?.doc ? `<div class="label">About this step</div><p class="small item-about">${esc(el.doc)}</p>` : ''}
    </section>`;
}

// ---------- panel 4's Case tab: the diagram, its simulation, the timeline, the documentation ----------

const simPos = t => S.sim.pos ?? caseOf(t).trail.length;
/** What the replay is at: the last step with a name (a flow has none). */
function stepName(t, upTo) {
  const nameOf = e => e.text || (docOf(t).elements[e.id]?.name !== e.id ? docOf(t).elements[e.id]?.name : '');
  const named = caseOf(t).trail.slice(0, upTo).reverse().find(nameOf);
  return named ? nameOf(named) : '';
}

function renderCaseTab(t) {
  const c = caseOf(t), trail = c.trail, pos = simPos(t), doc = docOf(t), svg = S.svgs[t.processName];
  if (svg === undefined) loadSvg(t.processName);
  const diagram = svg === undefined ? '<p class="muted small">Loading the diagram…</p>'
    : svg === null ? '<p class="muted small">This process has no diagram in the sample.</p>'
    : `<div id="diagram" class="diagram" title="Click a step to read about it">${svg}</div>`;
  const events = trail.map((e, i) => ({ ...e, i })).filter(e => e.text);
  const at = stepName(t, pos);
  const picked = S.docEl && doc.elements[S.docEl];
  const across = S.timelineAcross;
  return `
    ${diagram}
    <div class="legend small"><span class="key done"></span>Done <span class="key wait"></span>Waiting <span class="key now"></span>This step of the replay</div>
    <section class="sim-box" aria-labelledby="sim-title">
      <div class="sim-head"><b id="sim-title">Simulate</b><span class="muted small">Replays the case on the diagram, one step at a time.</span></div>
      <div class="sim">
        <button type="button" class="tool" data-act="sim-restart" aria-label="Replay from the start" title="From the start">⟲</button>
        <button type="button" class="tool" data-act="sim-step" data-dir="-1" aria-label="Step back" title="Step back" ${pos === 0 ? 'disabled' : ''}>◀</button>
        <button type="button" class="btn primary" data-act="sim-play">${S.sim.timer ? '❚❚ Pause' : pos >= trail.length ? '⟲ Replay' : '▶ Play'}</button>
        <button type="button" class="tool" data-act="sim-step" data-dir="1" aria-label="Step forward" title="Step forward" ${pos >= trail.length ? 'disabled' : ''}>▶</button>
        <input type="range" id="sim-pos" data-act="sim-pos" min="0" max="${trail.length}" value="${pos}" aria-label="Where the replay is">
        <span class="small muted">${pos} of ${trail.length}${pos ? `: ${esc(at)}` : ': not started'}</span>
      </div>
    </section>
    <div class="case-cols ${across ? 'across' : ''}">
      <section aria-label="Timeline">
        ${FIXTURE ? '' : `<div class="label">Timeline</div><div id="caseTimeline" class="case-timeline" data-instance="${esc(t.instanceId)}"><p class="muted small">Reading the timeline…</p></div>`}
        ${!FIXTURE ? '' : `<div class="timeline-head">
          <div class="label">Timeline</div>
          <div class="seg" role="group" aria-label="Timeline orientation">
            <button type="button" data-act="timeline-way" data-id="down" aria-pressed="${!across}" class="${across ? '' : 'on'}">Vertical</button>
            <button type="button" data-act="timeline-way" data-id="across" aria-pressed="${across}" class="${across ? 'on' : ''}">Horizontal</button>
          </div>
        </div>
        <ol class="timeline ${across ? 'timeline-across' : ''}">${events.map(e => `
          <li class="${e.i >= pos ? 'future' : ''} ${e.i === pos - 1 ? 'now' : ''} ${e.state === 'wait' && !e.waited ? 'waiting' : ''}">
            <button type="button" data-act="sim-go" data-i="${e.i + 1}">
              <b>${esc(e.text)}</b><span class="muted small">${esc(e.by || '')}${e.by ? ' · ' : ''}${ago(e.at)}</span>
            </button>
          </li>`).join('')}
        </ol>`}
      </section>
      <section aria-label="Documentation" class="doc">
        <div class="label">${picked ? `About: ${esc(picked.name)}` : `About ${esc(t.processName)}`}</div>
        <p>${esc(picked ? picked.doc : doc.about)}</p>
        ${picked ? '<button type="button" class="btn small" data-act="doc-el" data-id="">About the process</button>' : '<p class="muted small">Click a step on the diagram, or on the timeline, to read about it.</p>'}
      </section>
    </div>`;
}

async function loadSvg(name) {
  S.svgs[name] = undefined;
  if (loadSvg.busy?.[name]) return;
  (loadSvg.busy ||= {})[name] = true;
  try {
    const res = await fetch(`${DATA}/diagrams/${encodeURIComponent(name)}.svg`);
    const text = res.ok ? await res.text() : '';
    S.svgs[name] = text.includes('<svg') ? text.slice(text.indexOf('<svg')) : null;
  } catch { S.svgs[name] = null; }
  render();
}

/** The trail so far, on the diagram: done in green, waiting in amber, the replay's step outlined; the step being read about in blue. */
/**
 * The Case tab's timeline in OWF: the one the case page draws (/modeler/timeline.js: Fit, zoom, drag across to zoom,
 * across or down), from the server's data for the case (GET ../data/cases/:id/timeline). Drawn once a case, the same
 * element put back after each render, so its zoom stays. The sample (?fixture) keeps its own list.
 */
const timelines = new Map();
function placeCaseTimeline() {
  const box = document.getElementById('caseTimeline');
  if (!box || !window.OWF?.drawTimeline) return;
  const id = box.dataset.instance, kept = timelines.get(id);
  if (kept?.node) { box.replaceChildren(kept.node); return; }
  if (kept?.reading) return;
  timelines.set(id, { reading: true });
  fetch(`../data/cases/${encodeURIComponent(id)}/timeline`, { credentials: 'same-origin' })
    .then(res => res.ok ? res.json() : Promise.reject(new Error(res.statusText)))
    .then(data => {
      const node = document.createElement('div');
      window.OWF.drawTimeline(node, data);
      if (!node.childNodes.length) node.innerHTML = '<p class="muted small">Nothing on its timeline yet.</p>';
      timelines.set(id, { node });
      const now = document.getElementById('caseTimeline');
      if (now?.dataset.instance === id) now.replaceChildren(node);
    })
    .catch(error => { timelines.delete(id); const now = document.getElementById('caseTimeline'); if (now) now.innerHTML = `<p class="muted small">The timeline could not be read: ${esc(error.message)}</p>`; });
}

function paintDiagram() {
  const box = document.getElementById('diagram'), t = task();
  if (!box || !t) return;
  const svg = box.querySelector('svg');
  if (!svg) return;
  svg.removeAttribute('width'); svg.removeAttribute('height');
  const trail = caseOf(t).trail, pos = simPos(t);
  const find = id => svg.querySelector(`[data-element-id="${CSS.escape(id)}"]`);
  // an element's latest entry decides: Approve waits, then is done
  trail.slice(0, pos).forEach(e => {
    const g = e.id && find(e.id);
    if (g) { g.classList.remove('sim-wait', 'sim-done'); g.classList.add(e.state === 'wait' ? 'sim-wait' : 'sim-done'); }
  });
  const now = trail.slice(0, pos).reverse().find(e => e.id);
  if (S.sim.pos !== null && now) find(now.id)?.classList.add('sim-now');
  if (S.docEl) find(S.docEl)?.classList.add('sim-picked');
}

function stopSim() { clearInterval(S.sim.timer); S.sim.timer = null; }
function playSim() {
  const t = task(), length = caseOf(t).trail.length;
  if (simPos(t) >= length) S.sim.pos = 0;
  S.sim.timer = setInterval(() => {
    S.sim.pos = simPos(t) + 1;
    if (S.sim.pos >= length) stopSim();
    render();
  }, 550);
}
/** Back to how the case is now: the replay put away. */
function resetSim() { stopSim(); S.sim.pos = null; S.docEl = null; }

// ---------- the page ----------

// ---------- the layout: a top area of full-width panels, then columns of panels; panels move by dragging their
// headers, anywhere, the top included; any panel may auto-hide to a strip. The filters at the top are a bar. All of it
// is the view's: changing it changes the view. ----------

const titleOf = id => { const p = PANELS[id]; return typeof p.title === 'function' ? p.title() : p.title; };
const isAuto = id => !S.focus && (S.cur.autohide || []).includes(id);
/** The panels across the top, in order. */
const topIds = () => (S.cur.top || []).filter(id => PANELS[id] && id !== 'view');
const filtersOnTop = () => topIds().includes('filters');
/** A view as saved before the top area: filtersAt "top" becomes the filters in `top`. */
function normView(v) {
  if (v.filtersAt === 'top' && !(v.top || []).includes('filters')) v.top = ['filters', ...(v.top || [])];
  delete v.filtersAt;
  v.top ||= [];
  v.filter = fullFilter(v.filter);
  v.layout = v.layout.map(c => c.filter(x => !v.top.includes(x))).filter(c => c.length);
  // the Start panel came later: once, above Case details where a view shows it (a view that hides it keeps it hidden)
  if (!v.hasStart) {
    const col = v.layout.find(c => c.includes('case'));
    if (col && !v.layout.flat().includes('start') && !v.top.includes('start')) col.splice(col.indexOf('case'), 0, 'start');
    v.hasStart = true;
  }
  return v;
}

/** A column's width: an auto-hidden column is a strip; else the view's own width for it (resized), else by its panels. */
function columnWidth(col, saved) {
  if (col.every(isAuto)) return '44px';
  const w = saved >= 0 && S.cur.widths?.length === S.cur.layout.length ? S.cur.widths[saved] : null;
  if (w) return `minmax(160px, ${w}fr)`;
  if (col.includes('task')) return 'minmax(380px, 1.4fr)';
  // the Board wants room: its lanes side by side
  if (col.includes('tasks')) return S.cur.display === 'board' ? 'minmax(520px, 1.9fr)' : 'minmax(340px, 1.1fr)';
  return 'minmax(240px, 0.75fr)';
}

const PIN_ICON = on => `<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5M9 3h6l-1 7 4 4H6l4-4z"/></svg>`;
const pinButton = (id, title) => { const auto = isAuto(id); return `<button type="button" class="tool ${auto ? 'on' : ''}" data-act="autohide" data-id="${id}" aria-pressed="${auto}" aria-label="${auto ? 'Keep' : 'Auto-hide'} ${esc(title)}" title="${auto ? 'Keep it open' : 'Auto-hide: a strip that opens when you point at it'}">${PIN_ICON(!auto)}</button>`; };

/** A panel; `side`: left, right (a column's strip opens toward the page) or top (a strip across the page). */
function panelHtml(id, side) {
  const p = PANELS[id], title = titleOf(id), collapsed = S.collapsed[id];
  const movable = id !== 'view';
  const head = `
      <header class="panel-head" ${movable ? `draggable="true" data-drag="${id}" title="Drag to move this panel: onto another panel, a column, or the top"` : ''}>
        ${movable ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}
        <span class="panel-no">${p.no}</span>${collapsed
          // collapsed: its title opens it (Start… starts so: what it offers, in a word)
          ? `<h2><button type="button" class="panel-open" data-act="collapse" data-id="${id}" aria-expanded="false" title="Open it">${esc(title)}${id === 'start' ? `<span class="muted small"> · ${startable().length} you can start</span>` : ''}</button></h2>`
          : `<h2>${esc(title)}</h2>`}
        ${S.focus === id ? `<button type="button" class="tool on" data-act="focus" data-id="${id}" aria-label="Leave focus view" title="Back to all panels (Esc)">⤡</button>` : ''}
        ${movable && !S.focus ? placeIcon(id) : ''}
        <button type="button" class="tool" data-act="collapse" data-id="${id}" aria-expanded="${!collapsed}" aria-label="${collapsed ? 'Expand' : 'Collapse'} ${esc(title)}">${collapsed ? '▸' : '▾'}</button>
        ${movable ? panelMenuButton(id, title, side) : ''}
      </header>`;
  const section = id === 'filters' && side === 'top' ? filtersBar() : `
    <section class="panel" id="panel-${id}" aria-label="${esc(title)}" data-drop="${id}">
      ${head}
      ${collapsed ? '' : `<div class="panel-body">${p.render()}</div>`}
    </section>`;
  if (!isAuto(id)) return section;
  // auto-hidden: a strip with its name (the filters: what they are set to); pointing at it, or tabbing to it, opens it
  const what = id === 'filters' ? ` · ${filterSummary()}` : '';
  return `
    <div class="autohide ${side}" data-drop="${id}">
      <button type="button" class="strip" aria-label="${esc(title)} (auto-hidden): open"><span class="panel-no">${p.no}</span><span class="strip-title">${esc(title)}${esc(what)}</span></button>
      <div class="peek">${section}</div>
    </div>`;
}

/** A panel's switch between across the top (horizontal, ⇄) and a column (vertical, ⇅): what it does next, as its icon. */
function placeIcon(id) {
  const atTop = topIds().includes(id), title = titleOf(id);
  const act = id === 'filters' ? (atTop ? 'filters-side' : 'filters-top') : (atTop ? 'to-column' : 'to-top');
  const what = atTop ? (id === 'filters' ? 'As a side panel, in a column' : 'Into a column') : 'Across the top';
  return `<button type="button" class="tool place" data-act="${act}" data-id="${id}" aria-label="${esc(title)}: ${what.toLowerCase()}" title="${what}">${atTop ? '⇅' : '⇄'}</button>`;
}

/** The filters as a bar across the top (the same filters as the side panel): dragged by its grip, auto-hidden by its pin. */
function filtersBar() {
  return `
    <section class="filters-bar" id="panel-filters" aria-label="Filters" data-drop="filters">
      <div class="bar-row">
        <span class="grip bar-grip" draggable="true" data-drag="filters" title="Drag to move the filters">⠿</span>
        <span class="label">Work</span>${queueButtons('work', true)}
        <span class="sep" aria-hidden="true"></span>
        <span class="label">Collaboration</span>${queueButtons('collab', true)}
        <span class="push"></span>
        ${S.editing ? '' : viewShareIcon()}
        ${placeIcon('filters')}
        ${panelMenuButton('filters', 'Filters', 'top')}
      </div>
      <div class="bar-row quick">${quickControls()}</div>
      ${S.more ? moreControls(true) : moreChips()}
    </section>`;
}

/**
 * A panel's own options, in its ⋮ menu: where it goes (across the top, in a column; the filters as a bar or a panel),
 * auto-hide, focus view, hide. Dragging it by its header moves it too.
 */
function panelMenuButton(id, title, side) {
  const key = `panel:${id}`, open = S.menu === key, p = PANELS[id], atTop = topIds().includes(id), auto = (S.cur.autohide || []).includes(id);
  const item = (act, label, extra = '') => `<button type="button" role="menuitem" data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
  return `
    <div class="collab panel-menu">
      <button type="button" class="tool ${open ? 'on' : ''}" data-act="panel-menu" data-id="${id}" aria-haspopup="menu" aria-expanded="${open}" aria-label="Options of ${esc(title)}" title="This panel's options">⋮</button>
      ${open ? `
        <div class="menu" role="menu" aria-label="${esc(title)}">
          ${id === 'filters'
            ? (atTop ? item('filters-side', 'As a side panel') : item('filters-top', 'As a bar across the top'))
            : (atTop ? item('to-column', 'Move into a column') : item('to-top', 'Move across the top'))}
          ${item('autohide', `<span class="tick">${auto ? '✓' : ''}</span>Auto-hide`, `role="menuitemcheckbox" aria-checked="${auto}"`)}
          ${item('focus', S.focus === id ? 'Leave focus view' : 'Focus view')}
          ${p.fixed ? '' : item('hide', 'Hide (Customize brings it back)')}
          <p class="muted small menu-note">Or drag it by its header (⠿).</p>
        </div>` : ''}
    </div>`;
}

/**
 * View options (toolbar): Save, Save as new, Revert (a changed view); Customize (the view editor: its filter, columns,
 * panels, a hidden panel brought back); New view; the theme, the person's own (not the view's).
 */
/** The view's share icon, as a task's and a case's: watch it (and how I am told), share it, copy its link. */
function viewShareIcon() {
  const open = S.menu === 'view-share', shared = isShared(S.viewId), w = watchOf();
  const item = (act, label, extra = '') => `<button type="button" role="menuitem" data-act="${act}" ${extra}>${label}</button>`;
  const notify = id => item('watch-notify', `<span class="tick">${w?.notify === id ? '●' : ''}</span>${{ each: 'Each time', daily: 'Daily summary', off: 'Not told (marks only)' }[id]}`, `data-id="${id}" role="menuitemradio" aria-checked="${w?.notify === id}"`);
  return `
    <div class="collab view-share">
      <button type="button" class="icon-btn ${open ? 'on' : ''}" data-act="view-share-menu" aria-haspopup="menu" aria-expanded="${open}" aria-label="Watch, share or link to this view" title="Watch, share, copy link">
        ${SHARE_ICON}${w ? '<span class="mark" title="Watching">●</span>' : ''}
      </button>
      ${open ? `
        <div class="menu" role="menu" aria-label="This view">
          ${item('watch-toggle', `<span class="tick">${w ? '✓' : ''}</span>Watch this view`, `role="menuitemcheckbox" aria-checked="${!!w}"`)}
          ${w ? `<div class="label menu-label">Tell me what changed</div>${notify('each')}${notify('daily')}${notify('off')}${item('mark-seen', 'Mark all as seen')}` : ''}
          <hr>
          ${item('share-view', 'Share this view…', shared ? 'disabled title="Only its owner shares it"' : '')}
          ${item('copy-view-link', 'Copy link')}
        </div>` : ''}
    </div>`;
}

function viewOptions(dirty) {
  const item = (act, label, extra = '') => `<button type="button" role="menuitem" data-act="${act}" ${extra}>${label}</button>`;
  const theme = id => item('theme', `<span class="tick">${S.theme === id ? '●' : ''}</span>${id === 'light' ? 'Light' : 'Dark'}`, `data-id="${id}" role="menuitemradio" aria-checked="${S.theme === id}"`);
  const shared = isShared(S.viewId), w = watchOf();
  const notify = id => item('watch-notify', `<span class="tick">${w?.notify === id ? '●' : ''}</span>${{ each: 'Each time', daily: 'Daily summary', off: 'Not told (marks only)' }[id]}`, `data-id="${id}" role="menuitemradio" aria-checked="${w?.notify === id}"`);
  return `
    <div class="menu view-options" role="menu" aria-label="View options">
      ${shared ? `<p class="muted small menu-note">Shared with you by ${esc(S.collab.nameOf(viewById(S.viewId).owner))}: Save as new keeps a copy of your own.</p>` : ''}
      ${item('save-view', `Save "${esc(S.cur.name)}"`, dirty && !shared ? '' : 'disabled')}
      ${item('save-as', 'Save as new…')}
      ${dirty ? item('revert-view', 'Revert to saved') : ''}
      <hr>
      <div class="label menu-label">Panels</div>
      ${Object.keys(PANELS).filter(id => id !== 'view').map(id => {
        const on = S.cur.layout.flat().includes(id) || topIds().includes(id), p = PANELS[id];
        return item('panel-toggle', `<span class="tick">${on ? '✓' : ''}</span>${p.no} ${esc(id === 'tasks' ? 'Tasks list' : titleOf(id))}`,
          `data-id="${id}" role="menuitemcheckbox" aria-checked="${on}" ${p.fixed ? 'disabled title="Always shown"' : on ? 'title="Hide it"' : 'title="Show it"'}`);
      }).join('')}
      <hr>
      ${item('edit-view', 'Customize…')}
      ${item('new-view', 'New view…')}
      <hr>
      ${item('guide-open', 'Show the guide')}
      <hr>
      <div class="label menu-label">Theme</div>
      ${theme('light')}${theme('dark')}
      <hr>
      <a href="#" data-act="reset" class="small menu-note">Reset to the sample data</a>
    </div>`;
}

/** The Panels menu (toolbar): show or hide each panel, auto-hide it, at the top or in a column. */
function panelsMenu(shown) {
  return `
    <div class="menu panels-menu stays" role="menu" aria-label="Panels">
      <div class="label">Panels in "${esc(S.cur.name)}"</div>
      ${Object.keys(PANELS).filter(id => id !== 'view').map(id => {
        const on = shown.includes(id), p = PANELS[id], atTop = topIds().includes(id);
        return `
        <div class="menu-row">
          <label class="check"><input type="checkbox" data-act="panel-shown" data-id="${id}" ${on ? 'checked' : ''} ${p.fixed ? 'disabled' : ''}> ${p.no} ${esc(id === 'tasks' ? 'Tasks list' : titleOf(id))}</label>
          <span class="row">
            <select data-act="panel-place" data-id="${id}" aria-label="Where ${esc(titleOf(id))} goes" ${on ? '' : 'disabled'}><option value="column" ${atTop ? '' : 'selected'}>In a column</option><option value="top" ${atTop ? 'selected' : ''}>Across the top</option></select>
            <label class="check small"><input type="checkbox" data-act="panel-auto" data-id="${id}" ${(S.cur.autohide || []).includes(id) ? 'checked' : ''} ${on ? '' : 'disabled'}> Auto-hide</label>
          </span>
        </div>`;
      }).join('')}
      <p class="muted small">Or drag a panel by its header (⠿): onto another panel, to the bottom of a column, between columns for a new column, or to the top.</p>
      <a href="#" data-act="reset" class="small">Reset to the sample data</a>
    </div>`;
}

function render() {
  const focus = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  const top = topIds();
  // panel 2, the view editor, is not part of a layout: it opens on the left while a view is made or edited
  let layout = S.cur.layout.map(col => col.filter(id => id !== 'view' && PANELS[id] && !top.includes(id))).filter(col => col.length);
  if (S.editing) layout.unshift(['view']);
  const shown = [...top, ...layout.flat()];
  // focus view: the one panel, over the whole page; the layout is kept for when it ends
  if (S.focus && !shown.includes(S.focus)) S.focus = null;
  if (S.focus) layout = [[S.focus]];
  const colors = { ok: 'ok', warn: 'warn', info: 'info' };
  const dirty = changed();
  document.body.dataset.theme = S.theme;
  app.innerHTML = `
    <header class="top">
      <strong class="brand">OWF</strong>
      <nav aria-label="The site">${PW ? `<a href="${SITE.project}#project">Project</a><a href="${SITE.project}#resources">Resources</a>` : ''}<a href="#" class="on">Tasks</a>${PW ? `<a href="${SITE.workbench ?? '../workbench/'}">Workbench</a>` : ''}${PW ? '' : '<a href="#" data-act="noop" title="Not in the prototype">Processes</a>'}</nav>
      <label class="view-pick">View
        <select data-act="pick-view-list">
          <optgroup label="My views">${S.views.map(v => `<option value="${esc(v.id)}" ${v.id === S.viewId && S.editing !== 'new' ? 'selected' : ''}>${watchOf(v.id) ? '👁 ' : ''}${esc(v.name)}${v.id === S.viewId && dirty ? ' (changed)' : ''}</option>`).join('')}</optgroup>
          ${sharedViews().length ? `<optgroup label="Shared with me">${sharedViews().map(v => `<option value="${esc(v.id)}" ${v.id === S.viewId && S.editing !== 'new' ? 'selected' : ''}>${watchOf(v.id) ? '👁 ' : ''}${esc(v.name)} · ${esc(S.collab.nameOf(v.owner))}</option>`).join('')}</optgroup>` : ''}
          ${S.editing === 'new' ? `<option selected disabled>${esc(S.cur.name)} (new)</option>` : ''}
        </select>
      </label>
      ${S.editing || shown.includes('filters') ? '' : viewShareIcon()}
      ${dirty ? `<span class="dirty" title="The view is changed, not saved: View options › Save"><span class="changed" aria-hidden="true">●</span> Changed</span>` : ''}
      <div class="collab">
        <button type="button" class="btn ghost ${S.menu === 'view-options' ? 'on' : ''}" data-act="view-options" aria-haspopup="menu" aria-expanded="${S.menu === 'view-options'}">View options ▾</button>
        ${S.menu === 'view-options' ? viewOptions(dirty) : ''}
        ${S.menu === 'share-view' ? `<div class="menu stays share-view-menu" role="dialog" aria-label="Share this view">${shareForm({ type: 'view', id: S.viewId }, 'view')}<button type="button" class="btn small" data-act="assign-cancel">Done</button></div>` : ''}
      </div>
      ${S.pwPeople ? `<label class="view-as" title="Project Work: see the list as each person sees it">Viewing as <select id="view-as" data-act="view-as">${S.pwPeople.map(p => `<option value="${esc(p.id)}" ${p.id === me() ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
      <span class="who">${esc(S.data.user.name)} · ${esc(S.data.user.userGroups.join(', ') || 'no group')}${myTeams().length ? ` · ${esc(myTeams().map(teamName).join(', '))}` : ''}</span>
    </header>
    ${S.banner ? `<div class="banner ${colors[S.banner.kind]}" role="status"><span>${esc(S.banner.text)}</span><button type="button" class="tool" data-act="close-banner" aria-label="Close the message">×</button></div>` : ''}
    ${S.focus ? '' : `
      <div class="top-area">
        ${top.map(id => panelHtml(id, 'top')).join('')}
        <div class="top-drop" data-top="end" aria-hidden="true">Drop here: across the top</div>
      </div>`}
    ${S.focus === 'tasks' ? `<div class="top-area">${filtersBar()}</div>` : ''}
    ${S.focus ? `<div class="focus-note"><span>Focus view: <b>${esc(titleOf(S.focus))}</b></span><button type="button" class="btn small" data-act="focus" data-id="${S.focus}">⤡ Back to all panels</button><span class="muted small">or Esc</span></div>` : ''}
    <div class="grid ${S.focus ? 'focused' : ''}" style="grid-template-columns:${S.focus ? 'minmax(0, 1fr)' : layout.map((c, i) => columnWidth(c, savedCol(i))).join(' ')}">
      ${layout.map((col, i) => `
        <div class="col" data-col="${i}">
          ${i === 0 ? `<div class="gap-drop first" data-newcol="0" aria-hidden="true"></div>` : ''}
          ${col.map(id => panelHtml(id, i === layout.length - 1 && layout.length > 1 ? 'right' : 'left')).join('')}
          <div class="col-drop" data-colend="${i}" aria-hidden="true">Drop here</div>
          <div class="gap-drop" data-newcol="${i + 1}" aria-hidden="true"></div>
          ${!S.focus && i < layout.length - 1 && !col.every(isAuto) && !layout[i + 1].every(isAuto) ? `<div class="col-resize" data-resize="${i}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize the columns beside it: drag, or the arrow keys; double-click for the default widths" title="Drag to resize; double-click for the default widths"></div>` : ''}
        </div>`).join('')}
    </div>`;
  if (focus) {
    const el = document.getElementById(focus);
    if (el) { el.focus(); if (caret != null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch { } }
  }
  paintDiagram();
  placeCaseTimeline();
  renderGuide();
}

// ---------- dragging a panel ----------
// The layout without the view editor and, when the filters are on top, without them: the columns as saved.
function placePanel(id, target) {
  // across the top: where it was is kept, so ⇅ puts it back there
  const fromCol = S.cur.layout.findIndex(c => c.includes(id));
  if (target.top && fromCol >= 0)
    (S.cur.from ||= {})[id] = { col: fromCol, pos: S.cur.layout[fromCol].indexOf(id), alone: S.cur.layout[fromCol].length === 1 };
  const top = topIds().filter(x => x !== id);
  let cols = S.cur.layout.map(c => c.filter(x => x !== id && PANELS[x] && x !== 'view' && !top.includes(x))).filter(c => c.length);
  // the top: at its end, or before or after a panel there
  if (target.top) top.push(id);
  else if (target.panel && top.includes(target.panel)) top.splice(top.indexOf(target.panel) + (target.after ? 1 : 0), 0, id);
  else if (target.newCol !== undefined) cols.splice(Math.min(target.newCol, cols.length), 0, [id]);
  else if (target.colEnd !== undefined) (cols[target.colEnd] ?? cols[cols.length - 1]).push(id);
  else {
    const c = cols.find(col => col.includes(target.panel));
    if (!c) return;
    c.splice(c.indexOf(target.panel) + (target.after ? 1 : 0), 0, id);
  }
  S.cur.top = top;
  if (cols.length !== S.cur.layout.length) delete S.cur.widths;
  S.cur.layout = cols;
}
// the visible columns map to the saved ones, except the view editor's column when it is open
const savedCol = i => (S.editing ? i - 1 : i);

// ---------- the Board: a card dragged to a lane ----------
let cardDragging = null;
app.addEventListener('dragstart', e => {
  const card = e.target.closest?.('[data-card]');
  if (!card) return;
  cardDragging = card.dataset.card;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', cardDragging);
  card.classList.add('lifted');
  e.stopPropagation();
});
app.addEventListener('dragover', e => {
  if (!cardDragging) return;
  const lane = e.target.closest('[data-lane]');
  app.querySelectorAll('.lane.over').forEach(l => l !== lane && l.classList.remove('over'));
  if (!lane) return;
  e.preventDefault();
  lane.classList.add('over');
});
app.addEventListener('drop', e => {
  if (!cardDragging) return;
  const lane = e.target.closest('[data-lane]'), t = S.data.tasks.find(x => x.id === cardDragging);
  cardDragging = null;
  if (!lane || !t) return;
  e.preventDefault();
  const why = BOARD[boardBy()].drop(t, lane.dataset.lane);
  if (why) say('warn', why);
  render();
});
app.addEventListener('dragend', () => { cardDragging = null; app.querySelectorAll('.lane.over, .card.lifted').forEach(x => x.classList.remove('over', 'lifted')); });

let dragging = null;
app.addEventListener('dragstart', e => {
  const head = e.target.closest?.('[data-drag]');
  if (!head) return;
  dragging = head.dataset.drag;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragging);
  requestAnimationFrame(() => app.classList.add('dragging'));
});
app.addEventListener('dragend', () => { dragging = null; app.classList.remove('dragging'); clearMarks(); });
function clearMarks() { app.querySelectorAll('.drop-before,.drop-after,.drop-on').forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-on')); }
function dropTarget(e) {
  const gap = e.target.closest('[data-newcol]'), end = e.target.closest('[data-colend]'), panel = e.target.closest('[data-drop]'), top = e.target.closest('[data-top]');
  if (top) return { el: top, top: true, cls: 'drop-on' };
  if (gap) return { el: gap, newCol: savedCol(Number(gap.dataset.newcol)), cls: 'drop-on' };
  if (end) return { el: end, colEnd: savedCol(Number(end.dataset.colend)), cls: 'drop-on' };
  if (panel && panel.dataset.drop !== dragging && panel.dataset.drop !== 'view') {
    const r = panel.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    return { el: panel, panel: panel.dataset.drop, after, cls: after ? 'drop-after' : 'drop-before' };
  }
  return null;
}
app.addEventListener('dragover', e => {
  if (!dragging) return;
  const t = dropTarget(e);
  clearMarks();
  if (!t) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  t.el.classList.add(t.cls);
});
app.addEventListener('drop', e => {
  if (!dragging) return;
  const t = dropTarget(e);
  e.preventDefault();
  if (t) { placePanel(dragging, t); say('info', `Moved ${titleOf(dragging)}. Save the view to keep it.`); }
  dragging = null;
  app.classList.remove('dragging');
  render();
});

// ---------- what people do ----------

const say = (kind, text) => { S.banner = { kind, text }; };
const task = () => S.data.tasks.find(x => x.id === S.sel);

function selectNextAfter(id, before) {
  const after = list().map(t => t.id), i = before.indexOf(id);
  const next = after.filter(x => x !== id)[Math.min(i, after.length - 1)] ?? after[after.length - 1];
  S.sel = next ?? null;
  return !!next;
}

const actions = {
  select: el => { const w = watchOf(); if (w) { (w.opened ||= {})[el.dataset.id] = stamp(); persistWatches(); } S.sel = el.dataset.id; S.banner = null; S.draft = ''; S.sharing = null; resetSim(); if (S.focus === 'tasks') S.focus = null;
    if (matchMedia('(max-width: 1100px)').matches) setTimeout(() => document.getElementById('panel-task')?.scrollIntoView({ behavior: 'smooth' })); },
  back: () => { document.getElementById('panel-tasks')?.scrollIntoView({ behavior: 'smooth' }); return false; },
  claim: () => {
    const t = task();
    if (t.race) {
      const before = list().map(x => x.id);
      t.assignee = 'alex';
      const more = selectNextAfter(t.id, before);
      say('warn', `Alex Kim assigned "${t.ownLabel}" to themselves a moment before you did. It is no longer available${more ? '; the next task is open' : ''}.`);
      return;
    }
    t.assignee = me();
    caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Claimed' });
    say('ok', 'Assigned to you.');
  },
  unassign: () => { const t = task(); t.assignee = null; caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Unassigned' }); say('info', 'Unassigned: it is back in Unassigned.'); },
  complete: () => {
    const t = task(), vals = S.vals[t.id] || {}, errors = {};
    for (const f of t.form.fields)
      if ((f.validation || []).some(v => v.name === 'required') && !String(vals[f.id] || '').trim()) errors[f.id] = `${f.label} is required.`;
    S.errors[t.id] = errors;
    if (Object.keys(errors).length) { say('warn', 'Not completed: fill in the fields marked in the task.'); return; }
    const before = list().map(x => x.id);
    Object.assign(t, { status: 'end', endedAt: stamp(), completedBy: me(), data: { ...vals } });
    if (FIXTURE) advance(t, vals);
    resetSim();
    const conf = typeof t.confirmation === 'object' && t.confirmation ? t.confirmation[vals.approval] : t.confirmation;
    let tail = '';
    if (S.autoNext) tail = selectNextAfter(t.id, before) ? ' The next task is open.' : ' Nothing else is waiting in this view.';
    say('ok', `Completed "${t.ownLabel}". ${conf || ''}${tail}`);
  },
  // Start…: the case and its first task, mine, opened
  start: el => {
    const st = (S.data.starts || []).find(x => x.id === el.dataset.id);
    if (st?.owf) { serverStart(st); return false; }
    if (!st?.first) return false;
    const n = (S.started = (S.started || 0) + 1), at = stamp();
    const instanceId = `${st.prefix}-${2000 + n}`, id = `s${n}`;
    S.data.cases[instanceId] = { status: 'running', startedAt: at, data: [['Started by', S.data.user.name]], trail: [
      { id: st.id, at, by: S.data.user.name, text: 'Started', state: 'done' },
      { id: st.first.elementId, at, by: '', text: `${st.first.name} waiting for you`, state: 'wait' }] };
    S.data.tasks.push({ id, instanceId, processName: st.processName, elementId: st.first.elementId, name: st.first.name, status: 'wait',
      ownLabel: st.first.ownLabel, caseLabel: `${st.processName} by ${S.data.user.name}`, assignee: me(), candidateGroups: [],
      startedAt: at, dueDate: null, priority: st.first.priority, instructions: st.first.instructions, form: clone(st.first.form), confirmation: st.first.confirmation });
    S.sel = id; S.tab = 'task'; S.draft = ''; resetSim();
    // the view may not show it (another queue, a filter): Assigned to me does
    let where = '';
    if (!list().some(x => x.id === id)) { S.cur.filter = { ...fullFilter({}), queue: 'mine' }; where = ' The list shows Assigned to me, where it is.'; }
    say('ok', `Started ${st.processName} (${instanceId}): "${st.first.ownLabel}" is yours.${where}`);
  },
  'item-step': el => stepItem(Number(el.dataset.dir)),
  'guide-open': () => { S.guide = 0; S.menu = null; },
  // the Project filter: open, a branch closed, a part picked (the tree's, a task's breadcrumb, a link); '' is all
  'filter-tab': el => { S.filterTab = el.dataset.id; },
  'project-picker': () => { S.menu = S.menu === 'project-picker' ? null : 'project-picker'; },
  'proj-twisty': el => { const s = (S.projShut ||= new Set()); s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); if (topIds().includes('filters')) S.menu = 'project-picker'; },
  'target-pick': el => {
    S.cur.filter.target = el.dataset.id; S.menu = null; S.projFind = '';
    if (!list().some(t => t.id === S.sel)) S.sel = list()[0]?.id ?? null;
  },
  // the list in groups, one for each part of the project (the view keeps it)
  'group-target': () => { S.cur.groupTarget = !S.cur.groupTarget; },
  'group-toggle': el => { const s = (S.groupShut ||= new Set()); s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); },
  // Start, a project's process: on the part chosen beside it, which the case is about
  'pw-start': el => {
    const pick = document.getElementById(`pw-target-${el.dataset.id}`)?.value;
    if (!pick) { say('warn', 'Choose the part of the project it is for.'); return; }
    const c = PW.startCase(PWst, el.dataset.id, pick, me());
    mergeProjectWork();
    const first = S.data.tasks.find(t => t.instanceId === c.id && t.status === 'wait');
    if (first && list().some(t => t.id === first.id)) S.sel = first.id;
    say('ok', `Started ${c.id}, ${PWst.processes.find(p => p.id === c.process).name} on ${PW.pathOf(PWst, pick) || PW.node(PWst, pick).name}: ${S.data.tasks.filter(t => t.instanceId === c.id).map(t => `${t.name} (${t.assignee ? nameOf(t.assignee) : offeredTo(t) || 'unassigned'})`).join(', ')}.${first && !list().some(t => t.id === first.id) ? ' It is not in this view: Project work shows it.' : ''}`);
  },
  // the Tasks panel as a list or a board (the view keeps it)
  display: el => { S.cur.display = el.dataset.id; S.menu = null; },
  // a task's selected attachments: the one before or after, or one by its name
  'pv-step': el => { const t = S.data.tasks.find(x => x.id === el.dataset.id); S.pv[t.id] = Math.max(0, Math.min(viewsOf(t).length - 1, (S.pv[t.id] || 0) + Number(el.dataset.dir))); },
  'pv-go': el => { S.pv[el.dataset.id] = Number(el.dataset.i); },
  'view-share-menu': () => { S.menu = S.menu === 'view-share' ? null : 'view-share'; },
  'copy-view-link': () => {
    const link = `${location.origin}${location.pathname}#view=${encodeURIComponent(S.viewId)}`;
    navigator.clipboard?.writeText(link).catch(() => { });
    say('info', `Link copied: ${link}`);
  },
  // View options › Panels: a panel shown or hidden; the menu stays open for the next
  'panel-toggle': el => {
    const id = el.dataset.id, on = S.cur.layout.flat().includes(id) || topIds().includes(id);
    actions[on ? 'hide' : 'show'](el);
    // Start… goes back above Case details, where it was
    const col = !on && id === 'start' && S.cur.layout.find(c => c.includes('case') && c.includes('start'));
    if (col) { col.splice(col.indexOf('start'), 1); col.splice(col.indexOf('case'), 0, 'start'); }
    S.menu = 'view-options';
  },
  // collaboration: each on an entity reference, the task's or its case's (data-ref "task:t7", "instance:LA-1050")
  'collab-menu': el => { S.menu = S.menu === el.dataset.ref ? null : el.dataset.ref; },
  bookmark: el => { const on = S.collab.toggle(refOf(el), 'bookmark', me()); say('info', on ? 'Bookmarked: it is in Bookmarked.' : 'Bookmark removed.'); },
  follow: el => {
    const on = S.collab.toggle(refOf(el), 'follow', me());
    say('info', on ? 'Following: you are told when it changes (through the notification policies). Following does not assign it to you.' : 'No longer following.');
  },
  'share-open': el => { S.sharing = S.sharing === el.dataset.ref ? null : el.dataset.ref; },
  'share-add': el => {
    const form = el.closest('.share-form'), who = form.querySelector('[data-act=share-who]').value, level = form.querySelector('[data-act=share-level]').value;
    S.collab.share(refOf(el), who, level, me());
    say('ok', `Shared with ${S.collab.nameOf(who)}, to ${level === 'discuss' ? 'view and discuss' : 'view'}.`);
  },
  unshare: el => { S.collab.unshare(refOf(el), el.dataset.who); say('info', `No longer shared with ${S.collab.nameOf(el.dataset.who)}.`); },
  'copy-link': el => {
    const link = S.collab.linkTo(refOf(el), location.origin + location.pathname);
    navigator.clipboard?.writeText(link).catch(() => { });
    say('info', `Link copied: ${link}`);
  },
  comment: () => {
    if (!S.draft.trim()) return false;
    const t = task(), mentioned = S.collab.comment(S.on === 'case' ? caseRef(t) : taskRef(t), me(), S.draft.trim());
    S.draft = '';
    if (mentioned.length) say('info', `Mentioned ${mentioned.map(id => S.collab.nameOf(id)).join(', ')}: it is in their Mentions.`);
  },
  'attach-link': () => {
    const url = prompt('The link'); if (!url) return false;
    const name = prompt('What it is', url) || url, t = task();
    S.collab.attach(S.on === 'case' ? caseRef(t) : taskRef(t), me(), { kind: 'link', name, url });
  },
  collapse: el => { S.collapsed[el.dataset.id] = !S.collapsed[el.dataset.id]; },
  hide: el => {
    S.cur.top = topIds().filter(x => x !== el.dataset.id);
    S.cur.layout = S.cur.layout.map(col => col.filter(x => x !== el.dataset.id)).filter(c => c.length);
    S.cur.autohide = (S.cur.autohide || []).filter(x => x !== el.dataset.id);
  },
  show: el => {
    const id = el.dataset.id, layout = S.cur.layout.filter(c => c.length);
    if (layout.flat().includes(id) || topIds().includes(id)) return;
    if (!layout.length) { S.cur.layout = [[id]]; return; }
    // back where it belongs: 1 and 2 to the left; the list (3) and the task (4) a column of their own, in their order;
    // 5 and 6 to the right
    const no = PANELS[id].no;
    if (no <= 2) { if (layout[0].some(x => PANELS[x].no <= 2)) layout[0].push(id); else layout.unshift([id]); }
    else if (no <= 4) layout.splice(layout.filter(c => Math.min(...c.map(x => PANELS[x].no)) < no).length, 0, [id]);
    else { const last = layout[layout.length - 1]; if (last.some(x => PANELS[x].no >= 5)) last.push(id); else layout.push([id]); }
    // a column more: the widths saved are for the columns before
    if (layout.length !== S.cur.layout.filter(c => c.length).length) delete S.cur.widths;
    S.cur.layout = layout;
  },
  // a panel's pin: auto-hide it (a strip that opens when pointed at), or keep it open
  autohide: el => {
    const id = el.dataset.id, auto = S.cur.autohide || [];
    S.cur.autohide = auto.includes(id) ? auto.filter(x => x !== id) : [...auto, id];
  },
  // the filters as a bar across the top: out of the columns; back to the side: a panel again
  // the filters: first across the top (as a bar), or back to a column (as a panel); any panel moves the same way
  'filters-top': () => { placePanel('filters', { top: true }); S.cur.top = ['filters', ...S.cur.top.filter(x => x !== 'filters')]; },
  'filters-side': () => { S.cur.top = topIds().filter(x => x !== 'filters'); actions.show({ dataset: { id: 'filters' } }); },
  // the extended search
  // the filter (panel 1): More, Reset, the conditions, a chip's ×, full screen
  'more-toggle': () => { S.more = !S.more; },
  'filters-reset': () => { S.cur.filter = { ...fullFilter({}), queue: S.cur.filter.queue }; },
  'f-row-add': () => { const f = S.cur.filter; f.data = [...(f.data?.length ? f.data : [{ field: '', op: 'contains', value: '' }]), { field: '', op: 'contains', value: '' }]; },
  'f-row-remove': el => { S.cur.filter.data = (S.cur.filter.data || []).filter((_, i) => i !== Number(el.dataset.row)); },
  'f-clear': el => {
    const k = el.dataset.key, f = S.cur.filter;
    if (k === 'due') { f.dueFrom = f.dueTo = ''; }
    else if (k === 'started') { f.startFrom = f.startTo = ''; }
    else if (k.startsWith('data:')) f.data = f.data.filter((_, i) => i !== Number(k.slice(5)));
    else f[k] = FILTER_DEFAULTS[k];
  },
  'search-full': () => { S.more = true; S.focus = 'tasks'; },
  'filters-show': () => { actions.show({ dataset: { id: 'filters' } }); },
  focus: el => { S.focus = S.focus === el.dataset.id ? null : el.dataset.id; S.menu = null; },
  'panels-menu': () => { S.menu = S.menu === 'panels' ? null : 'panels'; },
  // a panel's ⋮ menu; View options
  // the list: ticked tasks; what is done to them; sorting by a header
  check: el => { S.checked.has(el.dataset.id) ? S.checked.delete(el.dataset.id) : S.checked.add(el.dataset.id); },
  'check-all': () => { const shown = list().map(t => t.id), all = shown.every(id => S.checked.has(id)); shown.forEach(id => all ? S.checked.delete(id) : S.checked.add(id)); },
  'check-none': () => { S.checked.clear(); },
  'bulk-claim': () => {
    let done = 0, skipped = 0;
    for (const t of ticked()) {
      if (t.status === 'wait' && !t.assignee && eligible(t)) { t.assignee = me(); caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Claimed' }); done++; } else skipped++;
    }
    S.checked.clear();
    say(done ? 'ok' : 'warn', `Assigned ${done} to you${skipped ? `; ${skipped} skipped (assigned already, completed, or not offered to you)` : ''}.`);
  },
  'bulk-unassign': () => {
    let done = 0, skipped = 0;
    for (const t of ticked()) {
      if (t.status === 'wait' && t.assignee === me()) { t.assignee = null; caseOf(t).trail.push({ at: stamp(), by: S.data.user.name, text: 'Unassigned' }); done++; } else skipped++;
    }
    S.checked.clear();
    say(done ? 'info' : 'warn', `Unassigned ${done}${skipped ? `; ${skipped} skipped (not yours)` : ''}.`);
  },
  'assign-open': el => { const key = 'assign:' + el.dataset.target; S.menu = S.menu === key ? null : key; },
  'assign-cancel': () => { S.menu = null; },
  'assign-to': el => {
    const target = el.dataset.target, who = document.getElementById('assign-who-' + target)?.value;
    if (!who) return false;
    const tasks = target === 'bulk' ? ticked() : [S.data.tasks.find(t => t.id === target.slice(5))].filter(Boolean);
    const { done, skipped, whom } = assignTasks(tasks, who);
    S.menu = null;
    if (target === 'bulk') S.checked.clear();
    say(done ? 'ok' : 'warn', `${done === 1 && target !== 'bulk' ? '' : done + ' '}${who.startsWith('user:') ? 'Assigned to' : 'Offered to'} ${whom}${skipped ? `; ${skipped} skipped (completed)` : ''}.`);
  },
  'col-sort': el => {
    const k = el.dataset.id;
    if (S.cur.sort === k) S.cur.order = orderOf(S.cur) === 'asc' ? 'desc' : 'asc';
    else { S.cur.sort = k; S.cur.order = firstOrder(k); }
  },
  'timeline-way': el => { S.timelineAcross = el.dataset.id === 'across'; try { localStorage.setItem('owf-tasklist-timeline', S.timelineAcross ? 'across' : 'down'); } catch { } },
  // views: shared, watched
  'share-view': () => { S.menu = 'share-view'; return undefined; },
  'watch-toggle': () => {
    if (watchOf()) { delete S.watches[S.viewId]; S.changesOnly = false; say('info', `No longer watching "${S.cur.name}".`); }
    else { S.watches[S.viewId] = { since: stamp(), notify: 'off', seen: list().map(t => t.id), opened: {} }; say('info', `Watching "${S.cur.name}": what changes in it from now is marked. View options: be told each time, or daily.`); }
    persistWatches();
  },
  'watch-notify': el => {
    const w = watchOf(); if (!w) return false;
    w.notify = el.dataset.id; persistWatches();
    say('info', { each: 'You are told each time a task enters, changes or leaves this view.', daily: 'You are told once a day what changed in this view.', off: 'Not told: what changed is marked when you open it.' }[w.notify]);
  },
  'mark-seen': () => {
    const w = watchOf(); if (!w) return false;
    Object.assign(w, { since: stamp(), seen: list().map(t => t.id), opened: {} }); persistWatches(); S.changesOnly = false;
    say('info', 'All seen: from now, what changes is marked.');
  },
  'changes-only': () => { S.changesOnly = !S.changesOnly; },
  'panel-menu': el => { const key = `panel:${el.dataset.id}`; S.menu = S.menu === key ? null : key; },
  'view-options': () => { S.menu = S.menu === 'view-options' ? null : 'view-options'; },
  'to-top': el => { placePanel(el.dataset.id, { top: true }); },
  // back into a column: where it was before it went across the top, else where its number puts it (show)
  'to-column': el => {
    const id = el.dataset.id, was = S.cur.from?.[id], cols = S.cur.layout;
    S.cur.top = topIds().filter(x => x !== id);
    if (!was || cols.flat().includes(id)) return actions.show({ dataset: { id } });
    if (was.alone || !cols[was.col]) cols.splice(Math.min(was.col, cols.length), 0, [id]);
    else cols[was.col].splice(Math.min(was.pos, cols[was.col].length), 0, id);
    delete S.cur.from[id];
    delete S.cur.widths;
  },
  theme: el => { S.theme = el.dataset.id; try { localStorage.setItem('owf-tasklist-theme', S.theme); } catch { } },
  'columns-menu': () => { S.menu = S.menu === 'columns' ? null : 'columns'; },
  // views: the toolbar's View list. New view and Edit view open panel 2 on a working copy. A queue (panel 1) is a filter
  // of the current view.
  queue: el => { S.cur.filter.queue = el.dataset.id; },
  'new-view': () => {
    S.prevViewId = S.viewId;
    S.cur = { id: `v${Date.now()}`, name: 'New view', filter: { ...S.cur.filter }, ...clone({ sort: S.cur.sort, columns: S.cur.columns, layout: S.cur.layout }) };
    S.editing = 'new';
    setTimeout(() => { const el = document.getElementById('view-name'); el?.focus(); el?.select(); });
  },
  'edit-view': () => {
    if (S.editing === 'edit') { S.editing = null; S.cur = clone(viewById(S.viewId)); return; }
    S.editing = 'edit';
  },
  'save-view': () => {
    if (isShared(S.viewId) && S.editing !== 'new') return actions['save-as']();
    if (!S.cur.name.trim()) { say('warn', 'The view needs a name.'); return; }
    const isNew = S.editing === 'new';
    if (isNew) S.views.push(clone(S.cur));
    else S.views = S.views.map(v => v.id === S.cur.id ? clone(S.cur) : v);
    S.viewId = S.cur.id;
    persist();
    say('info', isNew ? `Created the view "${S.cur.name}": it is in the View list.` : `Saved the view "${S.cur.name}".`);
    S.editing = null;
  },
  'save-as': () => {
    const name = prompt('Name of the new view', `${viewById(S.viewId).name} (copy)`);
    if (!name) return false;
    const v = { ...clone(S.cur), id: `v${Date.now()}`, name };
    S.views.push(v); S.viewId = v.id; S.cur = clone(v); persist();
    say('info', `Created the view "${name}": it is in the View list.`);
  },
  'revert-view': () => { S.cur = clone(viewById(S.viewId)); },
  'cancel-view': () => {
    if (S.editing === 'new') S.viewId = S.prevViewId;
    S.cur = clone(viewById(S.viewId));
    S.editing = null;
  },
  'delete-view': () => {
    if (!confirm(`Delete the view "${S.cur.name}"?`)) return false;
    S.views = S.views.filter(v => v.id !== S.cur.id);
    persist();
    say('info', `Deleted the view "${S.cur.name}".`);
    pickView('default');
  },
  'col-move': el => {
    const cols = S.cur.columns, i = cols.indexOf(el.dataset.id), j = i + Number(el.dataset.dir);
    [cols[i], cols[j]] = [cols[j], cols[i]];
  },
  'col-remove': el => { S.cur.columns = S.cur.columns.filter(k => k !== el.dataset.id); },
  reset: () => { localStorage.removeItem(STORE); load(); return false; },
  'close-banner': () => { S.banner = null; },
  noop: () => false,
  tab: el => { S.tab = el.dataset.id; resetSim(); },
  'sim-play': () => { if (S.sim.timer) stopSim(); else playSim(); },
  'sim-step': el => { stopSim(); const t = task(); S.sim.pos = Math.max(0, Math.min(caseOf(t).trail.length, simPos(t) + Number(el.dataset.dir))); },
  'sim-restart': () => { stopSim(); S.sim.pos = 0; playSim(); },
  'sim-go': el => {
    stopSim();
    const t = task(), i = Number(el.dataset.i), e = caseOf(t).trail[i - 1];
    S.sim.pos = i;
    if (e?.id && docOf(t).elements[e.id]) S.docEl = e.id;
  },
  'doc-el': el => { S.docEl = el.dataset.id || null; },
};

// What completing a task does to the case, so the diagram and the replay go on (the engine does this in OWF)
const AFTER = {
  'Leave Application/Approve': vals => ({
    A: ['toDecision', 'Decision', 'approved', 'MergeRecord', 'toRecordTask', ['Record', 'Being recorded in HR']],
    Reject: ['toDecision', 'Decision', 'rejected', 'MergeTell', 'toTellTask', ['Tell', 'Telling the employee']],
    InformationRequired: ['toDecision', 'Decision', 'needInformation', 'MergeRequest', 'toRequestTask', ['Request', 'Back with the employee, for more information']],
  })[vals.approval],
  'Leave Application/FixRecord': () => ['retryRecord', 'MergeRecord', 'toRecordTask', ['Record', 'Sent to HR again']],
  'Buy Used Car/task_Drive': () => ['flow_drive_end', ['Event_19ebav7', 'Ended', 'done']],
};
function advance(t, vals) {
  const trail = caseOf(t).trail;
  const waiting = [...trail].reverse().find(e => e.id === t.elementId && e.state === 'wait');
  const outcome = t.form.fields.find(f => f.type === 'enum');
  const chose = outcome && outcome.values.find(v => v.id === vals[outcome.id]);
  // the wait stays where it was in time; the completion is a new entry, now
  if (waiting) waiting.waited = true;
  trail.push({ id: t.elementId, at: stamp(), by: S.data.user.name, text: `${t.name} completed${chose ? `: ${chose.name}` : ''}`, state: 'done' });
  for (const step of AFTER[`${t.processName}/${t.elementId}`]?.(vals) || []) {
    if (Array.isArray(step)) trail.push({ id: step[0], at: stamp(), by: '', text: step[1], state: step[2] || 'wait' });
    else trail.push({ id: step });
  }
}

const changes = {
  process: el => { S.cur.filter.processName = el.value; },
  overdue: el => { S.cur.filter.overdue = el.checked; },
  sort: el => { S.cur.sort = el.value; S.cur.order = firstOrder(el.value); },
  'sort-order': el => { S.cur.order = el.value; },
  column: el => {
    const cols = Object.keys(COLUMNS).filter(k => k === el.dataset.id ? el.checked : S.cur.columns.includes(k));
    if (cols.length) S.cur.columns = cols;
  },
  'view-queue': el => { S.cur.filter.queue = el.value; },
  // the board's columns: by state, step, priority or who has it
  'board-by': el => { S.cur.boardBy = el.value; },
  // the Project filter: the part alone, or with the parts below it
  'target-below': el => { S.cur.filter.targetBelow = el.checked; if (topIds().includes('filters')) S.menu = 'project-picker'; },
  // Project Work: the list as another person sees it
  'view-as': el => { setViewer(el.value); try { localStorage.setItem('owf-tasklist-as', el.value); } catch { } S.sel = list()[0]?.id ?? null; S.banner = null; S.checked.clear(); },
  // the toolbar's View list: the same views as panel 1
  'pick-view-list': el => { pickView(el.value); },
  f: el => { S.cur.filter[el.dataset.key] = el.type === 'checkbox' ? el.checked : el.value; },
  'f-data': el => { setRow(el); },
  // the Panels menu
  'panel-shown': el => { actions[el.checked ? 'show' : 'hide'](el); },
  'panel-auto': el => { const auto = S.cur.autohide || [], id = el.dataset.id; S.cur.autohide = el.checked ? [...new Set([...auto, id])] : auto.filter(x => x !== id); },
  'panel-place': el => {
    const id = el.dataset.id;
    if (el.value === 'top') placePanel(id, { top: true });
    else { S.cur.top = topIds().filter(x => x !== id); actions.show({ dataset: { id } }); }
  },
  'col-add': el => { if (el.value) S.cur.columns.push(el.value); },
  'view-panel': el => { (el.checked ? actions.show : actions.hide)(el); },
  field: el => { const t = task(); (S.vals[t.id] ||= {})[el.dataset.id] = el.value; if (S.errors[t.id]) delete S.errors[t.id][el.dataset.id]; },
  'auto-next': el => { S.autoNext = el.checked; return false; },
  attach: el => {
    const file = el.files?.[0];
    if (!file) return false;
    const t = task();
    S.collab.attach(S.on === 'case' ? caseRef(t) : taskRef(t), me(), { kind: 'file', name: file.name, size: file.size });
    say('info', `Attached ${file.name} to the ${S.on === 'case' ? 'case' : 'task'}.`);
  },
  on: el => { S.on = el.value; return false; },
};
/** A condition row (Business labels and case data) changed: the first, blank one is made when it is first filled in. */
function setRow(el) {
  const f = S.cur.filter, i = Number(el.dataset.row);
  f.data = f.data?.length ? f.data : [{ field: '', op: 'contains', value: '' }];
  f.data[i] = { ...f.data[i], [el.dataset.key]: el.value };
}
const refOf = el => { const [type, ...id] = el.dataset.ref.split(':'); return { type, id: id.join(':') }; };
// typed into: kept without drawing the page again, except the search, which filters as you type
const inputs = {
  // the Project filter's search of the parts
  'proj-find': el => { S.projFind = el.value; if (topIds().includes('filters')) S.menu = 'project-picker'; },
  draft: el => { S.draft = el.value; return false; },
  'view-name': el => { S.cur.name = el.value; return false; },
  'sim-pos': el => { stopSim(); S.sim.pos = Number(el.value); },
  field: el => { changes.field(el); return false; },
  'f-text': el => { S.cur.filter[el.dataset.key] = el.value; },
  'f-data-text': el => { setRow(el); },
};

/** The task before (-1) or after (1) the one open, in the list. */
function stepItem(dir) {
  const xs = list(), i = xs.findIndex(t => t.id === S.sel), next = xs[i + dir];
  if (i < 0 || !next) return false;
  actions.select({ dataset: { id: next.id } });
}

app.addEventListener('click', e => {
  // a step on the diagram: read about it
  const shape = e.target.closest('#diagram [data-element-id]');
  if (shape) {
    const id = shape.dataset.elementId.replace(/_label$/, '');
    if (docOf(task()).elements[id]) { S.docEl = id; render(); }
    return;
  }
  const el = e.target.closest('[data-act]');
  // the collaboration menu closes on any choice in it, and on a click anywhere else
  // a menu closes on a choice in it, or a click anywhere else; the Panels and Columns menus stay open while you tick in them
  const toggles = ['collab-menu', 'panels-menu', 'columns-menu', 'panel-menu', 'view-options', 'assign-open', 'share-view', 'view-share-menu', 'panel-toggle', 'project-picker', 'proj-twisty'], inside = e.target.closest('.menu');
  if (S.menu && !toggles.includes(el?.dataset.act) && !inside?.classList.contains('stays')) {
    S.menu = null;
    if (!el || !actions[el.dataset.act]) { render(); return; }
  }
  if (!el || !actions[el.dataset.act]) return;
  if (el.tagName === 'A') e.preventDefault();
  const done = actions[el.dataset.act](el);
  pwSync(); serverSync();
  if (done !== false) render();
});
app.addEventListener('change', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !changes[el.dataset.act]) return;
  const done = changes[el.dataset.act](el);
  pwSync(); serverSync();
  if (done !== false) render();
});
app.addEventListener('input', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !inputs[el.dataset.act]) return;
  const done = inputs[el.dataset.act](el);
  pwSync(); serverSync();
  if (done !== false) render();
});

// ---------- Project Work (prototypes/project-work): work started on a project's targets, each task assigned by who is
// responsible for its role there. Its store is shared through the browser (served from the same place): its tasks, cases,
// people and teams join the sample's; claiming, assigning and completing here go back to it, and a completion moves the
// case on (its next tasks appear). ----------

let PW = null, PWst = null;
async function loadProjectWork() {
  // a server whose application gives the tree (ui-shell.json's scope) has no prototype store: not asked for (a 404)
  if (S.data?.scope && !window.PWStore) { PW = null; return; }
  // the store: the published site's own (window.PWStore), else the Project Work prototype's, beside this one
  try { PW = window.PWStore ?? await import('../project-work/store.js'); PWst = await PW.load(); } catch { PW = null; return; }
  S.me0 ??= S.data.user;
  mergeProjectWork();
  let as = null; try { as = localStorage.getItem('owf-tasklist-as'); } catch { }
  if (as) setViewer(as);
}
function mergeProjectWork() {
  const x = PW.forTasklist(PWst), d = S.data;
  d.tasks = [...d.tasks.filter(t => !t.pw), ...x.tasks];
  for (const id of Object.keys(d.cases)) if (id.startsWith('PW-')) delete d.cases[id];
  Object.assign(d.cases, x.cases);
  Object.assign(d.processes, x.processes);
  for (const p of x.people) if (!d.directory.people.some(q => q.id === p.id)) d.directory.people.push(p);
  d.directory.teams = [...(d.directory.teams || []).filter(t => !x.teams.some(u => u.id === t.id)), ...x.teams];
  d.directory.groups = [...new Set([...d.directory.groups, ...x.groups])];
  S.pwTargets = x.targets; S.pwPeople = x.people;
}
/** A view gets the Target column once, after its Case column, when there is project work (a view that drops it keeps it off). */
function withTargetColumn(v) {
  if ((PW || S.scoped) && v.id === 'default' && !v.filtersLeft) { if ((v.top || []).includes('filters')) { v.top = v.top.filter(x => x !== 'filters'); v.layout.unshift(['filters']); } v.filtersLeft = true; }
  if ((PW || S.scoped) && !v.hasTarget) { if (!v.columns.includes('target')) v.columns.splice(Math.max(1, v.columns.indexOf('case') + 1), 0, 'target'); v.hasTarget = true; }
  return v;
}
/** Who the list is for: a person of the project (their groups); Dana Lee, the sample's own user, as she is. */
function setViewer(id) {
  const p = (S.pwPeople || []).find(x => x.id === id);
  S.data.user = !p || id === S.me0.userName ? S.me0 : { userName: p.id, name: p.name, userGroups: p.groups };
}
/** What was done here to a project's task, written to its store: claimed, assigned, offered, completed. */
function pwSync() {
  if (!PW) return;
  let changed = false;
  for (const t of S.data.tasks.filter(x => x.pw)) {
    const st = PWst.tasks.find(x => x.id === t.id);
    if (!st || st.status === 'end') continue;
    if (t.status === 'end') { PW.completeTask(PWst, t.id, t.data, t.completedBy); changed = true; continue; }
    if (st.assignee !== t.assignee || JSON.stringify(st.candidateTeams) !== JSON.stringify(t.candidateTeams || []) || JSON.stringify(st.candidateGroups) !== JSON.stringify(t.candidateGroups || [])) {
      PW.updateTask(PWst, t.id, { assignee: t.assignee, candidateTeams: t.candidateTeams || [], candidateGroups: t.candidateGroups || [] });
    }
  }
  if (changed) mergeProjectWork();
}
// the Project page, in another tab, started work: it shows here when this page is looked at again
addEventListener('storage', async e => { if (PW && e.key === 'owf-project-work-v1') { PWst = await PW.load(); mergeProjectWork(); render(); } });

/**
 * Where work belongs, on a server whose application says (ui-shell.json's scope: a project and its parts): its tree of
 * scopes, read from the application with the person's session ({ id, path, depth, parentId }), each task's target from its
 * scopeKey (its case's data). Then the Project queue, filter, column and grouping are this tree's.
 */
async function loadScope() {
  const scope = S.data?.scope;
  if (!scope || PW) return;
  let tree = null;
  try { const r = await fetch(scope.source, { credentials: 'same-origin', headers: { accept: 'application/json' } }); if (r.ok) tree = await r.json(); } catch { }
  const scopes = Array.isArray(tree) ? tree : tree?.scopes;
  if (!Array.isArray(scopes) || !scopes.length) return;
  const byId = new Map(scopes.map(s => [s.id, s]));
  const ancestry = id => { const ids = []; for (let s = byId.get(id); s; s = s.parentId ? byId.get(s.parentId) : null) ids.unshift(s.id); return ids; };
  S.pwTargets = scopes.map(s => ({ id: s.id, path: s.path, depth: s.depth ?? 0 }));
  applyScope(byId, ancestry);
  S.scoped = { label: scope.label || 'Scope', byId, ancestry };
  COLUMNS.target.name = S.scoped.label;
  BOARD.target.name = S.scoped.label;
  const q = QUEUES.find(x => x.key === 'project'); if (q) q.label = `${S.scoped.label} work`;
}
function applyScope(byId, ancestry) {
  for (const t of S.data.tasks) if (t.scopeKey && byId.has(t.scopeKey)) t.target = { id: t.scopeKey, path: byId.get(t.scopeKey).path, ids: ancestry(t.scopeKey) };
}

// ---------- the server (OWF): what is done here sent to it, then its tasks read again ----------

let seen = new Map();
/** What the server said each task was: what is done here is the difference. */
function snapshot() { seen = new Map((S.data?.tasks ?? []).map(t => [t.id, { status: t.status, assignee: t.assignee ?? null }])); }
async function send(path, body) {
  const token = decodeURIComponent((document.cookie.match(/(?:^|; )_csrf=([^;]*)/) ?? [])[1] ?? '');
  const res = await fetch(`data/${path}`, { method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(token ? { 'x-csrf-token': token } : {}) }, body: JSON.stringify(body) });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(answer.error ?? res.statusText);
  return answer;
}
/** The server's tasks and cases again, the page as it was (its view, its selection when still there). */
async function reload() {
  const d = await (await fetch(`${DATA}/tasklist.json`, { cache: 'no-store' })).json();
  Object.assign(S.data, { tasks: d.tasks, cases: d.cases, starts: d.starts, processes: d.processes, now: d.now });
  if (S.scoped) applyScope(S.scoped.byId, S.scoped.ancestry);
  timelines.clear();
  snapshot();
  if (!S.data.tasks.some(t => t.id === S.sel)) S.sel = list()[0]?.id ?? null;
}
/** Completed, claimed, released, assigned here: sent, one by one, then the server's state read again. */
function serverSync() {
  if (FIXTURE || !S.data) return;
  const jobs = [];
  for (const t of S.data.tasks) {
    const was = seen.get(t.id);
    if (!was || was.status === 'end') continue;
    if (t.status === 'end') jobs.push(['complete', t, { data: t.data ?? {} }]);
    else if ((t.assignee ?? null) !== was.assignee) jobs.push(['assign', t, { assignee: t.assignee ?? null, candidateGroups: t.candidateGroups }]);
  }
  if (!jobs.length) return;
  snapshot();      // sent once
  (async () => {
    for (const [op, t, body] of jobs) {
      try {
        const answer = await send(`tasks/${encodeURIComponent(t.id)}/${op}`, body);
        if (op === 'complete' && answer.confirmation) say('ok', `Completed "${t.ownLabel}". ${answer.confirmation}`);
      }
      catch (error) { say('warn', `Not saved: ${t.ownLabel}: ${error.message}`); }
    }
    try { await reload(); } catch (error) { say('warn', `The tasks could not be read again: ${error.message}`); }
    render();
  })();
}
/** Start…: the server starts it; its first task, when it is mine, opened. */
async function serverStart(st) {
  say('info', `Starting ${st.processName}…`); render();
  try {
    const before = new Set(S.data.tasks.map(t => t.id));
    const started = await send('start', { processName: st.processName, startNodeId: st.id });
    await reload();
    const first = S.data.tasks.find(t => !before.has(t.id) && t.instanceId === (started.instance?.id ?? started.id));
    if (first) { S.sel = first.id; S.tab = 'task'; if (!list().some(x => x.id === first.id)) S.cur.filter = { ...fullFilter({}), queue: 'mine' }; }
    say('ok', `Started ${st.processName}.${first ? ` "${first.ownLabel}" is waiting.` : ''}`);
  }
  catch (error) { say('warn', `Not started: ${error.message}`); }
  render();
}

// ---------- the guide: a tour of the page, step by step, on the first visit and from View options › Show the guide.
// Each step lights up a part of the page (a step whose part the view does not show is left out). ----------

const GUIDE = [
  { title: 'Welcome to your Tasklist', text: 'One page for your work, in panels you arrange as you like. A short tour of it: Next, or Skip.' },
  { at: '.view-pick', title: 'Views', text: 'A view is the whole page as you set it: its queue, its filters, its columns and its panels. Pick one here.' },
  { at: '#panel-filters', title: 'Queues and filters', text: 'All open, Assigned to me, Unassigned, and what others shared with you. Then narrow it: a process, a group, a priority, or a search.' },
  { at: '#panel-tasks', title: 'Your tasks', text: 'What the view shows, as a list or a board (☰ List, ▦ Board). In the list, a heading sorts it; tick several tasks to assign them together. On the board, drag a card: to Assigned to me claims it.' },
  { at: '#panel-task', title: 'The task', text: 'What to do and why it came to you. Assign it to yourself or to someone else, fill in its form, complete it. ‹ › go to the task before and after.' },
  { at: '#panel-start', title: 'Start…', text: 'The processes you may start, and those that start by themselves (a message from your application, a timer).' },
  { at: '#panel-case', title: 'Case details', text: "The case's data, the task's step in it, and what happened and why." },
  { at: '.panel .tool.place', title: 'Across or down', text: '⇄ moves a panel across the top of the page, ⇅ back into a column. Or drag it by its header (⠿).' },
  { at: '.panel [data-act="panel-menu"]', title: "A panel's menu", text: 'Let a panel hide itself, give it the whole page (Focus view), or hide it.' },
  { at: '.view-share', title: 'Watch and share the view', text: 'In the filters, since a view is its filters and its page: watch it for what changed, share it with a person or a team, copy its link (as for a task or a case).' },
  { at: '[data-act="view-options"]', title: 'View options', text: 'Save the view or save it as new, customize it, show or hide its panels, the theme. This guide is here too.' },
];
const guideSteps = () => GUIDE.filter(g => !g.at || document.querySelector(g.at));
let guideShown = -1;
function endGuide() {
  S.guide = -1;
  try { localStorage.setItem('owf-tasklist-guide', 'seen'); } catch { }
  renderGuide();
}
function renderGuide() {
  let root = document.getElementById('guide');
  if (S.guide < 0) { root?.remove(); guideShown = -1; return; }
  if (!root) {
    root = Object.assign(document.createElement('div'), { id: 'guide' });
    document.body.append(root);
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-guide]');
      if (!b) return;
      const steps = guideSteps();
      if (b.dataset.guide === 'next') { if (S.guide >= steps.length - 1) return endGuide(); S.guide++; }
      else if (b.dataset.guide === 'back') S.guide = Math.max(0, S.guide - 1);
      else return endGuide();
      renderGuide();
    });
  }
  const steps = guideSteps();
  S.guide = Math.min(S.guide, steps.length - 1);
  const step = steps[S.guide], el = step.at ? document.querySelector(step.at) : null;
  // a new step: its part brought into view first
  if (guideShown !== S.guide) { el?.scrollIntoView({ block: 'nearest' }); guideShown = S.guide; }
  const r = el?.getBoundingClientRect(), pad = 6, W = 360;
  let left = innerWidth / 2 - W / 2, top = innerHeight / 2 - 110;
  if (r) {
    const below = r.bottom + pad + 12, roomBelow = innerHeight - below > 200;
    top = roomBelow ? below : Math.max(12, r.top - pad - 12 - 200);
    left = Math.min(Math.max(12, r.left), innerWidth - W - 12);
    // a tall part (a whole column): beside it
    if (!roomBelow && r.top - 220 < 12) { top = Math.max(12, Math.min(r.top, innerHeight - 260)); left = r.right + 16 + W < innerWidth ? r.right + 16 : Math.max(12, r.left - W - 16); }
  }
  root.innerHTML = `
    ${r ? `<div class="guide-spot" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div>` : '<div class="guide-dim"></div>'}
    <div class="guide-card" role="dialog" aria-modal="true" aria-labelledby="guide-title" style="left:${left}px;top:${top}px;width:${W}px">
      <div class="muted small">${S.guide + 1} of ${steps.length}</div>
      <h3 id="guide-title">${esc(step.title)}</h3>
      <p>${esc(step.text)}</p>
      <div class="guide-buttons">
        <button type="button" class="btn small" data-guide="skip">${S.guide === steps.length - 1 ? 'Close' : 'Skip the tour'}</button>
        <span class="push"></span>
        ${S.guide > 0 ? '<button type="button" class="btn small" data-guide="back">‹ Back</button>' : ''}
        <button type="button" class="btn small primary" data-guide="next">${S.guide === steps.length - 1 ? 'Done' : 'Next ›'}</button>
      </div>
    </div>`;
  root.querySelector('[data-guide="next"]')?.focus();
}
addEventListener('resize', () => { if (S.guide >= 0) renderGuide(); });
addEventListener('scroll', () => { if (S.guide >= 0) renderGuide(); }, true);

// ---------- start ----------

function persist() { localStorage.setItem(STORE, JSON.stringify(S.views)); }

async function load() {
  const res = await fetch(`${DATA}/tasklist.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  S.data = await res.json();
  snapshot();
  await loadProjectWork();
  await loadScope();
  S.collab = new Collaboration(S.data.collaboration, S.data.directory, stamp);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { }
  S.views = (saved?.length ? saved : clone(S.data.views)).map(normView).map(withTargetColumn);
  try { S.watches = JSON.parse(localStorage.getItem('owf-tasklist-watches')) ?? clone(S.data.watches ?? {}); } catch { S.watches = clone(S.data.watches ?? {}); }
  S.changesOnly = false;
  S.viewId = 'default';
  S.cur = clone(viewById('default'));
  resetSim();
  Object.assign(S, { search: '', sel: list()[0]?.id ?? null, banner: null, customize: false, collapsed: { start: true }, vals: {}, errors: {}, draft: '', tab: 'task', editing: null, sharing: null, on: 'task' });
  // the guide, on the first visit
  try { if (localStorage.getItem('owf-tasklist-guide') !== 'seen') S.guide = 0; } catch { }
  openFromLink();
  render();
}

/** A copied link (#task=t7, #instance=LA-1050): its task, in the queue that shows it. */
function openFromLink() {
  const [type, id] = decodeURIComponent(location.hash.slice(1)).split('=');
  // a view's link (#view=friday): that view, when I have it or it is shared with me
  if (type === 'view') { if (viewById(id)) pickView(id); return; }
  // a part of a project (#target=n-build, from the Project page): its tasks, whoever has them
  if (type === 'target' && S.pwTargets?.some(x => x.id === id)) { S.cur.filter.queue = 'project'; S.cur.filter.target = id; S.sel = list()[0]?.id ?? null; return; }
  const t = type === 'task' ? S.data.tasks.find(x => x.id === id) : type === 'instance' ? S.data.tasks.find(x => x.instanceId === id) : null;
  if (!t) return;
  S.sel = t.id;
  if (type === 'instance') S.tab = 'case';
  if (!list().some(x => x.id === t.id)) {
    const queue = QUEUES.find(q => q.test(t));
    if (queue) { pickView('default'); S.cur.filter.queue = queue.key; }
  }
}
addEventListener('hashchange', () => { openFromLink(); render(); });

load().catch(err => {
  console.error(err);
  app.innerHTML = `<p class="empty">Could not read the tasks: ${esc(err.message)}.</p>`;
});

// Escape closes the collaboration menu
addEventListener('keydown', e => {
  const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
  // the guide: Esc ends it, ← → its steps
  if (S.guide >= 0) {
    if (e.key === 'Escape') { endGuide(); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') document.querySelector(`#guide [data-guide="${e.key === 'ArrowRight' ? 'next' : 'back'}"]`)?.click();
    return;
  }
  // a task in focus view: ← → the task before and after
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && S.focus === 'task' && !typing && !S.menu) {
    if (stepItem(e.key === 'ArrowRight' ? 1 : -1) !== false) render();
    return;
  }
  if (e.key !== 'Escape') return;
  if (S.menu) { S.menu = null; render(); }
  else if (S.focus) { S.focus = null; render(); }
});
// double-click a panel's header: focus view, and back
app.addEventListener('dblclick', e => {
  const head = e.target.closest('.panel-head');
  if (!head || e.target.closest('button')) return;
  const id = head.closest('.panel').id.replace('panel-', '');
  S.focus = S.focus === id ? null : id;
  render();
});
// a click outside the page's area (the empty space below it) closes an open menu too
document.addEventListener('click', e => { if (S.menu && e.target.isConnected && !app.contains(e.target)) { S.menu = null; render(); } });

// ---------- resizing the columns: the handle on the edge between two columns ----------
// Dragged (or moved by the arrow keys), it gives one column what it takes from the other; the widths are kept as
// proportions, the view's (saved with it), so the page still fits a smaller window. Double-click: the default widths.
function liveWidths() { return [...app.querySelectorAll('.grid > .col')].map(c => c.getBoundingClientRect().width); }
function setWidths(px) {
  const visible = app.querySelectorAll('.grid > .col').length, saved = S.cur.layout.length, w = [];
  for (let j = 0; j < visible; j++) { const k = savedCol(j); if (k >= 0 && k < saved) w[k] = Math.round(px[j]); }
  S.cur.widths = Array.from({ length: saved }, (_, k) => w[k] || 300);
}
function resizeBy(i, px, dx) {
  const min = 160, a = Math.max(min, Math.min(px[i] + dx, px[i] + px[i + 1] - min));
  const out = px.slice(); out[i + 1] = px[i] + px[i + 1] - a; out[i] = a;
  return out;
}
app.addEventListener('mousedown', e => {
  const h = e.target.closest('[data-resize]');
  if (!h || e.button !== 0) return;
  e.preventDefault();
  const i = Number(h.dataset.resize), start = e.clientX, px = liveWidths(), grid = app.querySelector('.grid');
  let now = px;
  document.body.classList.add('resizing');
  const move = ev => { now = resizeBy(i, px, ev.clientX - start); grid.style.gridTemplateColumns = now.map(w => `${w}px`).join(' '); };
  const up = () => {
    removeEventListener('mousemove', move); removeEventListener('mouseup', up);
    document.body.classList.remove('resizing');
    // a press without a drag changes nothing (and leaves the handle in place, for a double-click)
    if (now !== px) { setWidths(now); render(); }
  };
  addEventListener('mousemove', move); addEventListener('mouseup', up);
});
app.addEventListener('keydown', e => {
  const h = e.target.closest('[data-resize]');
  if (!h || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.preventDefault();
  const i = Number(h.dataset.resize);
  setWidths(resizeBy(i, liveWidths(), e.key === 'ArrowLeft' ? -24 : 24));
  render();
  app.querySelector(`[data-resize="${i}"]`)?.focus();
});
app.addEventListener('dblclick', e => {
  if (!e.target.closest('[data-resize]')) return;
  delete S.cur.widths;
  render();
});

// ---------- the Tasks list's columns: drag a header to move the column; drag its right edge to resize it ----------
let colDragging = null;
app.addEventListener('dragstart', e => {
  const th = e.target.closest?.('[data-coldrag]');
  if (!th) return;
  colDragging = th.dataset.coldrag;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', colDragging);
});
app.addEventListener('dragover', e => {
  if (!colDragging) return;
  const th = e.target.closest('[data-coldrag]');
  app.querySelectorAll('.th.col-before,.th.col-after').forEach(x => x.classList.remove('col-before', 'col-after'));
  if (!th || th.dataset.coldrag === colDragging) return;
  e.preventDefault();
  const r = th.getBoundingClientRect();
  th.classList.add(e.clientX > r.left + r.width / 2 ? 'col-after' : 'col-before');
});
app.addEventListener('drop', e => {
  if (!colDragging) return;
  const th = e.target.closest('[data-coldrag]');
  e.preventDefault();
  if (th && th.dataset.coldrag !== colDragging) {
    const r = th.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
    const cols = S.cur.columns.filter(k => k !== colDragging);
    cols.splice(cols.indexOf(th.dataset.coldrag) + (after ? 1 : 0), 0, colDragging);
    S.cur.columns = cols;
  }
  colDragging = null;
  render();
});
app.addEventListener('dragend', () => { colDragging = null; });
app.addEventListener('mousedown', e => {
  const h = e.target.closest('[data-colresize]');
  if (!h || e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const k = h.dataset.colresize, th = h.closest('.th'), start = e.clientX, w0 = th.getBoundingClientRect().width;
  const ths = [...app.querySelectorAll('.thead .th')], i = S.cur.columns.indexOf(k);
  const base = ths.map(x => x.getBoundingClientRect().width);
  let w = w0;
  document.body.classList.add('resizing');
  const move = ev => {
    w = Math.max(60, Math.round(w0 + ev.clientX - start));
    const tpl = S.cur.columns.map((c, j) => j === i ? `${w}px` : colWidth(c)).join(' ');
    app.querySelectorAll('.thead, .trow').forEach(r => { r.style.gridTemplateColumns = tpl; });
  };
  const up = () => {
    removeEventListener('mousemove', move); removeEventListener('mouseup', up);
    document.body.classList.remove('resizing');
    if (w !== w0) { S.cur.colWidths = { ...(S.cur.colWidths || {}), [k]: w }; render(); }
  };
  addEventListener('mousemove', move); addEventListener('mouseup', up);
}, true);
app.addEventListener('dblclick', e => {
  const h = e.target.closest('[data-colresize]');
  if (!h) return;
  const rest = { ...(S.cur.colWidths || {}) }; delete rest[h.dataset.colresize];
  S.cur.colWidths = rest;
  render();
});

// a task's row (a div, for its tick box): Enter or Space selects it, as a click does
app.addEventListener('keydown', e => {
  const row = e.target.closest?.('.trow[data-act="select"]');
  if (!row || e.target !== row || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  row.click();
});
