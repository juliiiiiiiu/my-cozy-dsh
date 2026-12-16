// State and geometry for the same real release entry point. Host and obstacle
// measurements are explicit inputs — no simulated painting or physical clicks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { headBox, layoutScene, px } from './layout-geometry.fixture.js';

function assertRestingHead(s) {
  const card = s.card().getBoundingClientRect(), h = headBox(s);
  assert.equal(s.mode('cat'), 'collapsed');
  assert.deepEqual([h.right, h.bottom], [card.right - 2, card.top + 2]);
}

test('dock occupancy is scoped to the chat, visible, and larger than 4px on both axes; manual intent survives', t => {
  const s = layoutScene(t);
  const dock = s.doc.createElement('div'), item = s.doc.createElement('button');
  dock.dataset.slot = 'conversation.input.dock'; dock.append(item);
  s.card().parentElement.prepend(dock);
  const otherDock = dock.cloneNode(true); s.track.prepend(otherDock); s.frame.insertBefore(s.track, s.center);
  s.measure(otherDock.firstElementChild, 1280, 630, 180, 70); // not in the owner's main
  s.mount();
  for (const [w, h, collapsed] of [[3, 60, false], [4, 60, false], [5, 60, true], [60, 3, false], [60, 4, false], [60, 5, true]]) {
    s.measure(item, 660, 680, w, h); s.poll();
    assert.equal(s.mode('cat'), collapsed ? 'collapsed' : 'expanded', `${w}×${h} in the main dock`);
    if (collapsed) assertRestingHead(s);
  }
  for (const [key, hidden] of [['display', 'none'], ['visibility', 'hidden'], ['opacity', '0']]) {
    item.style[key] = hidden; s.poll(); assert.equal(s.mode('cat'), 'expanded', `ignore ${key}:${hidden}`);
    item.style[key] = ''; s.poll(); assertRestingHead(s);
  }
  s.$('.dsh-cathead-btn').click(); assertRestingHead(s); // cannot unfold over the host's UI
  assert.equal(s.mode('cat-tip'), '1');
  s.measure(s.card(), 534, 684, 580, 168); s.resized(s.card()); assertRestingHead(s);
  item.remove(); s.poll(); assert.equal(s.mode('cat'), 'expanded', 'auto-only collapse reverses');
  s.$('.dsh-cat-btn').click(); assertRestingHead(s);
  dock.append(item); s.poll(); item.remove(); s.poll(); assertRestingHead(s);
  s.$('.dsh-cathead-btn').click(); assert.equal(s.mode('cat'), 'expanded', 'manual collapse requires manual restore');
});

test('retained chats cannot steal the dock, body tag or width observer from the visible composer', t => {
  const s = layoutScene(t), current = s.card().closest('[data-conversation-content]');
  const dock = s.doc.createElement('div'), task = s.doc.createElement('button');
  dock.dataset.slot = 'conversation.input.dock';
  s.card().before(dock);
  const retained = current.cloneNode(true); retained.hidden = true; s.main.prepend(retained);
  s.measure(task, 660, 680, 220, 36); s.mount();
  assert.equal(s.mode('cat'), 'expanded');
  dock.append(task); s.poll(); assertRestingHead(s);
  assert.ok(current.hasAttribute('data-dsh-chat-body') && !retained.hasAttribute('data-dsh-chat-body'));
  assert.ok(s.watched.has(current) && !s.watched.has(retained));
  task.remove(); s.poll(); assert.equal(s.mode('cat'), 'expanded');
});

test('docking, usable head width and missing measurements have explicit boundaries, not sticky last-good art', t => {
  const s = layoutScene(t); s.mount();
  const card = s.card(), update = (x, y, w, h) => { s.measure(card, x, y, w, h); s.resized(card); };
  // At viewport height 900: 45% is 405, and the bottom docking band begins at 730.
  for (const [y, bottom, docked] of [[404, 852, false], [405, 852, false], [406, 852, true],
    [640, 729, false], [640, 730, false], [640, 731, true]]) {
    update(500, y, 600, bottom - y);
    assert.equal(s.mode('docked') === '1', docked, `vertical dock: ${y}..${bottom}`);
    assert.equal(s.mode('pets'), docked ? '1' : '0');
  }
  const leftEdge = s.center.getBoundingClientRect().left;
  for (const [visible, show] of [[35, true], [33, false], [34, true]]) {
    update(leftEdge - 10, 720, visible + 10, 128);
    assert.equal(s.mode('pets'), show ? '1' : '0', `${visible}px exposed, for a 32px head plus a 2px border`);
    assert.equal(s.mode('docked'), '1', 'still docked when the visible strip is too narrow for art');
    if (show) assert.ok(headBox(s).left >= leftEdge);
  }
  for (const [w, h] of [[0, 128], [620, 0], [620, 128]]) {
    update(520, 720, w, h); assert.equal(s.mode('pets'), w && h ? '1' : '0');
  }
  card.remove(); s.poll(); assert.equal(s.mode('pets'), '0'); assert.ok(!s.watched.has(card));
});

test('GAP-HEAD-CLIP: usable 32/33/34/35px × 0/1/2/3px inspector overlap, including recovery', t => {
  const s = layoutScene(t), panel = s.doc.createElement('div');
  panel.setAttribute('data-sidebar-right-panel', 'push'); panel.setAttribute('data-sidebar-right-open', ''); s.track.append(panel);
  const left = s.center.getBoundingClientRect().left, observations = [], expected = [];
  s.mount(); s.$('.dsh-cat-btn').click();
  for (const usable of [35, 32, 33, 34]) for (const overlap of [0, 1, 2, 3]) {
    const edge = left + usable;
    s.measure(panel, edge, 16, 1600-edge, 868);
    s.measure(s.card(), left-16, 722, usable+16+overlap, 128); s.resized(s.card());
    const showing = s.mode('pets') === '1';
    observations.push([usable, overlap, showing, !showing || headBox(s).left >= left]);
    expected.push([usable, overlap, usable >= 34 && overlap <= 2, true]);
  }
  panel.remove(); s.measure(s.card(), 520, 722, 600, 128); s.poll();
  assert.equal(s.mode('pets'), '1', 'wide chat still recovers');
  assert.deepEqual(observations, expected, 'only count pixels of the corner exposed in the center');
});

function hero(s, cardTop = 384) {
  s.window.__show('hero');
  s.measure(s.card(), 580, cardTop, 624, 88);
  return s.$('.dsh-home-scene');
}
function floorBox(s, floor) {
  assert.equal(floor.dataset.visible, '1');
  const scale = Number(/^scale\(([^)]+)\)$/.exec(floor.style.transform)?.[1]);
  assert.ok(Number.isFinite(scale) && scale > 0 && scale <= 1);
  const left = px(floor.style.left), top = px(floor.style.top);
  return { left, top, right: left + px(floor.style.width) * scale,
    bottom: top + px(s.window.getComputedStyle(floor).height) * scale };
}

test('hero floor footprint stays under the composer; each obstacle hides only its own group, and overlays release it', t => {
  const s = layoutScene(t), dialog = s.$('#settings');
  // This test isolates unoccluded geometry: physically remove the fixture's
  // resident hidden dialog. A separate issue is that layoutHome counts it.
  dialog.remove(); s.mount(); const floor = hero(s); s.poll();
  const box = floorBox(s, floor), c = s.center.getBoundingClientRect();
  assert.ok(box.left >= c.left + 12 && box.right <= c.right - 12 && box.bottom <= c.bottom - 12);
  assert.ok(box.top >= s.card().getBoundingClientRect().bottom + 18);
  assert.equal(s.mode('pets'), '0'); assert.equal(s.window.getComputedStyle(floor).pointerEvents, 'none');
  const left = [...floor.querySelectorAll('.dsh-home-chair, .dsh-home-dog')];
  const right = [...floor.querySelectorAll('.dsh-home-drawer, .dsh-home-bowl, .dsh-home-cat')];
  for (const el of left) s.measure(el, box.left + 32, box.top + 24, 160, 140);
  for (const el of right) s.measure(el, box.right - 220, box.top + 24, 180, 140);
  const obstacle = s.doc.createElement('button'); s.main.append(obstacle);
  for (const [x, l, r] of [[box.left + 191, true, false], [box.left + 192, false, false],
    [box.left + 193, false, false], [box.right - 205, false, true]]) {
    s.measure(obstacle, x, box.top + 40, 20, 20); s.poll();
    for (const [group, hidden] of [[left, l], [right, r]]) {
      for (const el of group) assert.equal(el.style.visibility === 'hidden', hidden, `obstacle x=${x}`);
    }
  }
  obstacle.remove(); s.doc.body.append(dialog); dialog.hidden = false; s.poll();
  assert.equal(s.mode('modal'), '1'); assert.equal(floor.dataset.visible, '0');
  for (const name of ['.dsh-pets', '.dsh-deco-stage', '.dsh-frame-lines']) {
    assert.equal(s.window.getComputedStyle(s.$(name)).display, 'none', `suppress ${name} under the dialog`);
  }
  dialog.remove(); s.poll(); assert.equal(s.mode('modal'), '0'); assert.deepEqual(floorBox(s, floor), box);
  s.main.setAttribute('data-global-panel', ''); s.poll(); assert.equal(floor.dataset.visible, '0');
  s.main.removeAttribute('data-global-panel'); s.poll(); assert.deepEqual(floorBox(s, floor), box);
  s.doc.body.setAttribute('data-ds-dark-theme', ''); s.poll(); assert.equal(floor.dataset.visible, '0');
  s.doc.body.removeAttribute('data-ds-dark-theme'); s.poll(); assert.deepEqual(floorBox(s, floor), box);
});

test('hero scale floor accepts exactly 300px × 124px usable space, and recovers independently per axis', t => {
  const s = layoutScene(t); s.$('#settings').remove(); s.mount(); const floor = hero(s);
  for (const [w, h, show] of [[301, 125, true], [299, 125, false], [300, 125, true],
    [301, 123, false], [301, 124, true], [300, 124, true]]) {
    s.centerBox(24, 16, w + 24, 868);
    // Card stays contained: min scene scale .4 × the 750×310 design, with
    // 12px panel insets and 18px of clearance beneath the actual input card.
    s.measure(s.card(), 44, 884 - 12 - 18 - h - 88, 260, 88); s.poll();
    assert.equal(floor.dataset.visible, show ? '1' : '0', `${w}×${h} usable`);
    if (show) assert.ok(floorBox(s, floor).top >= s.card().getBoundingClientRect().bottom + 18 - 1e-6);
  }
});

test('GAP-DOCKED-STALE: returning from a docked chat must match a fresh centered hero seat', t => {
  const s = layoutScene(t);
  s.doc.body.setAttribute('data-ds-dark-theme', '');
  const setSeatClass = () => s.card().parentElement.classList.add('_composerSeat_fixture');
  const snapshot = () => ({ docked: s.mode('docked'),
    seatBackground: s.window.getComputedStyle(s.card().parentElement).backgroundImage });
  hero(s); setSeatClass(); s.mount(); const fresh = snapshot();
  assert.equal(fresh.docked, null);
  s.window.__show('chat'); setSeatClass(); s.measure(s.card(), 580, 722, 624, 128); s.poll();
  assert.equal(s.mode('docked'), '1');
  hero(s); setSeatClass(); s.poll(); assert.equal(s.mode('pets'), '0');
  assert.deepEqual(snapshot(), fresh, 'same hero measurements, theme and native seat; no stale dock marker or dock-only dark gradient');
});
