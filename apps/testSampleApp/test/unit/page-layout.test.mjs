// @features: page-json
// A page's layout as data (packages/bpmn-web/ui/page/layout.js), apart from drawing it: the decisions in
// docs/design/pages-decisions.md that blocks.js and design.js carry, each tested without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../../../packages/bpmn-web/ui/page/layout.js';

const page = () => [
  { panel: 'caseList', x: 0, y: 0, w: 5, h: 3 },
  { panel: 'diagram', x: 5, y: 0, w: 7 },
  { panels: ['timeline', 'items'], x: 5, y: 1, w: 7, h: 2 },
];

test('a block\'s panels: one, tabs, a split tab\'s blocks at any depth, empty containers (B6, B41, B42, B43, B46)', () => {
  const b = { panels: ['scenarios', { panels: ['report', { panels: [{ panel: 'history', controls: { bar: false } }, ''], dir: 'column' }] }] };
  assert.deepEqual(L.flat(b), ['scenarios', 'report', 'history', '']);
  assert.equal(L.blockId({ panel: 'diagram' }), 'diagram');
  assert.equal(L.blockId(b), 'scenarios+report+history+');
  assert.deepEqual(L.leavesOf(b.panels[1]).map(([, p]) => p), [[0], [1, 0], [1, 1]]);
  assert.equal(L.partName(L.partAt(b.panels[1], [1, 0])), 'history');
  assert.equal(L.tidy({ panels: ['report'] }), 'report', 'a split group left with one block is that block');
  assert.deepEqual(L.tidy({ panels: ['a', { panels: [] }] }), 'a', 'a split group with none goes');
  const one = { panels: ['x', 'y'] }; L.setPanels(one, ['x']);
  assert.deepEqual(one, { panel: 'x' });
});

test('the page stays whole: a block leaving the grid, or over another, is said (B1, the server\'s check)', () => {
  assert.equal(L.wrong(page(), 12), '');
  assert.match(L.wrong([...page(), { panel: 'extra', x: 8, y: 3, w: 6 }], 12), /extra would leave the grid/);
  assert.match(L.wrong([...page(), { panel: 'extra', x: 4, y: 2, w: 2 }], 12), /caseList would be over extra/);
  assert.deepEqual(L.num({ panel: 'a' }, 12), { x: 0, y: 0, w: 12, h: 1 }, 'w the whole width, h one row, when not given');
  assert.equal(L.place({ x: 5, y: 1, w: 7, h: 2 }, 12), 'grid-column:6 / span 7; grid-row:2 / span 2');
});

test('a block\'s right edge resizes only where another block is beside it (B9, B17)', () => {
  const [list, diagram, tabs] = page();
  assert.ok(L.rightNeighbour(list, diagram));
  assert.ok(L.rightNeighbour(list, tabs));
  assert.ok(!L.rightNeighbour(diagram, list));
});

test('the boundary: smooth, between a tenth and nine tenths; the columns either side share the room (B17)', () => {
  assert.equal(L.boundary(0.02), 0.1);
  assert.equal(L.boundary(0.97), 0.9);
  const t = L.boundaryTracks(12, 5, 0.5);
  assert.equal(t.length, 12);
  assert.equal(t[0], 'minmax(0, 10.0000fr)');
  assert.equal(t[11], 'minmax(0, 7.1429fr)');
  assert.deepEqual(L.tracks(12, null), Array(12).fill('minmax(0, 1fr)'));
  assert.deepEqual(L.tracks(12, { k: 12, r: 0.5 }), Array(12).fill('minmax(0, 1fr)'), 'a boundary that is no boundary: columns alike');
  assert.deepEqual(L.tracks(12, { k: 5, r: 0.5 }), t);
});

test('a person\'s places: kept only when they are the page\'s very blocks, inside the grid, none over another (B23)', () => {
  const own = page();
  assert.deepEqual(L.personal(own, null, 12).map(b => b.w), [5, 7, 7]);
  const swapped = L.swapPlaces(L.personal(own, null, 12), 0, 1);
  assert.deepEqual(swapped.caseList, { x: 5, y: 0, w: 7, h: 1 });
  assert.deepEqual(swapped.diagram, { x: 0, y: 0, w: 5, h: 3 });
  const mine = L.personal(own, { ...swapped }, 12);
  assert.deepEqual(mine.find(b => b.panel === 'caseList'), { panel: 'caseList', x: 5, y: 0, w: 7, h: 1 });
  // the page's layout changed since (a block more): the page's own places, never a mix
  assert.deepEqual(L.personal([...own, { panel: 'new', x: 0, y: 3, w: 12 }], swapped, 12).find(b => b.panel === 'caseList').x, 0);
  // the person's places over each other: the page's own
  assert.equal(L.personal(own, { ...swapped, diagram: { x: 4, y: 0, w: 5, h: 3 } }, 12).find(b => b.panel === 'caseList').x, 0);
});

test('a split group\'s blocks resized: two neighbours share their room, each at least 60 wide; kept as weights (B49, B50)', () => {
  assert.deepEqual(L.shareRoom([300, 300, 300], 0, 100), [400, 200, 300]);
  assert.deepEqual(L.shareRoom([300, 300], 0, 1000), [540, 60], 'the neighbour keeps 60');
  assert.deepEqual(L.shareRoom([300, 300], 0, -1000), [60, 540]);
  assert.deepEqual(L.weights([400, 200, 300]), [1.333, 0.667, 1]);
  assert.deepEqual(L.groupSizes([2, 1], [1, 1], 2), [2, 1], 'the person\'s, when they fit');
  assert.deepEqual(L.groupSizes([2, 1, 1], [1, 3], 2), [1, 3], 'else the page\'s');
  assert.equal(L.groupSizes(null, null, 2), null, 'else equal');
});

test('a block split in two: across halves its width; down, a row made for it where it is one row high (B45)', () => {
  let bs = page(); L.split(bs, 0, 'r', 12);
  assert.deepEqual(bs.slice(-1)[0], { panel: '', x: 3, y: 0, w: 2, h: 3 });
  assert.equal(bs[0].w, 3);
  bs = page(); L.split(bs, 0, 'l', 12);
  assert.deepEqual([bs[0].x, bs[0].w], [2, 3]);
  bs = page(); L.split(bs, 0, 'b', 12);
  assert.deepEqual([bs[0].h, bs.slice(-1)[0]], [2, { panel: '', x: 0, y: 2, w: 5 }]);
  // one row high, down: a row made under it; what is below moves down, what spans that row grows
  bs = page(); L.split(bs, 1, 'b', 12);
  assert.deepEqual(bs.slice(-1)[0], { panel: '', x: 5, y: 1, w: 7 });
  assert.equal(bs[2].y, 2, 'the tabs below moved down');
  assert.equal(bs[0].h, 4, 'the list beside it grew');
  assert.equal(L.wrong(bs, 12), '');
});

test('a panel is on a page once: put somewhere, it leaves where it was; an emptied tab or block goes (B26, B42)', () => {
  const bs = page();
  bs.push({ panel: L.HERE, x: 0, y: 3, w: 12 });
  L.putHere(bs, 'items');
  assert.deepEqual(bs[2], { panel: 'timeline', x: 5, y: 1, w: 7, h: 2 }, 'its old block keeps its other tab');
  assert.equal(bs[3].panel, 'items');
  const g = [{ panels: [{ panels: ['report', 'history'] }], x: 0, y: 0, w: 12 }];
  L.takeOut(g, 'report');
  assert.deepEqual(g[0], { panel: 'history', x: 0, y: 0, w: 12 }, 'a split group left with one block is that block');
  L.takeOut(g, 'history');
  assert.equal(g.length, 0, 'an emptied block goes');
});

test('a new block as wide as the free cells to its right (B26)', () => {
  const bs = page();
  assert.equal(L.freeWidth(bs, 0, 3, 12), 12);
  assert.equal(L.freeWidth([...bs, { panel: 'x', x: 8, y: 3, w: 4 }], 2, 3, 12), 6);
});

test('a block moved where it does not fit is fitted to the space under the pointer, up to its own size (B44)', () => {
  const others = page().slice(1);
  assert.ok(!L.fits({ x: 4, y: 0, w: 5, h: 3 }, others, 12));
  assert.deepEqual(L.fitToSpace({ w: 5, h: 3 }, others, 2, 0, 12), { x: 0, y: 0, w: 5, h: 3 });
  assert.deepEqual(L.fitToSpace({ w: 5, h: 3 }, [...others, { panel: 'x', x: 0, y: 1, w: 5 }], 2, 0, 12), { x: 0, y: 0, w: 5, h: 1 });
  assert.equal(L.fitToSpace({ w: 5, h: 3 }, others, 6, 0, 12), null, 'not free there');
});

test('a block dropped onto another: what is inside them changes places; onto an empty container: it is filled (B23, B42, B50)', () => {
  let bs = page(); L.swapInside(bs, 0, 2);
  assert.deepEqual(bs[0], { x: 0, y: 0, w: 5, h: 3, panels: ['timeline', 'items'] });
  assert.deepEqual(bs[2], { x: 5, y: 1, w: 7, h: 2, panel: 'caseList' });
  bs = [...page(), { panel: '', x: 0, y: 3, w: 12, controls: { bar: false } }];
  L.fillContainer(bs, 1, 3);
  assert.equal(bs.length, 3, 'its own place left');
  assert.deepEqual(bs[2], { x: 0, y: 3, w: 12, panel: 'diagram' });
  bs = page(); L.moveTo(bs, 1, { x: 5, y: 0, w: 7, h: 1 });
  assert.ok(!('h' in bs[1]), 'one row high said by leaving h out');
});

test('a change is made on a copy and kept only when the page stays whole; undo and redo (B48)', () => {
  const blocks = page(), h = { undo: [], redo: [] };
  const bad = L.tryChange(blocks, bs => { bs[0].w = 9; }, 12, n => n);
  assert.match(bad.bad, /caseList would be over/);
  assert.equal(blocks[0].w, 5, 'the blocks as they were');
  const ok = L.tryChange(blocks, bs => L.split(bs, 0, 'r', 12), 12);
  assert.equal(ok.bad, '');
  L.record(h, blocks);
  const back = L.step(h, ok.next, true);
  assert.deepEqual(back, blocks);
  assert.deepEqual(L.step(h, back, false), ok.next, 'redone');
  assert.equal(L.step({ undo: [], redo: [] }, blocks, true), null, 'nothing to undo');
});

test('a panel its page file turns off (panels: { name: false }) is taken out of its block; a block left empty goes', () => {
  const p = { blocks: page(), panels: { timeline: false, caseList: false, diagram: { tools: [] } } };
  assert.deepEqual(L.withoutPanelsOff(p).blocks, [{ panel: 'diagram', x: 5, y: 0, w: 7 }, { panel: 'items', x: 5, y: 1, w: 7, h: 2 }]);
  assert.equal(p.blocks.length, 3, 'the page itself is not changed');
  const none = { blocks: page() };
  assert.equal(L.withoutPanelsOff(none), none, 'nothing off: the page as it is');
});
