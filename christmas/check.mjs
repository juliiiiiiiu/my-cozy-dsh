// Exercise the actual inline client. Run after build.mjs and preview.mjs.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const pageURL = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('../../圣诞会话·雪夜值班室/圣诞会话体验.html',import.meta.url);
const build = process.argv[2] ? new URL('.',pageURL) : new URL('build/',import.meta.url);
mkdirSync(build,{recursive:true});
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {channel:'chrome'});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1584,height:1016},deviceScaleFactor:2,offline:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url());});
  await page.addInitScript(()=>{
    localStorage.setItem('my-cozy-dsh:room-scene','christmas');
    const arc=CanvasRenderingContext2D.prototype.arc,clear=CanvasRenderingContext2D.prototype.clearRect;
    window.batches=[];
    CanvasRenderingContext2D.prototype.clearRect=function(...args){
      if(this.canvas.closest('.cozy-globe')) window.newFrame=true;
      return clear.apply(this,args);
    };
    CanvasRenderingContext2D.prototype.arc=function(x,y,...args){
      if(this.canvas.closest('.cozy-globe')) {
        const time=performance.now(), a=window.batches;
        if (window.newFrame||!a.length) a.push({time,n:0,y:0});
        window.newFrame=false;
        const item=a.at(-1);item.n++;item.y+=y;
      }
      return arc.call(this,x,y,...args);
    };
  });
  await page.goto(pageURL.href);
  assert.equal(await page.locator('[data-client-sha256]').getAttribute('data-client-sha256'),createHash('sha256').update(readFileSync(new URL('../client.js',import.meta.url))).digest('hex'));
  const $=s=>page.locator(s), btn=$('.cozy-shake'), pause=$('.cozy-turn'), cat=$('.dsh-cat-btn'), head=$('.dsh-cathead-btn'), card=$('[data-composer-card]');
  const spin=()=>$('.cozy-orbit').evaluate(el=>getComputedStyle(el).transform);
  const state=()=>$('.cozy-globe').getAttribute('data-snow');
  const wait=ms=>page.waitForTimeout(ms);
  const shot=(file,clip)=>page.screenshot({path:decodeURIComponent(new URL(file+'.png',build).pathname),clip,scale:clip?'device':'css'});
  await btn.waitFor({timeout:3500}); await wait(540);
  const rect=await card.boundingBox(),t0=await spin();await wait(400);
  assert.notEqual(await spin(),t0);assert.equal(await page.evaluate(()=>window.batches.length),0);
  // Simulate a desktop-wide squircle reset. A computed 50% radius alone is
  // insufficient: sample actual blue pixels outside the top half of the lens.
  const corners=await page.addStyleTag({content:'.dsh-pets * {corner-shape:squircle}'});
  const outside=async()=>{
    const g=await btn.boundingBox();
    const png=await page.screenshot({clip:g,scale:'device'});
    return page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const w=img.width,h=img.height,ctx=document.createElement('canvas');ctx.width=w;ctx.height=h;
      const c=ctx.getContext('2d');c.drawImage(img,0,0);const px=c.getImageData(0,0,w,h).data;
      let n=0;
      for(let y=0;y<h/2;++y) for(let x=0;x<w;++x){
        const i=(y*w+x)*4;
        if(Math.hypot(x+.5-w/2,y+.5-h/2)>w/2+3 && px[i+2]>px[i]+25) n++;
      }
      return n;
    },png.toString('base64'));
  };
  if(await page.evaluate(()=>CSS.supports('corner-shape','squircle'))){
    const legacy=await page.addStyleTag({content:'body .dsh-pets .cozy-globe .cozy-shake .cozy-glass{corner-shape:squircle!important;clip-path:none}'});
    const leaked=await outside();await legacy.evaluate(el=>el.remove());
    assert.ok(leaked>50,`regression probe must catch the old corners: ${leaked}`);
    console.log('Blue pixels outside upper hemisphere, old:',leaked);
  }
  assert.equal(await outside(),0);await wait(240);assert.equal(await outside(),0);
  console.log('Upper hemisphere: zero escaped blue pixels at both rotations.');
  await corners.evaluate(el=>el.remove());
  await shot('checked');
  await btn.hover();await wait(220);
  assert.equal(await $('.cozy-shake-icon').evaluate(el=>getComputedStyle(el).opacity),'1');
  await pause.click();await wait(180);const frozen=await spin();await wait(250);assert.equal(await spin(),frozen);
  await pause.press('Space');await wait(200);assert.notEqual(await spin(),frozen);
  await $('.cozy-shake-icon').click({timeout:2000}); await wait(160);assert.equal(await state(),'burst');
  await btn.click();await btn.press('Enter');await page.mouse.move(800,800);await wait(430);
  assert.equal(await state(),'burst');assert.equal(await outside(),0);
  await shot('flakes',{x:1327,y:638,width:237,height:343});
  await wait(580);assert.equal(await state(),'fall');assert.deepEqual(await card.boundingBox(),rect);
  await $('.cozy-globe:not([data-snow])').waitFor({timeout:7000});
  const points=await page.evaluate(()=>window.batches);
  const y=b=>b.y/b.n;assert.ok(points.length>24 && y(points[0])>.65 && Math.min(...points.map(y))<.45 && y(points.at(-1))>.8);
  await wait(350);assert.equal(await page.evaluate(()=>window.batches.length),points.length);
  console.log('Snow: burst, repeated activation, descent and stop verified.',points.length,'draw batches including restarts;',Math.max(...points.map(p=>p.n)),'max particles.');
  await cat.click(); await head.waitFor({timeout:1500});await wait(160);
  const checkHead=async()=>{const h=await head.boundingBox(),r=await card.boundingBox(); assert.equal(h.x+h.width,r.x+r.width-2); assert.equal(h.y+h.height,r.y+2);};
  await checkHead(); await shot('hat',{x:1130,y:761,width:208,height:149});
  await head.click();await wait(410); await $('#toggle-dock').click();await wait(690);await checkHead();await $('#close-dock').click();await wait(480);assert.ok(await cat.isVisible());
  await btn.click();await $('#toggle-inspector').click();await wait(220);assert.ok(!await btn.isVisible() && !await $('.dsh-pets-chair').isVisible());assert.equal(await state(),null);await $('#close-inspector').click();await wait(240);assert.deepEqual(await card.boundingBox(),rect);
  await btn.click();await page.emulateMedia({reducedMotion:'reduce'});await wait(100);assert.equal(await state(),null);assert.equal(await spin(),'none');await btn.click();assert.equal(await state(),'still');
  await page.emulateMedia({reducedMotion:'no-preference'});await wait(100);await btn.click();
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true, configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(await state(),null);assert.equal(await $('.cozy-orbit').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  for(const width of [1440,1366,1280,1120,901,768,390,320,1584]) {
    await page.setViewportSize({width,height:width===1584?1016:810});await wait(360);
    const r=await card.boundingBox(), g=await btn.boundingBox();
    if (g) {
      const drawer=await $('.cozy-cabinet').boundingBox(),art=await $('.cozy-cabinet img').boundingBox();
      assert.ok(art.x>=r.x+r.width && art.x+art.width<=width);
      assert.ok(Math.abs(drawer.width/g.width-280/205)<.006);
      assert.ok(Math.abs(drawer.x+drawer.width/2-g.x-g.width/2)<.15);
      assert.ok(g.x>r.x+r.width && g.x+g.width<=width);await btn.click({timeout:2000});assert.equal(await state(),'burst');
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if([1366,1120,390].includes(width)) await shot('size'+width);
    console.log(width,'globe:',g?.width||'hidden');
  }
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));
  assert.equal(await $('.cozy-globe').count(),0);assert.equal(await $('.dsh-pets').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS: idle, pointer, keyboard, pause, dock, head, inspector, hidden, reduced motion, restoration, disposal.');
} finally {await browser.close();}
