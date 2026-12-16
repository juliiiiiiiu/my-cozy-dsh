// Run after build.mjs and preview.mjs. Pass the generated snow-home.fixture.js HTML.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { holidayToday } from './room.js';

const home = pathToFileURL(process.argv[2]);
const chat = process.argv[3] ? pathToFileURL(process.argv[3]) : new URL('../../圣诞会话·雪夜值班室/圣诞会话体验.html',import.meta.url);
const client = readFileSync(new URL('../client.js',import.meta.url),'utf8');
const key = 'my-cozy-dsh:room-scene';
for (const url of [home,chat]) assert.ok(readFileSync(url,'utf8').includes(client.replace(/<\/script/gi,'<\\/script')), 'regenerate '+url);
for (const year of [2026,2027,2028]) {
  for (const [month,day,expected] of [[1,1,true],[1,3,true],[1,4,false],[7,1,false],[12,14,false],[12,15,true],[12,31,true]]) {
    assert.equal(holidayToday(new Date(year,month-1,day)),expected);
  }
}
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {channel:'chrome'});
const errors = [];
try {
  for (const entry of [home,chat]) {
    const page = await browser.newPage({offline:true,timezoneId:'Asia/Shanghai',viewport:{width:1584,height:950}});
    page.setDefaultTimeout(3500);
    page.on('pageerror',e=>errors.push(e.message));
    const $ = s=>page.locator(s);
    const open = ()=>$('.dsh-light-trigger').click();
    const choose = name=>$('.room-choice [data-word='+name+']').click();
    const date = day=>page.clock.setFixedTime(new Date(day+'+08:00'));
    const scene = async name=>{
      await $(`body[data-cozy-scene=${name}]`).waitFor();
      const classic = name==='classic';
      await $(entry===home ? (classic?'.dsh-home-bowl':'.cozy-guests') : (classic?'img.dsh-pets-bowl':'.cozy-globe')).waitFor();
      assert.equal(await $('.dsh-deco-stage[data-winter]').count(), Number(!classic));
      if (entry===home) {
        assert.equal(await $('.dsh-home-greeting-welcome').count(), Number(classic));
        if (classic) assert.equal(await $('[data-snow-action]:visible').count(), 0);
      } else assert.equal(await $('.cozy-globe').count(),Number(!classic));
    };
    await date('2026-12-14T23:59:59');
    await page.goto(entry.href);
    await scene('classic');
    const gear = $('.dsh-light-trigger');
    const checkGear = async () => {
      assert.equal(await gear.count(), 1);
      assert.equal(await gear.innerText(), '');
      assert.equal(await gear.locator('svg.room-gear').count(), 1);
      assert.equal(await gear.getAttribute('title'), await gear.getAttribute('aria-label'));
      const box = await gear.boundingBox();
      assert.equal(box.width,32); assert.equal(box.height,32);
      assert.ok(await gear.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [3,16,29].every(x => [3,16,29].every(y => el.contains(document.elementFromPoint(r.x+x,r.y+y))));
      }), 'gear hit area');
    };
    await checkGear();
    await gear.press('Enter');
    assert.equal(await gear.getAttribute('aria-expanded'),'true');
    await page.keyboard.press('Escape');
    await $('#draft').fill('keep this unsent draft');
    await open();
    await date('2026-12-15T00:00:00'); await scene('christmas');
    assert.match(await $('#cozy-room-date').innerText(), /1 月 4 日/);
    await date('2027-01-03T23:59:59'); await scene('christmas');
    await date('2027-01-04T00:00:00'); await scene('classic');
    assert.match(await $('#cozy-room-date').innerText(), /12 月 15 日/);
    await choose('christmas'); await scene('christmas');
    await checkGear();
    await choose('classic'); await scene('classic');
    await date('2027-12-25T12:00:00');
    await $('input[value=white]').click();
    await $('#dsh-light-transparency').press('ArrowRight');
    assert.equal(await $('#dsh-light-transparency').evaluate(el=>el.style.getPropertyValue('--fill')), '5%');
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>{
      const box=document.activeElement.getBoundingClientRect(), view=document.querySelector('.room-scroll').getBoundingClientRect();
      return document.activeElement.id==='dsh-light-transparency' && box.top>=view.top && box.bottom<=view.bottom && view.bottom<=innerHeight;
    });
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft');
    await page.setViewportSize({width:1584,height:950});
    await scene('classic');
    await page.keyboard.press('Escape');
    assert.ok(await $('.dsh-light-trigger:focus').count());
    assert.equal(await $('#draft').inputValue(),'keep this unsent draft');
    await page.reload(); await scene('classic'); await open();
    assert.ok(await $('input[value=classic]').isChecked());
    assert.ok(await $('input[value=white]').isChecked());
    assert.equal(await $('#dsh-light-transparency').inputValue(),'5');
    await $('input[value=classic]').press('ArrowDown'); await scene('christmas');
    await date('2028-02-29T12:00:00'); await page.reload(); await scene('christmas');
    await open(); await choose('auto'); await scene('classic');
    await $('#draft').click(); assert.ok(await $('.dsh-light-panel').isHidden());
    await page.evaluate(k=>localStorage.setItem(k,'unknown'),key);
    await page.reload(); await open(); assert.ok(await $('input[value=auto]').isChecked());
    await page.evaluate(()=>document.documentElement.lang='en');
    await page.getByRole('button',{name:'Room settings'}).waitFor();
    await choose('christmas');
    await page.keyboard.press('Escape');
    for (const [width,font] of [[320,150],[320,200],[350,200],[390,200],[320,100]]) {
      await page.setViewportSize({width,height:844});
      const check=await page.evaluate(zoom=>{
        document.documentElement.style.fontSize=zoom+'%'; window.dispatchEvent(new Event('resize'));
        const gear=document.querySelector('.dsh-light-trigger').getBoundingClientRect();
        const walker=document.createTreeWalker(document.querySelector('header'),NodeFilter.SHOW_TEXT);
        const text=document.createRange();
        while (walker.nextNode()) {
          if (!walker.currentNode.textContent.trim()) continue;
          text.selectNodeContents(walker.currentNode);
          for (const r of text.getClientRects()) if (gear.width && gear.left<r.right && gear.right>r.left && gear.top<r.bottom && gear.bottom>r.top) return 'overlap';
        }
        return gear.width?'visible':'hidden';
      },font);
      assert.notEqual(check,'overlap',`${width} @ ${font}%`);
      if (entry===home || font<200 || width>320) assert.equal(check,'visible',`${width} @ ${font}%`);
    }
    for (const [width,height,font=150] of [[390,640],[320,568],[390,640,200],[844,390],[1120,844]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(z=>{document.documentElement.style.fontSize=z+'%'; window.dispatchEvent(new Event('resize'));},font);
      await page.keyboard.press('Escape'); await open();
      const ok=await $('.room-scroll').evaluate(el=>{
        const r=el.getBoundingClientRect(),focus=document.activeElement.getBoundingClientRect();
        return el.scrollWidth<=el.clientWidth+1 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight && focus.top>=r.top && focus.bottom<=r.bottom;
      });
      assert.ok(ok,`size and focus ${entry.pathname} ${width}`);
      assert.ok(await $('.dsh-light-modes span').evaluateAll(labels=>labels.every(label=>{
        const range=document.createRange(); range.selectNodeContents(label);
        return range.getClientRects().length===1;
      })), `lamp color names stay intact at ${font}%`);
    }
    await page.evaluate(()=>window.unmount ? window.unmount() : window.dispatchEvent(new PageTransitionEvent('pagehide')));
    assert.equal(await $('.dsh-light-ui, .cozy-window, .cozy-globe, body[data-cozy-scene]').count(),0);
    await page.close();
    console.log('PASS:',entry===home?'hero':'chat','calendar, preference, draft, light, keyboard, 150% type, disposal');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
