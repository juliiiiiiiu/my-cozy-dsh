import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {launchLayoutEngine} from './layout-surfaces.fixture.js';

const browser = await launchLayoutEngine();
const entry = pathToFileURL(process.argv[2]).href;
const errors = [], key = 'my-cozy-dsh:updates:';
const gear = '.dsh-light-trigger', note = 'aside[data-update]', open = '.cozy-open';
async function start(kind, width = 1120, scene = 'christmas') {
  const p = await browser.newPage({offline:true,viewport:{width,height:844},reducedMotion:'reduce'});
  p.setDefaultTimeout(5500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
  await p.addInitScript(({scene,kind,key})=>{
    localStorage.setItem('my-cozy-dsh:room-scene',scene);
    if (kind==='disabled') localStorage.setItem(key+'off','1');
    document.addEventListener('click', e=>{
      const link = e.target.closest('a');
      if (link) { e.preventDefault(); window.clickedURL=link.href; }
    },true);
  },{scene,kind,key});
  await p.goto(entry+'?'+kind);
  return p;
}
try {
  for (const [width,scene] of [[390,'classic'],[1120,'christmas'],[1584,'classic']]) {
    const p = await start('registry', width, scene);
    await p.locator(note).waitFor();
    assert.equal(await p.locator('.dsh-local-star-preview:visible').count(),1);
    const clean = await p.evaluate(()=>{
      const rect = s=>document.querySelector(s).getBoundingClientRect();
      const n=rect('aside[data-update]'), scroll=rect('[data-conversation-scroll]'), c=rect('[data-composer-card]');
      return n.top>=scroll.bottom && n.bottom<=c.top && n.left>=c.left && n.right<=c.right;
    });
    assert.ok(clean,'do not cover chat text, input or drag strips');
    await p.fill('#draft','keep my draft');
    await p.locator(note).waitFor({state:'hidden'});
    await p.click(gear); assert.ok(await p.locator(open).evaluate(el=>el===document.activeElement));
    await p.click(open); assert.equal(await p.getAttribute('body','data-opened'),'my-cozy-dsh');
    assert.equal(await p.inputValue('#draft'),'keep my draft');
    assert.deepEqual(await p.evaluate(()=>window.updateChecks),['check']);
    await p.reload(); await p.locator(gear+'[data-update]').waitFor();
    assert.deepEqual(await p.evaluate(()=>window.updateChecks),[]);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k+'seen'),key),'1.1.0');
    await p.clock.setFixedTime(Date.now()+86405000);
    await p.waitForFunction(()=>window.updateChecks.length===1);
    assert.equal(await p.locator(note).isVisible(),false);
    await p.close();
  }
  for (const kind of ['legacy','manual']) {
    const p = await start(kind);
    await p.locator(gear+'[data-update]').click(); await p.click(open);
    assert.equal(await p.evaluate(()=>window.clickedURL),'https://github.com/juliiiiiiiu/my-cozy-dsh/releases/tag/v1.1.0');
    assert.equal(await p.getAttribute('body','data-opened'),null);
    await p.close();
  }
  {
    const p = await start('disabled',320);
    await p.click(gear);
    assert.deepEqual(await p.evaluate(()=>window.updateChecks),[]);
    await p.click('.cozy-check');
    await p.locator(open).waitFor();
    assert.deepEqual(await p.evaluate(()=>window.updateChecks),['manual']);
    assert.equal(await p.locator(gear+'[data-update]').count(),0);
    await p.evaluate(()=>{ window.fetch=async()=>{throw TypeError('offline')}; });
    await p.click('.cozy-check');
    await p.getByText(/检查失败/).waitFor();
    assert.ok(await p.locator(open).isHidden());
    await p.close();
  }
  {
    const p = await start('hold');
    await p.click(gear);
    assert.ok(await p.locator('.cozy-check').isDisabled());
    await p.locator('.cozy-check').press('Enter');
    assert.deepEqual(await p.evaluate(()=>window.updateChecks),['check']);
    await p.click('.room-updates input'); await p.waitForFunction(()=>window.cancelled);
    await p.reload(); await p.click(gear); assert.deepEqual(await p.evaluate(()=>window.updateChecks),[]);
    assert.ok(!await p.isChecked('.room-updates input'));
    await p.close();
  }
  {
    const p = await start('git',390);
    await p.evaluate(()=>{document.documentElement.lang='en';document.documentElement.style.fontSize='200%'});
    await p.setViewportSize({width:390,height:600});
    await p.locator(gear+'[data-update]').click();
    await p.locator('.room-updates').getByText(/Refresh Discover/).waitFor();
    assert.ok(await p.locator(open).evaluate(el=>{
      const s=el.closest('.room-scroll'), r=el.getBoundingClientRect(), v=s.getBoundingClientRect();
      return el===document.activeElement && s.scrollWidth<=s.clientWidth+1 && r.top>=v.top && r.bottom<=v.bottom+1;
    }));
    await p.keyboard.press('Escape');
    assert.ok(await p.locator(gear).evaluate(el=>el===document.activeElement));
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: updates · both scenes, spacing, draft, daily check, navigation, offline, opt-out, fallback, 200%');
} finally { await browser.close(); }
