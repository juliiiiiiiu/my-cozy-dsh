// Refresh the owned sections in the single shipped client. The host integration
// and shared desk code live directly in client.js, outside these markers.
import { readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { Script } from 'node:vm';
import { winterHome } from '../snow-home/scene.js';
import { winterMotion } from '../snow-home/motion.js';
import { holidayToday, roomSettings } from '../christmas/room.js';
import { updateNotices } from '../christmas/updates-ui.js';
import { snowGlobe } from '../christmas/globe.js';
import { classicHome, greetings } from '../christmas/classic/build.mjs';

const url = name => new URL(name, import.meta.url);
const read = name => readFileSync(url(name),'utf8');
const file = '../client.js';
const original = read(file);
let client = original;
function section(text, start, end, content) {
  const a = text.indexOf(start), b = text.indexOf(end, a+start.length);
  if (a<0 || b<0 || a!==text.lastIndexOf(start) || b!==text.lastIndexOf(end)) throw Error('Unexpected carrier: '+start);
  return text.slice(0,a+start.length)+content+text.slice(b);
}
function update(name, transform) {
  const pattern = new RegExp(`^    const ${name} = (.+);$`, 'm');
  if (!pattern.test(client)) throw Error('Missing '+name);
  client = client.replace(pattern, (_,json)=>`    const ${name} = ${JSON.stringify(transform(JSON.parse(json)))};`);
}
update('HOME_LOCALE',()=>Object.fromEntries(['zh','en'].map(lang=>[lang,JSON.parse(read(`../locale/${lang}.json`)).home])));
const art = path => 'data:image/webp;base64,'+readFileSync(url('../'+path+'.webp'),'base64');
update('IMG',images=>{
  images.snowHome={};
  for (const id of ['snow','tree','pets','oven','dog','gift','cat']) {
    images.snowHome[id]=art(`snow-home/art/${id==='snow'?'window':id}`);
  }
  for (const id of ['homeChair','sleepingDog','watchingCat']) images[id]=art(`christmas/classic/${id}`);
  for (const id of ['left','cat','head','shelf','vine','village','crystal','chest','room-auto','room-classic','room-christmas']) {
    images[['shelf','vine','cat','head'].includes(id) ? 'winter'+id : id]=art(`christmas/art/${id}`);
  }
  return images;
});
update('CSS',css=>{
  const start='/* Home-only floor vignette. Coordinates are scaled together by mountScene. */';
  const end='/* Keep the native hero layout and workspace/mode controls in place. */';
  css=section(css,start,end,'\n'+read('../snow-home/home.css')+'\n');
  return section(css,'/* room:start */','/* room:end */',`\n${read('../christmas/scene.css')}\n${read('../christmas/room.css')}\n`);
});
for (const [name, code] of Object.entries({
  'snow-home': `${winterMotion}\n${winterHome}`,
  room: `${holidayToday}\n${roomSettings}`,
  updates: `const currentVersion = ${JSON.stringify(JSON.parse(read('../package.json')).version)};\nconst updateCopy = ${JSON.stringify(Object.fromEntries(['zh','en'].map(lang=>[lang,JSON.parse(read(`../locale/${lang}.json`)).updates])))};\n${updateNotices}`,
  globe: snowGlobe,
  classic: `var classicGreeting = ${JSON.stringify(greetings)};\n${classicHome}`
})) client=section(client,`  /* ${name}:start */`,`  /* ${name}:end */`,`\n${code}\n`);
new Script(client);
if (original!==read(file)) throw Error('Client changed during build, retry');
if (process.argv.includes('--check')) {
  if (client!==original) throw Error('Rebuild with npm run build');
} else {
  if (client!==original) writeFileSync(url(file),client);
  // Existing local previews may still point here. Never create another package
  // or follow a linked build directory into an installation.
  const preview = url('../christmas/build/client.js');
  if (lstatSync(url('../christmas/build'),{throwIfNoEntry:false})?.isDirectory() &&
      lstatSync(preview,{throwIfNoEntry:false})?.isFile() && readFileSync(preview,'utf8')!==client) {
    writeFileSync(preview,client);
  }
}
console.log('My Cozy DSH · Classic + Christmas:',Buffer.byteLength(client),'bytes');
