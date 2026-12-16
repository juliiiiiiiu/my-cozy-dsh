import { analysisSheets } from './layout-lint-css.js';
import { readCarrier } from './layout-lint-source.js';

export const RULES = Object.freeze({
  'native-width': 'Leave the chat width and first-drag baseline to DSH.',
  'native-preference': 'Do not write the native conversation width preference from the scene.',
  'dialog-paper': 'Give both light dialog roots opaque paper, without applying it in dark mode.',
  'shell-transparent': 'Keep the light shell base transparent outside the modal portals.',
  'inspector-track': 'Do not paint a second track outline or clip a floating/fullscreen inspector.',
  'inspector-stroke': 'Paint the open push inspector once, without a hit-testing overlay.',
  'no-right-mirror': 'Do not construct a mirrored frame line for the rightbar.',
  'pet-composer': 'Do not pick the inspector composer when anchoring or observing the pets.',
  'pet-three-column': 'Tuck the dog and chair away with the inspector open; hide scene art in fullscreen.',
  'decor-pass-through': 'Keep non-interactive art and overlay layers out of pointer hit testing.',
});

const base = '--dsw-alias-bg-base', paper = '--dsk-surface-paper';
const wide = /^(?:inherit|unset)$/i;
const sides = ['top', 'right', 'bottom', 'left'];
const paintProps = ['border', 'outline', 'box-shadow', ...['style', 'width', 'color'].flatMap(p => [`border-${p}`, `outline-${p}`]),
  ...sides.flatMap(s => [`border-${s}`, ...['style', 'width', 'color'].map(p => `border-${s}-${p}`)])];

// Only definite strokes: resolvable border/outline styles and inset ring shadows. A radius,
// border color alone, 0/none/transparent resets, and unrelated drop shadows aren't strokes.
function stroke(css, el, pseudo = '') {
  if (pseudo) {
    const content = css.winner(el, 'content', pseudo);
    if (!content || /^(?:normal|none)$/i.test(content.value) || css.winner(el, 'display', pseudo)?.value === 'none') return;
  }
  const ds = paintProps.map(p => css.winner(el, p, pseudo)).filter(Boolean).sort((a, b) => {
    const i = a.rank.findIndex((n, i) => n !== b.rank[i]); return i < 0 ? 0 : a.rank[i] - b.rank[i];
  });
  if (!ds.length) return;
  const style = el.ownerDocument.createElement('i').style;
  for (const d of ds) {
    const value = d.value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*?))?\)/g,
      (raw, prop, fallback) => css.value(el, prop) ?? fallback ?? raw);
    style.setProperty(d.prop, value);
  }
  const visible = prefix => {
    const kind = style.getPropertyValue(`${prefix}-style`), width = style.getPropertyValue(`${prefix}-width`);
    return kind && !/^(?:none|hidden)$/i.test(kind) && parseFloat(width) !== 0 && css.color(style.getPropertyValue(`${prefix}-color`))?.alpha !== 0;
  };
  if (sides.some(s => visible(`border-${s}`)) || visible('outline')) return ds.findLast(d => !['box-shadow', 'border-color'].includes(d.prop)) || ds.at(-1);
  if (/\binset\s+0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+[1-9.][\d.]*px\b/i.test(style.boxShadow) && !/\btransparent\b/i.test(style.boxShadow)) return ds.find(d => d.prop === 'box-shadow');
}

function checkStyles(css, enabled, report) {
  const light = css.fixture(false), dark = css.fixture(true);
  const docs = [light, dark];
  const host = '[data-dsh-frame], [data-dsh-col], [data-dsh-main], [data-conversation-content], [data-chat-flow], [data-composer-seat], [data-composer-card]';
  const nodes = (d, sel) => [...d.querySelectorAll(sel)];
  if (enabled('native-width')) for (const d of docs) {
    const chain = new Set();
    for (let el of nodes(d, '[data-dsh-col="center"] :is([data-chat-flow], [data-composer-card])')) {
      for (; el; el = el.parentElement) chain.add(el);
    }
    for (const prop of ['--dsh-chat-user-width', '--dsh-chat-content-width']) for (const el of chain) {
      const hit = css.winner(el, prop);
      if (hit && !wide.test(hit.value)) report('native-width', hit, `${prop} is declared on the native middle-chat inheritance path (even a non-important parent default changes the first drag).`);
    }
  }
  if (enabled('dialog-paper')) for (const sel of ['[role="dialog"]', '.dshRemoteBackdrop']) {
    const el = light.querySelector(sel), other = dark.querySelector(sel);
    const local = css.winner(el, base), actual = css.color(css.value(el, base));
    const palette = css.color(css.value(el, paper) ?? '#f6edd0');
    if (!local || !actual || actual.alpha !== 1 || palette?.alpha !== 1 || palette.rgb !== actual.rgb) {
      report('dialog-paper', local || css.inherited(el, base)?.d, `${sel} needs a local ${base} resolving to opaque dialog paper in light mode.`, sel);
    }
    const night = css.inherited(other, base), nightColor = css.color(css.value(other, base));
    // Compare the effective dark winner, not just whether a light selector also
    // matches. A more specific dark reset (or a dark palette) can be equivalent.
    if (night && ((nightColor?.alpha === 1 && nightColor.rgb === palette?.rgb) || (!nightColor && night.d === local))) {
      report('dialog-paper', night.d, `${sel} also receives the light paper in dark mode or has no distinct resolvable surface.`, sel);
    }
  }
  if (enabled('shell-transparent')) for (const el of [light.body, ...nodes(light, `#root, ${host}`)]) {
    if (css.color(css.value(el, base))?.alpha !== 0) report('shell-transparent', css.inherited(el, base)?.d,
      `The light shell's inherited ${base} must stay transparent outside dialogs; paper here obscures the wallpaper.`, 'body / shell');
  }
  if (enabled('inspector-track') || enabled('inspector-stroke')) for (const d of docs) {
    const track = d.querySelector('[data-dsh-col="rightbar"]');
    const [push, closed, full, floating] = nodes(track, '[data-sidebar-right-panel]');
    if (enabled('inspector-track')) {
      for (const p of ['', 'before', 'after']) {
        const painted = stroke(css, track, p);
        if (painted) report('inspector-track', painted, 'The right track draws a second outline; the moving push panel owns its stroke.');
      }
      for (const el of [track, full, floating]) for (const axis of ['x', 'y']) {
        const hit = css.winner(el, ['overflow', `overflow-${axis}`]);
        const vs = hit?.value.split(/\s+/) || [];
        if (/^(?:hidden|clip)$/i.test(vs[axis === 'y' && vs.length > 1 ? 1 : 0])) report('inspector-track', hit,
          `Do not clip the ${el === track ? 'right track' : el.getAttribute('data-sidebar-right-panel') + ' inspector'}; floating content can extend beyond the track.`);
      }
    }
    if (enabled('inspector-stroke')) {
      const layers = ['', 'before', 'after'].map(p => [p, stroke(css, push, p)]).filter(([, hit]) => hit);
      if (layers.length !== 1) report('inspector-stroke', layers.at(-1)?.[1], `The open push inspector must have one painted layer, found ${layers.length}.`, '[data-sidebar-right-panel="push"][data-sidebar-right-open]');
      for (const [p, hit] of layers) {
        if (p) {
          const pe = css.winner(push, 'pointer-events', p);
          if ((pe?.value || css.value(push, 'pointer-events')) !== 'none') report('inspector-stroke', pe || hit, `The push panel ::${p} stroke must let pointer events through.`);
        }
      }
      // The correct rule on open push doesn't excuse an additional broader overlay on closed,
      // float or fullscreen. Independently targeted styles on those panels remain legal.
      for (const other of [closed, full, floating]) for (const p of ['before', 'after', '']) {
        const leak = stroke(css, other, p);
        if (leak && css.matches(push, leak.base)) report('inspector-stroke', leak,
          'An open-push stroke selector also paints a closed or non-push inspector.');
      }
    }
  }
  if (enabled('decor-pass-through')) {
    const passive = '.dsh-deco-stage, .dsh-deco-shelf, .dsh-deco-vine, .dsh-deco-lamp, .dsh-lamp-flow, .dsh-frame-lines, .dsh-frame-line, .dsh-pets, .dsh-pets-westie, .dsh-cat-img, .dsh-home-scene, .dsh-home-chair, .dsh-cat-tip';
    for (const el of nodes(light, passive)) {
      if (css.value(el, 'pointer-events')?.toLowerCase() !== 'none') report('decor-pass-through', css.inherited(el, 'pointer-events')?.d,
        `Passive .${el.classList[0]} must have or inherit pointer-events: none; buttons are not passive art.`, `.${el.classList[0]}`);
    }
  }
  if (enabled('pet-three-column')) {
    const full = css.fixture(false); full.body.setAttribute('data-dsh-rightfullscreen', '1');
    for (const el of nodes(full, '.dsh-pets, .dsh-deco-stage, .dsh-cat-tip')) {
      const hit = css.winner(el, 'display');
      if (hit?.value.toLowerCase() !== 'none') report('pet-three-column', hit, `Hide .${el.classList[0]} over the fullscreen inspector.`, `body[data-dsh-rightfullscreen="1"] .${el.classList[0]}`);
    }
  }
}

// Evaluate ONLY the small, side-effect-free boolean/comparison language in `showLeft`.
// An unfamiliar operator/binding returns unknown; lint must not ban a different layout algorithm.
function leftWitness(words) {
  const env = {leftRoom: 2048, rightOpen: true, true: true, false: false};
  const ops = [['||'], ['&&'], ['===', '!==', '==', '!='], ['<', '>', '<=', '>=']];
  const apply = (op, a, b) => ({'||': () => a || b, '&&': () => a && b, '===': () => a === b,
    '!==': () => a !== b, '==': () => a === b, '!=': () => a !== b, '<': () => a < b,
    '>': () => a > b, '<=': () => a <= b, '>=': () => a >= b})[op]();
  function evalRange(a, b) {
    for (const group of ops) {
      let depth = 0;
      for (let i = b - 1; i >= a; i--) {
        if (words[i] === ')') depth++; else if (words[i] === '(') depth--;
        else if (!depth && group.includes(words[i])) {
          const l = evalRange(a, i), r = evalRange(i + 1, b);
          return l === undefined || r === undefined ? undefined : apply(words[i], l, r);
        }
      }
    }
    if (words[a] === '(' && words[b - 1] === ')') return evalRange(a + 1, b - 1);
    if (words[a] === '!') { const v = evalRange(a + 1, b); return v === undefined ? v : !v; }
    if (a + 1 === b) return Object.hasOwn(env, words[a]) ? env[words[a]] : /^\d+$/.test(words[a]) ? +words[a] : undefined;
  }
  return evalRange(0, words.length);
}

function checkJS(js, css, enabled, report) {
  const {t, at, seq, literal, mount} = js;
  const hit = (rule, i, scope, msg) => report(rule, {section: `JS/${scope}`, line: js.line(t[i].start)}, msg);
  for (let i = mount + 1; i < t[mount].pair; i++) {
    if (enabled('native-preference') && at(i) === 'localStorage') {
      let key;
      if (['.', '?.'].includes(at(i + 1)) && ['setItem', 'removeItem'].includes(at(i + 2)) && at(i + 3) === '(' && [',', ')'].includes(at(i + 5))) key = literal(i + 4);
      if (seq(i + 1, '[') && at(i + 3) === ']' && at(i + 4) === '=') key = literal(i + 2);
      if (key === 'dsh.conversation.contentWidth') hit('native-preference', i, 'mountScene', 'The scene writes/removes the native width preference; leave the saved first-drag baseline to DSH.');
    }
    if (enabled('no-right-mirror') && at(i) === '[') {
      const end = t[i].pair;
      if (!seq(end + 1, '.', 'forEach', '(')) continue;
      const role = t.slice(i + 1, end).findIndex((_, j) => literal(i + 1 + j) === 'rightbar');
      if (role < 0) continue;
      for (let j = end + 4; j < t[end + 3].pair; j++) if (seq(j, 'make', '(') && literal(j + 2) === 'div' && at(j + 3) === ',' && literal(j + 4) === 'dsh-frame-line') {
        hit('no-right-mirror', i + 1 + role, 'mountScene', 'The frame-line builder includes rightbar; the live native push panel already paints that edge.'); break;
      }
    }
  }
  if (enabled('pet-composer')) {
    const fixture = css.fixture(false), inspectorCard = fixture.querySelector('[data-dsh-col="rightbar"] [data-composer-card]');
    for (const scope of ['mainComposer', 'layoutPets', 'watchCardResize']) {
      const open = js.fn(scope); if (open === undefined) continue;
      for (let i = open + 1; i < t[open].pair; i++) {
        if (!['doc', 'document'].includes(at(i)) || !['.', '?.'].includes(at(i + 1)) || !['querySelector', 'querySelectorAll'].includes(at(i + 2)) || at(i + 3) !== '(' || at(i + 5) !== ')') continue;
        const sel = literal(i + 4);
        if (sel && /\[\s*data-composer-card\b/i.test(sel) && css.matches(inspectorCard, sel)) hit('pet-composer', i, scope,
          `${scope}'s document-wide ${at(i + 2)}(${JSON.stringify(sel)}) can select the inspector composer instead of the visible middle composer.`);
      }
    }
  }
  if (enabled('pet-three-column')) {
    const open = js.fn('layoutPets'); if (open === undefined) return;
    for (const i of js.direct(open)) if (seq(i, 'showLeft', '=')) {
      let end = i + 2; while (end < t[open].pair && ![';', '{', '}'].includes(at(end))) end++;
      if (leftWitness(t.slice(i + 2, end).map(tok => tok.text)) === true) hit('pet-three-column', i, 'layoutPets',
        'With rightOpen=true and ample leftRoom the dog/chair group would still be shown.');
    }
  }
}

export function lintClient(source, {rules = Object.keys(RULES)} = {}) {
  const selected = new Set(rules), enabled = r => selected.has(r), findings = [], seen = new Set();
  for (const r of selected) if (!Object.hasOwn(RULES, r)) throw Error(`Unknown rule: ${r}`);
  let css;
  try {
    const js = readCarrier(source);
    css = analysisSheets(js.styles);
    let viewport;
    function report(rule, loc, message, fallbackSelector) {
      const {section = 'CSS', line = js.styles[0].jsLine, cssLine, selector = fallbackSelector} = loc || {};
      const key = JSON.stringify([rule, section, line, cssLine, selector, message]);
      if (!seen.has(key)) { seen.add(key); findings.push({rule, section, line, cssLine, selector, message, viewport}); }
    }
    checkStyles(css, enabled, report); // a positive base contract cannot be supplied by a conditional fallback
    for (viewport of css.widths) { css.setWidth(viewport); checkStyles(css, enabled, report); }
    viewport = undefined; css.setWidth(viewport);
    checkJS(js, css, enabled, report);
  } catch (error) {
    const m = /^JS:(\d+): (.*)$/s.exec(error.message);
    findings.push({rule: 'input', section: 'JS', line: m ? +m[1] : 1, message: m?.[2] || error.message});
  } finally { css?.close(); }
  return findings;
}
