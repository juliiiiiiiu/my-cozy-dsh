// node --test tests/composer-width.browser.js (optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
// Offline regression for Cozy C01/C02/C04. Real release + real pointer capture;
// synthetic host axis based on DSH 0.3.0-rc.2 ConversationWidthControls.tsx,
// ConversationRoot.module.css and InputBar.module.css. Not a React/desktop test.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { join } from 'node:path';
import { shellHtml } from './dsh-shell.js';
import { frames, launchLayoutEngine, mountRelease, variant } from './layout-surfaces.fixture.js';

const url = 'https://cozy-width.invalid/';
const widthKey = 'dsh.conversation.contentWidth';
const roomKey = 'my-cozy-dsh:room-scene';
const draft = '保留这份草稿\n  unsent 文字';
const sides = ['left', 'right'];
const html = shellHtml().replace('<div class="_mainPanel_app" id="main"></div>', '<main class="_mainPanel_app" id="main"></main>');
let browser;
before(async () => {
  assert.equal(variant, 'release');
  browser = await launchLayoutEngine();
  console.log(`Offline Chromium ${browser.version()}, active conversation, 0.3.0-rc.2 width contract`);
});
after(async () => { await browser?.close(); });

// Install after the fixture initializes its own sidebar splitters. No theme selectors,
// mock DOMRects, clicks via script, or CSS overrides on decoration/hit layers.
function installAxis(key) {
  const body = document.querySelector('[data-conversation-content]');
  const port = body.querySelector('[data-conversation-scroll]');
  const card = body.querySelector('[data-composer-card]');
  card.innerHTML = '<textarea id="draft" aria-label="Draft"></textarea>';
  const sheet = document.createElement('style');
  sheet.textContent = `
    @property --dsh-chat-user-width {syntax:'*';inherits:false}
    @property --dsh-conversation-column-width {syntax:'<length>';inherits:false;initial-value:0px}
    @property --dsh-chat-content-width-resolved {syntax:'<length>';inherits:false;initial-value:0px}
    [data-conversation-content] {
      position:relative;flex:1;min-height:0;
      --dsh-chat-content-width-resolved:var(--dsh-chat-user-width,clamp(680px,calc(var(--dsh-conversation-column-width)*.64),880px));
      --dsh-chat-content-width:var(--dsh-chat-content-width-resolved);
      --dsh-composer-card-max-width:calc(var(--dsh-chat-content-width) + 32px);
      --dsh-composer-side-clearance:16px;
      --dsh-chat-end-inset:0px;
    }
    [data-conversation-content][data-reserved] {
      --dsh-chat-end-inset:max(0px,calc(880px - var(--dsh-conversation-viewport-width) + var(--dsh-chat-content-width)));
    }
    [data-conversation-scroll] {margin-right:2px;scrollbar-gutter:stable;padding-inline-end:var(--dsh-chat-end-inset)}
    [data-chat-flow] {width:min(calc(100% - 64px),var(--dsh-chat-content-width));overflow-wrap:anywhere}
    [data-composer-seat] {position:sticky;bottom:0;z-index:9;padding:0 16px 30px;margin-top:auto}
    [data-composer-card] {box-sizing:border-box;margin:auto;width:100%;max-width:var(--dsh-composer-card-max-width);height:116px}
    #draft {width:100%;resize:none}
    [data-width-handle][data-side] {position:absolute;top:0;bottom:0;z-index:0;cursor:col-resize;margin:0}
    [data-width-handle=left][data-side] {
      right:calc(50% + var(--dsh-chat-end-inset)/2 + var(--dsh-chat-content-width)/2 + 24px);
      width:min(10px,calc((100% - var(--dsh-chat-end-inset) - var(--dsh-chat-content-width))/2 - 48px))}
    [data-width-handle=right][data-side] {
      left:calc(50% - var(--dsh-chat-end-inset)/2 + var(--dsh-chat-content-width)/2 + 24px);
      width:min(10px,calc((100% + var(--dsh-chat-end-inset) - var(--dsh-chat-content-width))/2 - 48px))}
    [data-rightbar-col] {position:relative}
    [data-sidebar-right-panel] {position:absolute;inset:0 0 0 auto;--dsh-sidebar-right-panel-width:var(--dsh-right);width:var(--dsh-sidebar-right-panel-width)}
    [data-sidebar-right-panel]:not([data-sidebar-right-open]) {visibility:hidden}
    @media(max-width:740px) {._sidebarCol_app {display:none} ._centerCol_app {grid-column:2} [data-rightbar-col] {grid-column:3}}
  `;
  document.head.append(sheet);
  const panel = document.createElement('aside');
  panel.dataset.sidebarRightPanel = 'push';
  panel.append(document.querySelector('#files-body'));
  document.querySelector('[data-rightbar-col]').append(panel);
  window.setInspector = width => {
    window.__setTracks(innerWidth > 740 ? 240 : 0, width);
    panel.toggleAttribute('data-sidebar-right-open', !!width);
    document.querySelector('[data-side=rightbar]').hidden = !width;
  };
  window.setInspector(0);
  const clamp = n => Math.min(Math.max(n, 640), Math.max(640, body.offsetWidth - 176));
  const start = () => localStorage.getItem(key) === null ? Math.max(680, Math.min(body.offsetWidth * .64, 880)) : clamp(+localStorage.getItem(key));
  const show = n => body.style.setProperty('--dsh-chat-user-width', clamp(n)+'px');
  function publish() {
    body.style.setProperty('--dsh-conversation-column-width', body.offsetWidth+'px');
    body.style.setProperty('--dsh-conversation-viewport-width',port.offsetWidth+'px');
    if (localStorage.getItem(key) === null) body.style.removeProperty('--dsh-chat-user-width');
    else show(start());
  }
  publish();
  new ResizeObserver(publish).observe(body, {box:'border-box'});
  for (const side of ['left','right']) {
    const h = document.createElement('div');
    h.dataset.side = h.dataset.widthHandle = side;
    h.className = '_widthHandle_fixture';
    body.append(h);
    let x, origin, value;
    const advance = e => {
      const scale = parseFloat(getComputedStyle(port).paddingInlineEnd) > 0 ? 1 : 2;
      value += (e.clientX - x) * scale * (side === 'right' ? 1 : -1);
      x = e.clientX;
    };
    h.onpointerdown = e => {
      if (e.button !== 0) return;
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      origin = x = e.clientX; value = start(); h.toggleAttribute('data-dragging',true);
    };
    h.onpointermove = e => {
      if (!h.hasPointerCapture(e.pointerId)) return;
      advance(e); show(value);
    };
    h.onpointerup = e => {
      if (!h.hasPointerCapture(e.pointerId)) return;
      advance(e); h.releasePointerCapture(e.pointerId); h.removeAttribute('data-dragging');
      if (origin !== x) localStorage.setItem(key, String(clamp(value)));
      publish();
    };
  }
}

function sample(key) {
  const q = s => document.querySelector(s), rect = s => q(s).getBoundingClientRect();
  const card = rect('[data-composer-card]'), flow = rect('[data-chat-flow]');
  const stop = rect('[data-composer-seat]').top;
  const body = q('[data-conversation-content]');
  const handles = {};
  for (const side of ['left','right']) {
    const h = q(`[data-width-handle=${side}]`), box = h.getBoundingClientRect();
    const x = box.left + box.width/2, y = Math.floor((box.top + stop)/2);
    const blocked = {};
    // Scan the actual reachable strip, including its edges and the bottom next
    // to the pets. Never count the host's deliberately non-draggable sticky seat.
    if (box.width >= 1) for (const cx of [box.left+.5,x,box.right-.5]) {
      for (let cy = stop-1; cy >= box.top; cy -= 4) {
        const hit = document.elementFromPoint(cx,cy);
        if (hit !== h) {
          const name = hit?.closest('button')?.className || hit?.className || hit?.tagName || 'none';
          blocked[name] ??= [cx,cy];
        }
      }
    }
    handles[side] = {x,y,width:box.width,blocked,captured:h.hasAttribute('data-dragging'),
      footer:document.elementFromPoint(x,card.top+20)===h};
  }
  const port = q('[data-conversation-scroll]');
  const inset = parseFloat(getComputedStyle(port).paddingInlineEnd);
  return { handles, column:body.offsetWidth, inset, available:port.clientWidth-inset,
    transcript:flow.width, card:card.width, centerDelta:(card.left+card.right-flow.left-flow.right)/2,
    saved:localStorage.getItem(key), user:body.style.getPropertyValue('--dsh-chat-user-width'),
    scene:document.body.dataset.cozyScene, draft:q('#draft').value, cardY:card.top+20,
    overflow:document.documentElement.scrollWidth - innerWidth };
}
const near = (a,b,label) => assert.ok(Math.abs(a-b) <= .1,`${label}: ${a} vs ${b}`);
async function check(p, saved, scene, live) {
  await frames(p);
  const s = await p.evaluate(sample,widthKey);
  assert.equal(s.scene,scene); assert.equal(s.draft,draft); assert.equal(s.overflow,0);
  assert.equal(s.saved,saved===null ? null : String(saved),'host preference only changes on release');
  const preferred = live ?? (saved===null ? Math.max(680,Math.min(880,s.column*.64)) : Math.max(640,Math.min(saved,s.column-176)));
  near(s.transcript,Math.min(preferred,s.available-64),'native transcript');
  near(s.card,s.transcript+32,'card tracks transcript'); near(s.centerDelta,0,'card and messages centered together');
  if (live===undefined && saved===null) assert.equal(s.user,'');
  for (const [side,h] of Object.entries(s.handles)) {
    const shift = side==='left' ? -s.inset : s.inset;
    near(h.width,Math.min(10,Math.max(0,(s.column+shift-preferred)/2-48)),`${side} strip`);
    assert.deepEqual(h.blocked,{},`${scene || 'bare'} ${side} column=${s.column} card=${s.card}: intercepted by ${JSON.stringify(h.blocked)}`);
    assert.equal(h.footer,false,'the host footer remains above the strip');
  }
  return s;
}
async function drag(p, side, amount, saved, scene) {
  const s = await check(p,saved,scene), h = s.handles[side];
  assert.equal(h.width,10);
  const direction = (side==='left' ? -1 : 1) * Math.sign(amount);
  const expected = travel => Math.max(640,Math.min(s.column-176,(saved===null ? Math.min(880,Math.max(680,s.column*.64)) : s.transcript) + travel*(s.inset>0 ? 1 : 2)));
  await p.mouse.move(h.x,h.y); await p.mouse.down();
  await p.mouse.move(h.x+direction,h.y);
  const first = await check(p,saved,scene,expected(Math.sign(amount)));
  assert.ok(first.handles[side].captured,`${side} pointerdown starts a drag`);
  await p.mouse.move(h.x+direction*Math.abs(amount),s.cardY,{steps:4});
  const last = await check(p,saved,scene,expected(amount));
  assert.ok(last.handles[side].captured,'capture survives crossing the footer');
  await p.mouse.up();
  const committed = expected(amount);
  const end = await check(p,committed,scene);
  assert.equal(end.handles[side].captured,false);
  return committed;
}

// Standard width tests suppress the invitation so the whole track stays
// deterministic. Also exercise the real first-run overlay without dismissing it.
test('first-run star note beside the collapsed cat leaves the right grip draggable', async t=>{
  const p = await browser.newPage({offline:true,viewport:{width:1800,height:900},reducedMotion:'reduce'});
  t.after(()=>p.close());
  await p.route('**/*',r=>r.request().url()===url ? r.fulfill({contentType:'text/html',body:html}) : r.abort());
  await p.goto(url); await p.evaluate(k=>localStorage.setItem(k,'christmas'),roomKey);
  await p.evaluate(installAxis,widthKey); await mountRelease(p);
  await p.locator('.dsh-cat-btn').click();
  const note = p.locator('.dsh-local-star-preview');
  await note.waitFor({timeout:6000});
  const box = await note.boundingBox(), y = box.y + box.height / 2;
  if (process.env.COZY_WIDTH_SCREENSHOTS) await p.screenshot({path:join(process.env.COZY_WIDTH_SCREENSHOTS,'invite.png')});
  const before = await p.evaluate(sample,widthKey), h = before.handles.right;
  assert.deepEqual(h.blocked,{},'a note must not cover even part of the drag strip');
  await p.mouse.move(h.x,y); await p.mouse.down();
  await p.mouse.move(h.x+24,y,{steps:6}); await p.mouse.up(); await frames(p);
  const after = await p.evaluate(sample,widthKey);
  near(after.card,before.card+48,'right drag at note height');
  assert.equal(after.saved,String(before.transcript+48));
  assert.ok(await note.isVisible());
  await p.keyboard.press('Escape'); assert.ok(await note.isHidden());
});

for (const scene of ['classic','christmas']) for (const initial of [null,742]) {
  test(`${scene}, ${initial===null?'first use':'saved'}: left/right drags, hit strips, panel, theme, reload, narrow`,{timeout:45000},async t=>{
    const context = await browser.newContext({offline:true,viewport:{width:1800,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    const errors = [];
    t.after(async()=>{ await context.close(); assert.deepEqual(errors,[]); });
    await context.route('**/*',route=>{
      if (route.request().url()===url) return route.fulfill({contentType:'text/html',body:html});
      errors.push(route.request().url().slice(0,80)); return route.abort();
    });
    const p = await context.newPage(); p.setDefaultTimeout(3000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url);
    await p.evaluate(({widthKey,roomKey,initial,scene})=>{
      localStorage.setItem(roomKey,scene);
      if (initial!==null) localStorage.setItem(widthKey,String(initial));
      localStorage.setItem('my-cozy-dsh:star-invite:v2',JSON.stringify({dismissals:2}));
    },{widthKey,roomKey,initial,scene});
    await p.evaluate(installAxis,widthKey); await p.locator('#draft').fill(draft);
    const bare = await check(p,initial,undefined);
    await mountRelease(p);
    const start = await check(p,initial,scene);
    near(start.card,bare.card,'mount preserves unclamped input');
    const capture = async state => {
      if (process.env.COZY_WIDTH_SCREENSHOTS && scene==='christmas' && initial===null) {
        await p.screenshot({path:join(process.env.COZY_WIDTH_SCREENSHOTS,`drag-${state}.png`)});
      }
    };
    await capture('start');
    const firstSide = initial===null ? 'left' : 'right';
    const other = sides.find(s=>s!==firstSide);
    let saved = await drag(p,firstSide,42,initial,scene);
    await capture('wide');
    const wider = saved;
    saved = await drag(p,other,-57,saved,scene);
    await capture('narrow');
    const narrower = saved;
    await p.evaluate(()=>window.setInspector(320));
    await p.locator('body[data-dsh-rightpanel="1"]').waitFor();
    const panel = await check(p,saved,scene);
    assert.ok(panel.column < start.column-280);
    saved = await drag(p,other,20,saved,scene);
    const next = scene==='classic' ? 'christmas' : 'classic';
    await p.locator('.dsh-light-trigger').click();
    await p.locator(`.room-choice [data-word=${next}]`).click();
    await p.keyboard.press('Escape');
    saved = await drag(p,firstSide,-12,saved,next);
    await p.evaluate(()=>window.setInspector(0));
    await p.locator('body[data-dsh-rightpanel="0"]').waitFor();
    await check(p,saved,next);
    await p.reload();
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),roomKey),next);
    await p.evaluate(installAxis,widthKey);
    // Draft persistence across reload is owned by the real app, not this fixture.
    await p.locator('#draft').fill(draft); await mountRelease(p);
    const restored = await check(p,saved,next);
    await p.setViewportSize({width:1110,height:900}); await p.evaluate(()=>window.setInspector(0));
    const clamped = await check(p,saved,next);
    assert.ok(clamped.transcript < saved);
    const h = clamped.handles.left; await p.mouse.click(h.x,h.y);
    await check(p,saved,next);
    await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>window.setInspector(0));
    const narrow = await check(p,saved,next);
    assert.equal(narrow.handles.left.width+narrow.handles.right.width,0);
    await p.setViewportSize({width:1800,height:900}); await p.evaluate(()=>window.setInspector(0));
    const back = await check(p,saved,next);
    near(back.card,restored.card,'restored after clamping');
    // In this branch the right reserve fits fully, and the handles shift
    // with the shared axis. An outward pixel now adds one pixel, not two.
    await p.locator('[data-conversation-content]').evaluate(el=>el.setAttribute('data-reserved',''));
    const shifted = await check(p,saved,next);
    assert.ok(shifted.inset>0);
    assert.equal(await drag(p,'left',16,saved,next),saved+16);
    assert.equal(await drag(p,'right',-16,saved+16,next),saved);
    await p.locator('[data-conversation-content]').evaluate(el=>el.removeAttribute('data-reserved'));
    // At 640+2*(24+24) the host collapses both strips to zero. Also cover
    // the boundary where each strip first reaches its full 10px width.
    const chrome = 1800-back.column;
    for (const column of [735,736,737,755,756,757]) {
      await p.setViewportSize({width:chrome+column,height:900}); await p.evaluate(()=>window.setInspector(0));
      const edge = await check(p,saved,next);
      assert.equal(edge.column,column);
    }
    t.diagnostic(`column ${start.column}→${panel.column} (inspector); content ${start.transcript}→${wider}→${narrower}→${saved}; card after reload→clamp→390→return ${restored.card}→${clamped.card}→${narrow.card}→${back.card}`);
  });
}
