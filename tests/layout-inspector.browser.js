// Offline Chromium only. The grid/resizer belong to the synthetic shell; the client
// under test owns the stroke and pets. No running DSH, personal profile or screenshots.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shellHtml } from './dsh-shell.js';
import { frames, launchLayoutEngine } from './layout-surfaces.fixture.js';

const fixtureURL = 'https://inspector-fixture.invalid/'; // fulfilled in memory, never fetched
const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const near = (actual, expected, why) => assert.ok(Math.abs(actual - expected) <= 1,
  `${why}: got ${actual}, expected ${expected} ± 1 CSS px`);

// Supply ordinary host geometry only. No .dsh-* rules, pseudo-element fixes,
// pet coordinates, fake rectangles, injected hit-testing rules or forced clicks.
function installInspector() {
  const track = document.querySelector('[data-rightbar-col]'), center = document.querySelector('._centerCol_app');
  center.before(track); // the second composer deliberately precedes the middle one in DOM order
  const sheet = document.createElement('style');
  sheet.textContent = `
    ._sidebarCol_app {grid-area:1/1} ._centerCol_app {grid-area:1/2}
    ._rightbarCol_app {grid-area:1/3;position:relative;--dsh-sidebar-width:var(--dsh-right)}
    #main [data-composer-card] {box-sizing:border-box;width:min(66%,760px);margin-inline:auto}
    #fixture-panel {position:absolute;inset-block:0;right:0;width:var(--dsh-sidebar-width);background:white}
    #fixture-panel:not([data-sidebar-right-open]) {visibility:hidden}
    #fixture-panel[data-sidebar-right-panel="fullscreen"] {position:fixed;inset:0;width:auto;z-index:50;outline:1px solid #314253;outline-offset:-1px}
    #edge-action {position:absolute;right:0;top:96px;width:80px;height:36px;margin:0}
    #inspector-input {position:absolute;bottom:40px;left:8px;width:62%;height:54px}`;
  document.head.append(sheet);
  const panel = document.createElement('aside'); panel.id = 'fixture-panel';
  panel.innerHTML = '<button type="button" id="edge-action">Inspect</button><div data-composer-card id="inspector-input">Inspector input</div>';
  panel.append(document.querySelector('#files-body')); track.append(panel);
  let clicks = 0; panel.querySelector('button').onclick = () => clicks++;
  window.inspectorProbe = {
    clicks: () => clicks,
    mode(mode, width = 0) {
      panel.setAttribute('data-sidebar-right-panel', mode === 'full' ? 'fullscreen' : 'push');
      panel.toggleAttribute('data-sidebar-right-open', mode !== 'closed');
      window.__setTracks(240, width);
    },
  };
  window.inspectorProbe.mode('closed');
  localStorage.setItem('my-cozy-dsh:star-invite:v2', JSON.stringify({ dismissals: 2 }));
}

function sample() {
  const q = s => document.querySelector(s), panel = q('#fixture-panel'), track = q('[data-rightbar-col]');
  const rect = el => { const {left, top, right, bottom, width, height} = el.getBoundingClientRect(); return {left, top, right, bottom, width, height}; };
  function stroke(el, pseudo) {
    const css = getComputedStyle(el, pseudo || null);
    const ink = color => !/^(?:transparent|rgba\([^)]*,\s*0\))$/.test(color);
    const visible = css.display !== 'none' && css.visibility !== 'hidden' && Number(css.opacity) > 0 &&
      (!pseudo || !['none', 'normal'].includes(css.content));
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map(side => {
      const name = `border${side}`;
      return Number.parseFloat(css[name + 'Width']) > 0 && !['none', 'hidden'].includes(css[name + 'Style']) && ink(css[name + 'Color']);
    });
    const outline = parseFloat(css.outlineWidth) > 0 && !['none', 'hidden'].includes(css.outlineStyle) && ink(css.outlineColor);
    // A zero-offset, zero-blur spread paints another ring; an ordinary soft drop shadow is not a second frame.
    const rings = (css.boxShadow.match(/(?:[^,()]|\([^)]*\))+/g) || []).filter(shadow => {
      const color = shadow.match(/rgba?\([^)]*\)/)?.[0], lengths = [...shadow.matchAll(/(-?[\d.]+)px/g)].map(m => Number(m[1]));
      return (!color || ink(color)) && lengths.length === 4 && lengths.slice(0,3).every(n => n === 0) && lengths[3] > 0;
    });
    const marks = visible ? [...(sides.some(Boolean) ? ['border'] : []), ...(outline ? ['outline'] : []), ...rings.map(() => 'ring')] : [];
    return {marks, sides, border: parseFloat(css.borderRightWidth), position: css.position,
      inset: [css.top, css.right, css.bottom, css.left], pointer: css.pointerEvents};
  }
  const layers = [];
  for (const [name, el] of [['track', track], ['panel', panel]]) for (const pseudo of ['', '::before', '::after']) {
    for (const mark of stroke(el, pseudo).marks) layers.push(name + pseudo + ':' + mark);
  }
  const pseudo = ['::before','::after'].find(p => layers.includes('panel' + p + ':border'));
  const card = q('#main [data-composer-card]'), head = q('.dsh-cathead-btn');
  return {layers, pseudo, stroke: pseudo && stroke(panel, pseudo), panel: rect(panel), center: rect(q('._centerCol_app')),
    card: rect(card), head: head && rect(head), decoy: rect(q('#inspector-input')),
    dog: !!q('.dsh-pets-westie')?.getClientRects().length,
    lines: [...document.querySelectorAll('.dsh-frame-line')].map(el => el.dataset.for).sort()};
}

// Standard DOMRect is unavailable on a pseudo-element. Inspect ONLY the Page just
// launched for this test, not a remote browser: Chromium returns the actual quad,
// including transforms. A correct-looking inset on a displaced pseudo must not pass.
async function pseudoQuad(session, pseudo) {
  const {root} = await session.send('DOM.getDocument', {depth: 0});
  const {nodeId} = await session.send('DOM.querySelector', {nodeId: root.nodeId, selector: '#fixture-panel'});
  const {node} = await session.send('DOM.describeNode', {nodeId, depth: 1});
  const layer = node.pseudoElements?.find(n => n.pseudoType === pseudo.slice(2));
  assert.ok(layer, 'Chromium generated the open inspector pseudo-element');
  const {model} = await session.send('DOM.getBoxModel', {backendNodeId: layer.backendNodeId});
  return model.border;
}

async function settle(page, mode, dragging = false) {
  await page.waitForFunction(({mode, dragging}) => {
    const b = document.body.dataset, lines = document.querySelector('.dsh-frame-lines');
    return b.dshRightpanel === (mode === 'closed' ? '0' : '1') && b.dshRightfullscreen === (mode === 'full' ? '1' : '0') &&
      b.dshPets === (mode === 'full' ? '0' : '1') && !!lines && (getComputedStyle(lines).display === 'none') === (mode === 'full' || dragging);
  }, {mode, dragging});
  await frames(page);
}

function headAtMiddle(m, label) {
  assert.ok(m.head.width > 0 && m.head.height > 0 && m.card.width > 0, `${label}: actual middle input and cat head are visible`);
  near(m.head.right, Math.min(m.card.right, m.center.right, label === 'closed' ? Infinity : m.panel.left) - 2, `${label}: head at exposed middle card edge`);
  near(m.head.bottom, m.card.top + 2, `${label}: head rests on the live card`);
}

async function measurePush(page, session, label) {
  const m = await page.evaluate(sample), p = m.panel;
  assert.deepEqual(m.lines, ['center', 'sidebar'], `${label}: no detached duplicate right mirror`);
  assert.ok(m.pseudo && m.layers.length === 1, `${label}: exactly one panel-owned stroke, found ${m.layers}`);
  assert.ok(m.stroke.sides.every(Boolean) && m.stroke.border > 0 && p.width > 0 && p.height > 0, `${label}: four visible stroke sides`);
  assert.equal(m.stroke.pointer, 'none');
  // Either generated side and equivalent inset/size rules are fine when the box follows the panel.
  const placement = `${m.pseudo} ${m.stroke.position}, inset ${m.stroke.inset.join(' ')}`;
  const quad = await pseudoQuad(session,m.pseudo), corners = [p.left,p.top,p.right,p.top,p.right,p.bottom,p.left,p.bottom];
  assert.equal(quad.length,corners.length);
  quad.forEach((v,i) => near(v,corners[i],`${label}: actual pseudo border quad [${i}] (${placement})`));
  headAtMiddle(m, label); assert.ok(Math.abs(m.head.right - m.decoy.right) > 30, 'not following the inspector input');
  assert.equal(m.dog, false, 'dog yields even in a wide three-column shell');
  return m;
}

async function clickUnderStroke(page, m) {
  const point = await page.locator('#edge-action').evaluate((el, {right, width}) => {
    const r = el.getBoundingClientRect(), x = right - width / 2, y = r.top + r.height / 2;
    return {x, y, hit: el.contains(document.elementFromPoint(x, y))};
  }, {right: m.panel.right, width: m.stroke.border});
  assert.ok(point.hit, 'native edge action wins the exact point under the right-hand stroke');
  const count = () => page.evaluate(() => window.inspectorProbe.clicks());
  const before = await count(); await page.mouse.click(point.x, point.y); assert.equal(await count(), before + 1);
}

test('offline Chromium: push outline moves with its own panel; drag, fullscreen and return preserve the middle input', {timeout: 45_000}, async t => {
  const browser = await launchLayoutEngine(); let context;
  t.after(async () => { try { await context?.close(); } finally { await browser.close(); } });
  context = await browser.newContext({offline: true, serviceWorkers: 'block', acceptDownloads: false, reducedMotion: 'reduce', viewport: {width:1600,height:900}, deviceScaleFactor: 1});
  const errors = [];
  await context.route('**/*', async r => {
    if (r.request().url() === fixtureURL) return r.fulfill({contentType:'text/html', body: shellHtml(), headers:{'content-security-policy':"default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'"}});
    errors.push(`unexpected request: ${new URL(r.request().url()).protocol}`); return r.abort();
  });
  const page = await context.newPage(); page.setDefaultTimeout(4500); page.on('pageerror', e => errors.push(e.message));
  await page.goto(fixtureURL); await page.evaluate(installInspector);
  const mode = (name, width) => page.evaluate(([n,w]) => window.inspectorProbe.mode(n,w),[name,width]);
  await mode('push',336); assert.deepEqual((await page.evaluate(sample)).layers, [], 'the bare synthetic host supplies no push stroke');
  await mode('full',336); const nativeFullLayers = (await page.evaluate(sample)).layers;
  assert.deepEqual(nativeFullLayers, ['panel:outline'], 'the host-owned fullscreen outline is a legal exception');
  await mode('closed',0);
  await page.evaluate(() => { window.__ModuleLoader__ = {load(def){window.probePlugin = def;}}; });
  await page.addScriptTag({content:client}); await page.evaluate(() => window.probePlugin.factory().apply({effect(init){window.probeDispose = init();}}));
  const session = await context.newCDPSession(page);
  try {
    await settle(page,'closed'); await page.locator('.dsh-cat-btn').click();
    const initial = await page.evaluate(sample); headAtMiddle(initial,'closed'); assert.ok(initial.dog); assert.deepEqual(initial.layers, []);
    await mode('push',336); await settle(page,'push'); const opened = await measurePush(page,session,'open'); await clickUnderStroke(page,opened);
    // A bad overlay can still have exactly one border, zero inset, and pointer-events:none.
    // A controlled, page-only displacement must fail on geometry, then leave the release unmodified.
    const displaced = await page.addStyleTag({content:`#fixture-panel${opened.pseudo}{transform:translateX(17px)!important}`});
    try { await assert.rejects(() => measurePush(page,session,'shifted control'), /actual pseudo border quad/); }
    finally { await displaced.evaluate(el => el.remove()); }
    await measurePush(page,session,'after control removed');
    const handle = await page.locator('[data-side="rightbar"]').boundingBox(); assert.ok(handle);
    const hx = handle.x + handle.width / 2, hy = handle.y + handle.height / 2;
    await page.mouse.move(hx,hy); await page.mouse.down();
    for (const delta of [72,152]) {
      await page.mouse.move(hx-delta,hy,{steps:4}); await settle(page,'push',true);
      const moved = await measurePush(page,session,`drag ${delta}`);
      near(moved.panel.left,opened.panel.left-delta,'pointer moved the actual panel edge, not only a marker');
      near(moved.panel.width,opened.panel.width+delta,'the native grid allocated the new width');
      assert.ok(moved.card.right < opened.card.right-10, 'middle input responds to shrinking center');
    }
    await page.mouse.up(); await settle(page,'push'); const stopped = await measurePush(page,session,'drag end'); await clickUnderStroke(page,stopped);
    await mode('full',488); await settle(page,'full'); const full = await page.evaluate(sample);
    assert.deepEqual(full.layers,nativeFullLayers,'fullscreen keeps exactly the host-owned outline'); assert.deepEqual(full.lines,['center','sidebar']); assert.equal(full.head.width,0);
    near(full.panel.width,1600,'exclusive inspector fills viewport'); near(full.panel.height,900,'fullscreen height');
    await mode('closed',0); await settle(page,'closed'); const back = await page.evaluate(sample);
    assert.deepEqual(back.layers, []); assert.deepEqual(back.lines,initial.lines); assert.ok(back.dog); headAtMiddle(back,'closed');
    near(back.card.right,initial.card.right,'restored middle input'); near(back.head.right,initial.head.right,'restored own cat anchor');
    assert.deepEqual(errors,[],'no page errors or network access');
    t.diagnostic(`Offline Chromium ${browser.version()}: host push width ${opened.panel.width}→${stopped.panel.width} CSS px; two real edge clicks, fullscreen and return.`);
  } finally { await session.detach(); await page.evaluate(() => window.probeDispose?.()); }
});
