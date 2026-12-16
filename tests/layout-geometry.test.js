// Node/jsdom calculation + structure regressions for 441641d. Only host input
// measurements are supplied; these are not CSS layout / pointer-drag measurements.
import assert from 'node:assert/strict';
import test from 'node:test';
import { groups, headBox, layoutScene, px } from './layout-geometry.fixture.js';

function assertClip(s, visibleRight) {
  const c = s.center.getBoundingClientRect();
  const clip = s.$('.dsh-pets').style.clipPath.match(/^inset\((.+)\)$/);
  assert.ok(clip, 'pets have a viewport-relative clip');
  const [t, r, b, l] = clip[1].split(/\s+/).map(px);
  assert.deepEqual([l, t, s.window.innerWidth - r, s.window.innerHeight - b],
    [c.left, c.top, Math.floor(visibleRight), c.bottom], 'mask covers only the exposed middle pane');
}
function assertHead(s, visibleRight = s.card().getBoundingClientRect().right) {
  const card = s.card().getBoundingClientRect(), head = headBox(s);
  assert.equal(s.mode('pets'), '1');
  assert.equal(head.right, visibleRight - 2, 'head sits inside the exposed card corner');
  assert.equal(head.bottom, card.top + 2, 'head rests on the composer outline');
}
function assertLines(s) {
  const lines = s.$('.dsh-frame-lines');
  assert.equal(lines.parentElement, s.frame);
  assert.deepEqual([...lines.children].map(el => el.dataset.for).sort(), ['center', 'sidebar'], 'no JS copy of the inspector border');
  for (const [role, col] of [['sidebar', s.side], ['center', s.center]]) {
    const line = lines.querySelector(`[data-for="${role}"]`), r = col.getBoundingClientRect();
    assert.equal(line.style.display, 'block', `${role} stroke actually participates`);
    assert.deepEqual(['left', 'top', 'width', 'height'].map(k => px(line.style[k])), [r.left, r.top, r.width, r.height]);
    assert.equal(line.style.borderTopWidth, s.window.getComputedStyle(col).borderTopWidth);
  }
}
function assertDrawer(s, rightEdge) {
  const drawer = s.$('.dsh-pets-drawer'), bowl = s.$('.dsh-pets-bowl');
  const x = px(drawer.style.left), w = px(drawer.style.width), bx = px(bowl.style.left), bw = px(bowl.style.width);
  assert.ok(x >= s.card().getBoundingClientRect().right && x + w <= rightEdge - 10, 'cabinet fits between the composer and panel, incl. 10px outside margin');
  assert.ok(bx > x && bx + bw < x + w && Math.abs((bx + bw / 2) - (x + w / 2)) < .1, 'bowl centered on the cabinet');
}

test('two-column pocket grid: 89/90/91 × 79/80/81 with independent disappearance and restoration', t => {
  const s = layoutScene(t);
  s.mount(); s.$('.dsh-cat-btn').click();
  // The 24px gap between the sidebar and center is NOT usable pocket space.
  // Insets from the composer are 18px left, 14px right before the published 90/80 tests.
  const c = s.center.getBoundingClientRect();
  for (const left of [91, 89, 90]) for (const right of [81, 79, 80]) {
    const x = c.left + 18 + left, end = c.right - 14 - right;
    s.measure(s.card(), x, 722, end - x, 128);
    s.resized(s.card());
    groups(s, left >= 90, right >= 80, `two-column ${left}/${right}`);
    assertHead(s); assertClip(s, c.right);
    if (left >= 90) {
      for (const name of ['chair', 'westie', 'rug']) {
        assert.ok(s.window.innerWidth - px(s.$(`.dsh-pets-${name}`).style.right) <= x,
          `${name} stays left of the input card`);
      }
    }
  }
});

test('direct legacy track: 39/40/41px, explicit collapse wins; moving strokes resume only at 100ms', t => {
  const s = layoutScene(t);
  s.track.removeAttribute('data-rightbar-col'); // older class-only shell, no native panel markers
  s.mount();
  assert.equal(s.track.dataset.dshCol, 'rightbar');
  for (const [w, open] of [[39, false], [40, false], [41, true], [40, false]]) {
    s.measure(s.track, 1600 - w, 0, w, 900);
    s.resized(s.track);
    assert.equal(s.mode('rightpanel'), open ? '1' : '0');
    groups(s, !open, true, `legacy ${w}`);
  }
  s.measure(s.track, 1260, 16, 324, 868);
  s.centerBox(264, 16, 972, 868); s.measure(s.card(), 474, 738, 528, 110);
  s.frame.setAttribute('data-rightbar-collapsed', ''); s.resized(s.track);
  assert.equal(s.mode('rightpanel'), '0', 'wide stale track cannot reopen a collapsed legacy inspector');
  s.frame.removeAttribute('data-rightbar-collapsed'); s.poll();
  assert.equal(s.mode('rightpanel'), '1'); groups(s, false, true, 'legacy restored');
  assertHead(s); assertDrawer(s, 1236); assertClip(s, 1236); assertLines(s);

  const lines = s.$('.dsh-frame-lines');
  for (const flag of ['data-dragging', 'data-animating']) {
    s.frame.setAttribute(flag, ''); s.poll(); assert.equal(lines.style.display, 'none');
    s.frame.removeAttribute(flag); s.poll(); assert.notEqual(lines.style.display, 'none');
  }
  s.resize(); assert.equal(lines.style.display, 'none');
  s.advance(99); s.centerBox(284, 16, 952, 868); s.poll(); assert.equal(lines.style.display, 'none');
  s.advance(1); s.poll(); assert.notEqual(lines.style.display, 'none'); assertLines(s);
  s.advance(1); s.poll(); assert.notEqual(lines.style.display, 'none');
});

test('nested native push wins over a zero track, tracks the live panel/card, and rejects hidden owners on replacement', t => {
  const s = layoutScene(t);
  // An inspector main, hidden retained fullscreen panel and composer BEFORE the
  // real chat are traps for document-wide first-match collapse/position logic.
  s.frame.insertBefore(s.track, s.center);
  s.track.className = 'track'; // attribute-only variant
  s.track.innerHTML = `<div hidden data-sidebar-right-session="retained"><div data-sidebar-right-panel="fullscreen" data-sidebar-right-open></div></div>
    <div data-sidebar-right-session="active"><div data-sidebar-right-panel="push" id="live"><div class="_mainPanel_files"><div data-composer-card id="other"></div></div></div></div>`;
  const old = s.card(), live = s.$('#live'), other = s.$('#other');
  s.main.insertAdjacentHTML('afterbegin', '<div hidden><div data-conversation-content data-content-phase="hero"><div data-composer-card id="parked"></div></div></div>');
  s.measure(other, 1060, 700, 432, 100); s.measure(s.$('#parked'), 480, 390, 530, 88);
  s.measure(s.track, 1000, 16, 584, 868); // modern but CLOSED; width fallback would lie
  s.mount();
  assert.equal(s.main.hasAttribute('data-dsh-main'), true); assert.equal(s.$('._mainPanel_files').hasAttribute('data-dsh-main'), false);
  assert.equal(s.mode('rightpanel'), '0'); assert.equal(s.mode('rightfullscreen'), '0');
  s.$('.dsh-cat-btn').click(); assertHead(s);
  assert.ok(s.watched.has(old) && !s.watched.has(other) && !s.watched.has(s.$('#parked')) && !s.watched.has(live));

  s.measure(s.track, 1600, 0, 0, 900); s.measure(live, 1200.75, 16, 383.25, 868);
  live.setAttribute('data-sidebar-right-open', ''); s.measure(old, 450, 740, 540, 98); s.poll();
  assert.equal(s.mode('rightpanel'), '1'); assert.equal(s.mode('rightfullscreen'), '0');
  groups(s, false, true, 'open on zero-width track'); assertDrawer(s, 1200.75); assertClip(s, 1200.75); assertHead(s);
  assert.ok(s.watched.has(live));
  // A real resize notification, not the 350ms fallback, must follow this panel.
  s.measure(live, 1084.75, 16, 499.25, 868); s.resized(live);
  groups(s, false, false, 'shrinking right gap'); assertClip(s, 1084.75); assertHead(s);
  // At minimum scale the drawer is 116px. The nested push budget includes
  // 4px of additional clearance, independent of the old 80px legacy gate.
  const edge = 1084.75;
  for (const [pocket, fits] of [[119, false], [120, true], [121, true], [119, false]]) {
    const right = edge - 14 - pocket;
    s.measure(old, 384, 710, right - 384, 134); s.resized(old);
    groups(s, false, fits, `push pocket ${pocket}`); assertHead(s); assertClip(s, edge);
    if (fits) assertDrawer(s, edge);
  }
  const replacement = old.cloneNode(false); old.replaceWith(replacement);
  s.measure(replacement, 505, 695, 450, 147); s.poll();
  assert.ok(s.watched.has(replacement) && !s.watched.has(old)); assertHead(s);
  for (const [overlap, show] of [[1, true], [2, true], [3, false], [1, true]]) {
    s.measure(replacement, 480, 725, edge + overlap - 480, 110); s.resized(replacement);
    assert.equal(s.mode('pets'), show ? '1' : '0', `${overlap}px of the composer corner under the inspector`);
    if (show) assertHead(s, edge);
  }
  live.setAttribute('data-sidebar-right-panel', 'fullscreen'); s.poll();
  assert.equal(s.mode('rightfullscreen'), '1'); assert.equal(s.mode('pets'), '0');
  assert.equal(s.$('.dsh-frame-lines').style.display, 'none');
  live.removeAttribute('data-sidebar-right-open'); s.poll();
  assert.equal(s.mode('rightfullscreen'), '0'); assert.equal(s.mode('rightpanel'), '0');
  assert.ok(!s.watched.has(live)); groups(s, true, true, 'closed over a placeholder'); assertHead(s); assertLines(s);
});

test('native widths are inputs: changing ONLY the measured card resizes art, keeps proportions, and restores anchors', t => {
  const s = layoutScene(t), card = s.card(), flow = s.$('[data-chat-flow]');
  const savedKey = 'dsh.conversation.contentWidth';
  s.window.localStorage.setItem(savedKey, '760'); // isolated fixture storage, never a user preference
  s.mount();
  const names = ['.dsh-pets-chair', '.dsh-pets-westie', '.dsh-pets-drawer', '.dsh-pets-bowl', '.dsh-cat-btn'];
  function sample(width) {
    const center = s.center.getBoundingClientRect();
    const x = center.left + (center.width - width) / 2;
    s.main.style.setProperty('--dsh-chat-user-width', `${width}px`);
    s.measure(card, x, 724, width, 110); s.measure(flow, x, 94, width, 560);
    s.resized(card);
    assertHead(s); assert.equal(s.window.innerWidth - px(s.$('.dsh-cat-btn').style.right), x + width - 16);
    assert.equal(s.main.style.getPropertyValue('--dsh-chat-user-width'), `${width}px`);
    assert.ok([card, flow].every(el => !el.style.width && !el.style.maxWidth), 'theme does not set widths on the measured conversation or input');
    assert.equal(s.window.localStorage.getItem(savedKey), '760', 'theme never takes ownership of the saved width');
    return names.map(name => { const { style } = s.$(name); return [px(style.width), px(style.height)]; });
  }
  const loose = sample(560), tight = sample(1000);
  for (let i = 0; i < names.length; i++) {
    assert.ok(tight[i][0] < loose[i][0] && tight[i][1] < loose[i][1], `both axes shrink: ${names[i]}`);
    assert.ok(Math.abs(tight[i][1] / tight[i][0] - loose[i][1] / loose[i][0]) < .003, `preserve proportions: ${names[i]}`);
  }
  assert.deepEqual(sample(560), loose, 'reversing native width restores every measured decoration');
});
