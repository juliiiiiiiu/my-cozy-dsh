// Supplement J-stack's independent-canvas rows on the same offline test input.
// node tests/snow-home.fixture.js /tmp/hero.html && node tests/snow-home.browser.js /tmp/hero.html
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const entry=process.argv[2];
assert.ok(readFileSync(entry,'utf8').includes(readFileSync(new URL('../client.js',import.meta.url),'utf8').replace(/<\/script/gi,'<\\/script')),'fixture must use current client');
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {channel:'chrome'});
const errors=[];
try {
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:844}});
  page.setDefaultTimeout(3500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
  const $=s=>page.locator(s), button=id=>$(`[data-snow-action=${id}]`);
  const wait=ms=>page.waitForTimeout(ms);
  const playing=id=>button(id).getAttribute('data-playing');
  const draft=$('#draft');
  await page.addInitScript(()=>localStorage.setItem('my-cozy-dsh:room-scene','christmas'));
  await page.goto(pathToFileURL(entry).href);
  await button('tree').waitFor();
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('.dsh-home-scene img, .cozy-window img')].map(i=>i.decode())));
  const card=$('[data-composer-card]'), original=await card.boundingBox();
  const pixels=(id,region)=>button(id).evaluate((b,area)=>{
    const c=b.parentElement.querySelector('canvas'), ctx=c.getContext('2d');
    const data=ctx.getImageData(...(area||[0,0,c.width,c.height])).data;
    let a=0,hash=0;
    for(let i=3;i<data.length;i+=4){a+=data[i];hash=(Math.imul(hash,31)+data[i]+data[i-1])|0;}
    return {a,hash};
  },region);
  // The previous open-eyed tilt had R−G under 30 in both cheek patches.
  const shyFace=()=>button('gift').evaluate(b=>{
    const ctx=b.parentElement.querySelector('canvas').getContext('2d');
    return [[358,118],[394,124]].every(([x,y])=>{
      const {data}=ctx.getImageData(x-5,y-3,10,7);
      let blush=0;
      for(let i=0;i<data.length;i+=4) blush+=data[i]-data[i+1];
      return blush/70>70;
    });
  });
  await wait(240);
  const snow=await pixels('snow'), tree=await pixels('tree');
  assert.ok(snow.a && tree.a);
  assert.equal((await pixels('snow',[0,0,140,340])).a,0,'no snow on curtains');
  assert.equal((await pixels('snow',[898,0,54,340])).a,0,'no snow on central wood');
  await draft.focus();
  await button('snow').click(); await button('tree').click(); await wait(865);
  assert.ok((await pixels('snow')).a>snow.a*1.35,'denser snowfall');
  assert.ok((await pixels('tree')).a>tree.a*1.3,'tree lights');
  for (const [id,region] of Object.entries({dog:[0,0,150,180],gift:[300,15,138,166],cat:[497,48,180,130],oven:[80,270,165,125]})) {
    await button(id).click(); await wait(160); const first=await pixels(id,region);
    await wait(375); const second=await pixels(id,region);
    assert.ok(second.a>0 && first.hash!==second.hash,`${id} pixels move`);
    assert.equal(await playing(id),'true'); assert.deepEqual(await card.boundingBox(),original);
    if (id==='gift') {
      await wait(620); assert.ok(await shyFace(),'kitten blushes on both cheeks during the tilt');
      await wait(290); assert.ok(await shyFace(),'smile is held long enough to read');
      await $('[data-snow-action=gift][data-playing]').waitFor({state:'detached'});
      assert.equal((await pixels('gift')).a,0,'gift returns to the original resting print');
    }
  }
  assert.ok(await draft.evaluate(e=>document.activeElement===e));
  console.log('PASS: six animated regions, glass clipping, keyboard focus and stationary composer');
  await button('pause').click(); await wait(100);
  for(const id of ['snow','tree','dog','oven']) assert.equal((await pixels(id)).a,0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await button('gift').waitFor();
  assert.equal(await $('[data-snow-action]:visible').count(),6,'static controls survive an earlier manual pause');
  await button('gift').press('Enter');
  assert.equal(await button('gift').getAttribute('data-still'),'');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await button('pause').waitFor();
  assert.equal(await button('pause').getAttribute('aria-pressed'),'true');
  assert.equal(await $('[data-snow-action]:visible').count(),1);
  await button('pause').press('Space'); await button('cat').press('Enter'); assert.equal(await playing('cat'),'true');
  await page.emulateMedia({reducedMotion:'reduce'}); await wait(160);
  assert.equal((await pixels('snow')).a,0); assert.equal(await playing('cat'),null);
  await button('cat').click();assert.equal(await button('cat').getAttribute('data-still'),'');
  await button('gift').click();await wait(140);assert.ok(await shyFace());
  const still=await pixels('gift');await wait(200);assert.deepEqual(await pixels('gift'),still);
  await wait(680);assert.equal((await pixels('gift')).a,0);
  await page.emulateMedia({reducedMotion:'no-preference'}); await wait(150);
  await draft.focus();
  await draft.evaluate(e=>{e.value='礼盒';e.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));});
  await wait(760);assert.equal(await playing('gift'),null);
  await draft.evaluate(e=>e.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));
  await wait(760);assert.equal(await playing('gift'),'true');
  for (const [value,id] of [['小狗','dog'],['橘猫','cat'],['姜饼','oven'],['圣诞树','tree'],['雪','snow'],['普通输入','dog']]) {
    await draft.fill(value);await wait(760);assert.equal(await playing(id),'true',value);assert.equal(await draft.inputValue(),value);
  }
  await draft.fill('奶牛猫');await wait(300);await page.evaluate(()=>__show('settings'));await wait(560);
  assert.equal(await $('[data-snow-action]:visible').count(),0);
  await $('#settings-close').click();await button('gift').waitFor();assert.equal(await playing('gift'),null);
  assert.equal(await draft.inputValue(),'奶牛猫');
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal((await pixels('snow')).a,0);assert.equal(await $('[data-playing]').count(),0);
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  await wait(200);assert.ok((await pixels('snow')).a>0);
  console.log('PASS: pause, Space/Enter, reduced motion, IME, keywords, modal, background, restoration');
  for(const [width,height,right,font,rows] of [[1440,844,320,100,2],[1120,844,0,100,2],[1120,844,0,150,6],[900,722,0,100,2],[390,844,0,100,2],[320,844,0,100,2],[320,568,0,150,4],[1440,844,0,100,2]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(([width,right,font,rows])=>{__setTracks(width>740?240:0,right);document.documentElement.style.fontSize=font+'%';document.querySelector('#draft').rows=rows;},[width,right,font,rows]);
    await wait(460);
    const bad=await page.evaluate(()=>{
      const rect=e=>e.getBoundingClientRect(), c=rect(document.querySelector('[data-composer-card]')), panel=rect(document.querySelector('[data-dsh-col=center]'));
      const failures=[];
      for (const b of document.querySelectorAll('[data-snow-action]:not([hidden]),#draft,#send,#workspace button')) {
        const r=rect(b), hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if (!b.contains(hit) || r.x<panel.x-1 || r.right>panel.right+1 || r.bottom>innerHeight+1 || r.y<0) failures.push(b.dataset.snowAction||b.id||b.textContent);
        if (b.dataset.snowAction && r.right>c.x && r.left<c.right && r.bottom>c.y && r.top<c.bottom) failures.push('composer:'+b.dataset.snowAction);
      }
      if (document.documentElement.scrollWidth>innerWidth) failures.push('overflow');
      return failures;
    });
    assert.deepEqual(bad,[],`${width}×${height} ${font}%`);
    if (width===320 && height===844) await button('gift').click();
  }
  assert.deepEqual(await card.boundingBox(),original);
  await $('#send').click();await $('[data-content-phase=active]').waitFor();
  assert.equal(await $('[data-snow-action]:visible').count(),0);
  await $('[data-nav=hero]').click();await button('cat').waitFor();
  await page.evaluate(()=>window.unmount());
  assert.equal(await $('[data-snow-action],.cozy-window,.dsh-home-scene,.dsh-home-greeting').count(),0);
  await page.close();
  assert.deepEqual(errors,[]);console.log('PASS: 8 responsive/zoom/inspector cases, hit targets, draft height, chat return, unmount, offline');
} finally { await browser.close(); }
