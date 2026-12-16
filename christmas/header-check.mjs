// Pass the same offline file used for header-walk.json. Check the artwork,
// including the visible lamp base rather than its mostly transparent canvas.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const entry=process.argv[2];
const client=readFileSync(new URL('../client.js',import.meta.url),'utf8');
assert.ok(readFileSync(entry,'utf8').includes(client.replace(/<\/script/gi,'<\\/script')),'regenerate the fixture');
const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {channel:'chrome'});
try {
  const page=await browser.newPage({offline:true,viewport:{width:1680,height:916}});
  page.setDefaultTimeout(3500);
  const $=selector=>page.locator(selector);
  await page.addInitScript(()=>localStorage.setItem('my-cozy-dsh:room-scene','christmas'));
  await page.goto(pathToFileURL(entry).href);
  async function checkArt() {
    await $('.dsh-deco-stage[data-winter] .dsh-deco-shelf').waitFor();
    for (const key of ['shelf','vine']) {
      const expected=readFileSync(new URL(`art/${key}.webp`,import.meta.url),'base64');
      assert.ok(await $('.dsh-deco-'+key).evaluate(async (img,bytes)=>{
        await img.decode(); return img.src==='data:image/webp;base64,'+bytes;
      },expected),`wrong ${key} print`);
    }
  }
  await checkArt();
  await $('.dsh-vine-close').click();
  const gear = $('.dsh-light-trigger');
  const initial = await gear.boundingBox();
  for (const phase of ['chat','hero']) {
    await $(`[data-nav=${phase}]`).click();
    await $(phase==='chat'?'[data-content-phase=active]':'#draft').waitFor();
    await checkArt();
    assert.deepEqual(await gear.boundingBox(),initial,'one stationary settings button across sessions');
    assert.ok(await $('.dsh-vine-show').isVisible(),'remember collapsed state');
  }
  await $('.dsh-vine-show').click();
  // A 1120px window with a sidebar used to put the Classic gear on top of the
  // books and the vine control, shifting the open panel when a scene changed.
  for (const width of [1120, 901, 1680]) {
    await page.setViewportSize({width,height:916});
    await gear.click();
    const panel = $('.dsh-light-panel');
    const anchor = await gear.boundingBox(), tip = await panel.boundingBox();
    for (const scene of ['classic','christmas']) {
      await $(`.room-choice [data-word=${scene}]`).click();
      await $(`body[data-cozy-scene=${scene}]`).waitFor();
      assert.deepEqual(await gear.boundingBox(),anchor,`stable ${scene} gear at ${width}`);
      assert.equal((await panel.boundingBox()).x,tip.x,`stable ${scene} panel at ${width}`);
      const shelf = await $('.dsh-deco-shelf').boundingBox();
      const vine = await $('.dsh-vine-close').boundingBox();
      const lamp = await $('.dsh-deco-lamp').first().boundingBox();
      if (shelf) assert.ok(shelf.x >= lamp.x+lamp.width*429/502+4,`${scene} shelf clears lamp at ${width}`);
      if (vine) assert.ok(vine.x >= tip.x+tip.width || vine.y+vine.height <= tip.y,`${scene} vine clears panel at ${width}`);
    }
    await page.keyboard.press('Escape');
  }
  for (const height of [48,84]) {
    await page.addStyleTag({content:`header[data-window-drag]{height:${height}px!important}`});
    for (const width of [901,1024,1120,1150,1340,1440,1680,900,390,1680]) {
      await page.setViewportSize({width,height:916});
      await page.waitForTimeout(400); // Includes the plugin's 350ms fallback measurement.
      const ok=await page.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const lamp=box('.dsh-deco-lamp'),shelf=box('.dsh-deco-shelf');
        const windowArt=box('.cozy-window'),vine=box('.dsh-deco-vine'),toggle=box('.dsh-vine-close');
        if (innerWidth<=900) return !shelf.width && !vine.width && !toggle.width;
        const baseRight=lamp.left+lamp.width*429/502;
        return shelf.width>0 && shelf.left>=baseRight+4 &&
          Math.abs(shelf.bottom-box('[data-dsh-main] header').bottom)<1 &&
          [vine,toggle].every(r=>r.width>0 && (r.bottom<=windowArt.top || r.left>=windowArt.right));
      });
      assert.ok(ok,`winter header: ${width}px viewport, ${height}px header`);
    }
  }
  console.log('PASS: matching winter prints, collapse across sessions, 20 lamp/window clearances');
} finally { await browser.close(); }
