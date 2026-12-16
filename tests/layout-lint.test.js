import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintClient } from '../scripts/layout-lint.js';
import { readCarrier } from '../scripts/layout-lint-source.js';

const release = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const cli = fileURLToPath(new URL('../scripts/layout-lint.js', import.meta.url));
const original = readCarrier(release).styles[0];
// Change only the embedded stylesheet, never the file on disk or the generated image object.
function withAddedCSS(extra) {
  return release.slice(0, original.start) + JSON.stringify(original.css + '\n' + extra) + release.slice(original.end);
}
function carrier(css, body = '') {
  return `/* const CSS = "body {--dsh-chat-user-width: 2px}"; */
window.__ModuleLoader__.load({id:'fixture',factory(){
  const /* generator formatting is unimportant */ CSS = ${JSON.stringify(css)};
  const IMG = {description: 'localStorage.setItem("dsh.conversation.contentWidth", "0");'};
  function mountScene() { ${body}\n }
}});`;
}
const only = (rule, src) => lintClient(src, {rules: [rule]});
const clean = (rule, src) => assert.deepEqual(only(rule, src), []);
function blocked(rule, src, match) {
  const findings = only(rule, src);
  assert.ok(findings.length > 0, `${rule}: mutation escaped`);
  for (const d of findings) { assert.equal(d.rule, rule, JSON.stringify(d)); assert.ok(d.line > 0); }
  const issue = findings.find(d => match.test(`${d.section} ${d.selector || ''} ${d.message}`));
  assert.ok(issue, `Wrong reason/location for ${rule}: ${JSON.stringify(findings)}`);
  return issue;
}
function mutateJS(from, to) {
  assert.ok(release.includes(from), `the intended JS mutation site moved: ${from}`);
  return release.replace(from, () => to);
}

test('the real release carrier passes all contracts together (not a test-count threshold)', () => {
  assert.deepEqual(lintClient(release), []);
});

test('native-width: declarations on actual width consumers/ancestors, not reads or unrelated component declarations', () => {
  const ok = `/* [data-chat-flow] { --dsh-chat-content-width: 1px; } */
    .caption { width:var(--dsh-chat-user-width); content:"--dsh-chat-content-width: 2px;"; }
    [data-composer-card] .dsh-caption, .dshRemoteBackdrop {--dsh-chat-content-width: 200px}
    [data-dsh-chat-body]{--dsh-chat-user-width:inherit}`;
  clean('native-width', carrier(ok));
  for (const [sel, prop] of [['[data-dsh-chat-body]', '--dsh-chat-user-width'],
    ['div:has(> [data-dsh-chat-body])', '--dsh-chat-user-width'],
    [':is(.not-chat, [data-composer-seat])', '--dsh-chat-content-width']]) {
    const d = blocked('native-width', withAddedCSS(`${sel} {${prop}: min(748px, 95%);}\n.caption {${prop}:inherit}`), /middle-chat inheritance path/);
    assert.equal(d.selector, sel); assert.ok(d.cssLine > 1);
  }
});

test('native-preference: real storage writes, not reads, help text, other keys, or a comment', () => {
  const key = 'dsh.conversation.contentWidth';
  const good = `localStorage.getItem('${key}'); window.localStorage.setItem('dsh-cozy-light', '${key}');
    const example = "localStorage.setItem('${key}', 666)"; /* localStorage.removeItem('${key}') */`;
  clean('native-preference', carrier('', good));
  for (const call of [`window.localStorage /* preferences */ .setItem( '${key}', '748')`,
    `localStorage.removeItem("${key}")`, `localStorage['${key}'] = '748'`]) {
    const d = blocked('native-preference', carrier('', good + '\n' + call), /native width preference/);
    assert.equal(d.section, 'JS/mountScene');
  }
});

const shellCSS = `:root { --dsk-surface-paper: #efe4bc; }
  body:not([data-ds-dark-theme]) {--dsw-alias-bg-base: transparent !important}`;
const light = 'body:not([data-ds-dark-theme])';
const signed = `--dsw-alias-bg-base: var( --dsk-surface-paper , #efe4bc ) !important`;
const guarded = `${light} :is([role='dialog'], .dshRemoteBackdrop)`;
test('dialog-paper: both independent light roots, equivalent selector lists, nested commas, scoped dark override', () => {
  for (const selectors of [guarded,
    `body:not( [data-ds-dark-theme] ) /* portal, not body */ [role = "dialog"],\n ${light} .dshRemoteBackdrop`,
    `${light} :where(.dshRemoteBackdrop, [role=dialog])`]) {
    clean('dialog-paper', carrier(`${shellCSS}\n${selectors} {color:inherit; ${signed};}
      body[data-ds-dark-theme] [role=dialog] {--dsw-alias-bg-base:#272727}
      .own-paper-card {--dsw-alias-bg-base:var(--dsk-surface-paper)}`));
  }
  for (const selectors of [`${light} [role=dialog], .dshRemoteBackdrop`,
    `:is([role=dialog], .dshRemoteBackdrop)`]) {
    blocked('dialog-paper', carrier(`${shellCSS}\n${selectors} {${signed}}`), /dark mode/);
  }
  // A generic token binding followed by a working dark surface/reset is not a leak.
  const generic = ':is([role=dialog], .dshRemoteBackdrop)';
  clean('dialog-paper', carrier(`${shellCSS}\n${generic}{${signed}} body[data-ds-dark-theme] ${generic}{--dsw-alias-bg-base:#272727!important}`));
  clean('dialog-paper', carrier(`${shellCSS}\n${generic}{${signed}} body[data-ds-dark-theme]{--dsk-surface-paper:#272727}`));
  // The release's valid rule remains. A bad, separate dark rule must not hide behind it.
  blocked('dialog-paper', withAddedCSS(`body[data-ds-dark-theme] .dshRemoteBackdrop {${signed}}`), /dark mode/);
  blocked('dialog-paper', carrier(`${shellCSS}\n${light} [role=dialog] {${signed}} /* .dshRemoteBackdrop */`), /Backdrop needs a local/);
  blocked('dialog-paper', carrier(`${shellCSS}\n${guarded}{${signed}}:root{--dsk-surface-paper:rgb(239 228 188 / 55%)}`), /opaque dialog paper/);
});

test('shell-transparent: inspect inheritance on the shell, not a global ban on local background tokens', () => {
  clean('shell-transparent', carrier(`${shellCSS}\n${guarded}{${signed}}
    body {--dsw-alias-bg-base:#ff0000} /* loses to the guarded important shell */
    .dialogContents,.otherPluginCard {--dsw-alias-bg-base:#2869ab}
    [data-dsh-main] {--dsw-alias-bg-base:rgba(24, 35, 56, 0)}`));
  blocked('shell-transparent', carrier(`${light} {${signed}}`), /light shell/);
  const d = blocked('shell-transparent', withAddedCSS(`${light} :is([data-dsh-main], [role=dialog]) {${signed}}`), /outside dialogs/);
  assert.ok(d.selector.includes('data-dsh-main'));
});

test('inspector-track: reject a visible track ring and the historical fuzzy panel clip, not every rightbar selector', () => {
  const track = '[data-dsh-col="rightbar"]';
  clean('inspector-track', carrier(`:is(${track}, [data-rightbar-col]) {border:0 solid; border-radius:6px; border-color:red; overflow:visible; box-shadow:none}
    ${track} .thumbnail, [data-sidebar-right-panel=fullscreen] .thumb {overflow:hidden; border:2px solid}
    [data-dsh-col]:not(${track}) {overflow:clip; border:2px solid}`));
  for (const rule of [`:is(${track},.other) {border-left: 2px solid #582}`,
    `[data-dsh-col] {box-shadow:inset 0 0 0 2px #582}`]) {
    blocked('inspector-track', withAddedCSS(rule), /second outline/);
  }
  blocked('inspector-track', carrier(`${track} [style*="--dsh-sidebar-width"]:not([data-sidebar-right-panel=fullscreen]){overflow:clip}`), /clip the float inspector/);
});

test('media witnesses: catch targeted regressions throughout reachable screen-width intervals', () => {
  const width = '[data-dsh-main]{--dsh-chat-user-width:748px!important}';
  const track = '[data-dsh-col="rightbar"]{overflow:hidden}';
  const range = blocked('native-width', withAddedCSS(`@media(min-width:1100px) and (max-width:1300px){${width}}`), /middle-chat inheritance path/);
  assert.ok(range.viewport >= 1100 && range.viewport <= 1300);
  const single = blocked('inspector-track', withAddedCSS(`@media(max-width:1200px){${track}}`), /clip the right track/);
  assert.ok(single.viewport >= 0 && single.viewport <= 1200);
  // Nested comma alternatives intersect; the bad rule is reachable at just one fractional endpoint.
  const point = blocked('native-width', carrier(`@media print, only screen and (min-width:1137.25px) {
    @media (max-width:1137.25px), (min-width:2000px) { ${width} }
    @media (min-width:1800px) { [data-dsh-main]{--dsh-chat-user-width:inherit!important} }
  }`), /middle-chat inheritance path/);
  assert.equal(point.viewport, 1137.25);
});

test('media witnesses: ignore unreachable/print/unknown branches, resolve legitimate local overrides, require a default', () => {
  const bad = '[data-dsh-main]{--dsh-chat-user-width:748px!important} [data-dsh-col="rightbar"]{overflow:hidden}';
  const ok = carrier(`@media (min-width:1300px){@media (max-width:1200px){${bad}}}
    @media (max-width:900px) and (min-width:901px){${bad}}
    @media print, speech {${bad}} @media screen and (orientation:portrait){${bad}}
    @media screen and (min-width:500px) { .note{--dsh-chat-user-width:20px;overflow:hidden}
      [data-dsh-main]{width:var(--dsh-chat-user-width)} }
    @media (max-width:1200px) {${bad}}
    @media all { @media(max-width:1250px){
      [data-dsh-main]{--dsh-chat-user-width:inherit!important} [data-dsh-col="rightbar"]{overflow:visible}
    } }`);
  clean('native-width', ok); clean('inspector-track', ok);
  clean('shell-transparent', carrier(`@media print, screen {${shellCSS}}`));
  // A guarded positive is not proof of the base rule, even when two media arms cover all widths.
  blocked('shell-transparent', carrier(`@media (max-width:900px), (min-width:900px){${shellCSS}}`), /light shell/);
});

const openPush = '[data-sidebar-right-panel=push][data-sidebar-right-open]';
const ink = `content:''; border:2px solid #475e29; pointer-events:none;`;
test('inspector-stroke: a live open push stroke exactly once, with no interception or leakage', () => {
  for (const pseudo of ['before', 'after']) {
    clean('inspector-stroke', carrier(`${openPush}::${pseudo}, .other-card::after {${ink}}
      [data-sidebar-right-panel=fullscreen]::after{content:''; border:1px dashed blue}`));
  }
  blocked('inspector-stroke', carrier(`${openPush}::after{${ink} pointer-events:auto}`), /let pointer events through/);
  blocked('inspector-stroke', carrier(`${openPush}::after{${ink} content:none}`), /found 0/);
  blocked('inspector-stroke', withAddedCSS(`${openPush}::before {${ink}}`), /found 2/);
  // Even a weaker rule losing on the open push panel can paint a closed one.
  blocked('inspector-stroke', withAddedCSS(`[data-sidebar-right-panel=push]::after {${ink}}`), /closed or non-push/);
});

test('no-right-mirror: inspect the roles of the frame-line builder, not strings elsewhere in mountScene', () => {
  const scene = `['sidebar','center'].forEach(function (role) { var line = make('div','dsh-frame-line'); line.setAttribute('data-for',role); });`;
  const other = `['rightbar','center'].forEach(function (role) { console.log(role); });`;
  clean('no-right-mirror', carrier('', scene + other));
  blocked('no-right-mirror', carrier('', scene.replace("'center'", "'center', /* restore */ 'rightbar'") + other), /frame-line builder/);
  blocked('no-right-mirror', mutateJS("['sidebar', 'center'].forEach", "['sidebar', 'rightbar', 'center'].forEach"), /JS\/mountScene/);
});

test('pet-composer: detect global grabs in pet/observer scopes, not tagDom or center-qualified queries', () => {
  const good = `function tagDom(){doc.querySelector('[data-composer-card]');}
    function mainComposer(){return mainEl.querySelectorAll('[data-composer-card]');}
    function layoutPets(){doc.querySelector('[data-dsh-col="center"] [data-composer-card]');}`;
  clean('pet-composer', carrier('', good));
  blocked('pet-composer', carrier('', good.replace('mainEl.querySelectorAll', 'document . querySelectorAll')), /mainComposer.*inspector composer/);
  const pets = 'function layoutPets(global) {\n    var card = ';
  blocked('pet-composer', mutateJS(pets+'mainComposer();', pets+"doc.querySelector('[data-composer-card]');"), /layoutPets.*inspector composer/);
  blocked('pet-composer', carrier('', `function watchCardResize(){add(doc.querySelector('[data-composer-card]'))}`), /watchCardResize/);
});

const fullCSS = `body[data-dsh-rightfullscreen="1"] :is(.dsh-pets, .dsh-cat-tip, .dsh-deco-stage) {display:none}`;
test('pet-three-column: the left visibility gate and fullscreen artwork suppression are independent', () => {
  const pets = expr => `function layoutPets(){ var showLeft = ${expr}; if(showLeft){westie.style.display='';chair.style.display='';}}`;
  clean('pet-three-column', carrier(fullCSS, pets('(!rightOpen) && (leftRoom > 95)')));
  clean('pet-three-column', carrier(fullCSS, pets('hasAvailableSpace()'))); // unknown isn't a proven regression
  blocked('pet-three-column', carrier(fullCSS, pets('leftRoom >= 90')), /rightOpen=true/);
  blocked('pet-three-column', mutateJS('leftRoom >= 90 && !rightOpen', 'leftRoom >= 90'), /dog\/chair/);
  blocked('pet-three-column', carrier(fullCSS.replace('.dsh-pets, ', ''), pets('!rightOpen && leftRoom >= 90')), /Hide .dsh-pets/);
});

test('decor-pass-through: follow passive art and its ancestors; leave interactive buttons and unrelated overrides alone', () => {
  clean('decor-pass-through', withAddedCSS(`.dsh-vine-btn, .dsh-cat-btn, .dsh-light-trigger, .dsh-local-star-preview button {pointer-events:auto !important}
    .dsh-home-scene img {pointer-events:inherit} .toolbar img {pointer-events:auto}`));
  const d = blocked('decor-pass-through', withAddedCSS(`button, .dsh-deco-stage > :is(.dsh-lamp-flow, .dsh-light-trigger) {pointer-events:auto!important}`), /Passive .dsh-lamp-flow/);
  assert.ok(d.selector.includes('dsh-lamp-flow'));
});

test('inspect both mounted literal stylesheets; CSS-looking JS text and image data are not stylesheets', () => {
  const bad = '.dsh-deco-lamp { pointer-events:auto!important }';
  const harmless = `const instructions=${JSON.stringify(bad)}; const re=/[{}]/g;`;
  const added = `var starPreviewStyle = make('style');\nstarPreviewStyle.textContent = \`\n${bad}\n\`;`;
  clean('decor-pass-through', carrier(original.css, harmless));
  const d = blocked('decor-pass-through', carrier(original.css, harmless + added), /Passive .dsh-deco-lamp/);
  assert.equal(d.section, 'starPreviewStyle'); assert.equal(d.cssLine, 2); assert.ok(d.line > 4);
});

test('CLI: default input is relative to the script, stdin mutations identify a selector/virtual line and exit 1', () => {
  const run = (args, input) => spawnSync(process.execPath, [cli, ...args], {cwd: '/', encoding:'utf8', input});
  const ok = run([]); assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /client\.js: layout lint passed/);
  const fail = run(['--rule', 'native-width', '-'], carrier('/* unrelated */\n[data-dsh-chat-body] {--dsh-chat-user-width:480px!important}'));
  assert.equal(fail.status, 1, fail.stderr); assert.match(fail.stderr, /-:\d+ \(CSS:2\) \[native-width\]/); assert.match(fail.stderr, /Selector: \[data-dsh-chat-body\]/);
  const malformed = run(['-'], '/* const CSS = ""; */ const unrelated = "function mountScene() {}";');
  assert.equal(malformed.status, 2); assert.match(malformed.stderr, /\[input\].*loader/i);
});
