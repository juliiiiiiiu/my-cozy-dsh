// Measurement fixture, not a renderer. The host supplies viewport-space rectangles;
// the unmodified release decides ownership, visibility, and decoration coordinates.
// No served app, browser, profile, layout engine, or real ResizeObserver is involved.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { JSDOM } from 'jsdom';
import { shellHtml } from './dsh-shell.js';

const bundle = new Script(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), { filename: 'client.js' });

export function layoutScene(t) {
  const dom = new JSDOM(shellHtml(), {
    url: 'https://layout-fixture.invalid/', runScripts: 'dangerously', pretendToBeVisual: true,
  }); // only the repository shell's inline script runs; no resource loading
  const { window } = dom;
  // Establish a deterministic baseline. Snow-specific tests choose Christmas
  // before mounting; the browser matrix exercises both on every calendar day.
  window.localStorage.setItem('my-cozy-dsh:room-scene', 'classic');
  const doc = window.document, $ = selector => doc.querySelector(selector);
  let dispose, poll, deliver, now = 1000;
  const watched = new Set();
  t.after(() => { try { dispose?.(); } finally { window.close(); } });
  window.performance.now = () => now;
  window.setInterval = cb => { poll = cb; return 1; };
  window.clearInterval = () => { poll = undefined; };
  window.ResizeObserver = class {
    constructor(callback) { deliver = callback; }
    observe(node) { watched.add(node); }
    disconnect() { watched.clear(); }
  };

  const frame = $('._frame_app'), side = $('._sidebarCol_app'), center = $('._centerCol_app');
  const track = $('[data-rightbar-col]'), main = $('#main');
  const card = () => main.querySelector(':scope > ._root_conv [data-composer-card]'); // active fixture view, not the release's discovery selector
  function measure(node, left, top, width, height) {
    assert.ok(node && [left, top, width, height].every(Number.isFinite) && width >= 0 && height >= 0,
      'fixture measurement must name a node and a non-negative size');
    node.getBoundingClientRect = () => new window.DOMRect(left, top, width, height);
  }
  function viewport(w, h) {
    window.innerWidth = w; window.innerHeight = h;
    measure(frame, 0, 0, w, h);
  }
  function centerBox(left, top, width, height) {
    measure(center, left, top, width, height);
    measure(main, left, top, width, height);
    const header = main.querySelector('header');
    if (header) measure(header, left, top, width, 48);
  }
  viewport(1600, 900);
  measure(side, 16, 16, 224, 868); // sidebar ends at 240; center starts at 264, not 240
  centerBox(264, 16, 1320, 868);
  measure(track, 1600, 0, 0, 900);
  measure(card(), 600, 720, 600, 132);
  // jsdom does not resolve the theme's var()-based border shorthand to px. Give
  // the measured columns explicit borders; the release must mirror THESE boxes.
  for (const [node, border] of [[side, 2], [center, 4]]) {
    node.style.setProperty('border', `${border}px solid rgb(40, 60, 20)`, 'important');
  }
  return {
    window, doc, $, frame, side, center, track, main, card, measure, viewport, centerBox, watched,
    mode: name => doc.body.getAttribute(`data-dsh-${name}`),
    poll: () => { assert.ok(poll, 'mounted interval callback'); poll(); },
    advance: ms => { now += ms; },
    resize: () => window.dispatchEvent(new window.Event('resize')),
    resized(node) { // deliver only to a node the release actually registered
      assert.ok(watched.has(node), 'release must observe this measurement source');
      deliver([{ target: node, contentRect: node.getBoundingClientRect() }]);
    },
    mount() {
      let plugin;
      window.__ModuleLoader__ = { load(def) { plugin = def; } };
      bundle.runInContext(dom.getInternalVMContext());
      assert.equal(plugin?.id, 'my-cozy-dsh');
      plugin.factory().apply({ effect(fn) { dispose = fn(); } });
      assert.equal(typeof dispose, 'function', 'mounted via the real effect entry point');
    },
  };
}

export function px(value) {
  assert.match(value, /^-?\d+(?:\.\d+)?px$/, `expected a finite layout coordinate; got ${value}`);
  return parseFloat(value);
}

// Read coordinates WRITTEN by the client, not stubbed decoration measurements.
export function headBox(s) {
  const node = s.$('.dsh-cathead-btn'), css = s.window.getComputedStyle(node);
  const x = px(node.style.left), y = px(node.style.top);
  return { left: x, top: y, right: x + px(css.width), bottom: y + px(css.height) };
}

export function groups(s, left, right, context) {
  for (const [name, shown] of Object.entries({ rug: left, chair: left, westie: left, drawer: right, bowl: right })) {
    const node = s.$(`.dsh-pets-${name}`);
    assert.equal(s.window.getComputedStyle(node).display !== 'none', shown, `${context}: ${name}`);
  }
}
