// CSSOM and Element.matches come from the repository's existing jsdom devDependency.
// No client JS, image loading, rendering, or network. Resolve just the declarations needed
// by the contracts: jsdom's getComputedStyle does NOT cascade inherited custom properties.
import { JSDOM, VirtualConsole } from 'jsdom';
import { lineMap } from './layout-lint-source.js';

function balanced(s, i, open, close) {
  let depth = 1, q;
  for (i++; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { i++; continue; }
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === open) depth++;
    if (c === close && !--depth) return i;
  }
  return s.length;
}

// A comma inside :is/:not/:has, a string, an attribute, or an escape isn't a selector boundary.
export function selectorList(s) {
  const parts = []; let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '(' || s[i] === '[') i = balanced(s, i, s[i], s[i] === '(' ? ')' : ']');
    else if (s[i] === ',') { parts.push(s.slice(start, i).trim()); start = i + 1; }
  }
  return [...parts, s.slice(start).trim()];
}

// Screen-width media only. null = unconditional screen, [] = no supported/satisfiable arm.
// Comma is OR; 'and' and surrounding @media blocks are intersections of closed CSS-px ranges.
// Unknown features, units, not/OR expressions, print, @container, @supports and layers are not
// evidence for or against the contract. No viewport is fabricated for an impossible intersection.
function mergeRanges(ranges) {
  const out = [];
  for (const [lo, hi] of ranges.sort((a, b) => a[0] - b[0])) {
    if (hi < lo) continue;
    const prev = out.at(-1);
    if (prev && lo <= prev[1]) prev[1] = Math.max(prev[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}
function mediaRanges(text) {
  const ranges = [];
  for (const arm of selectorList(text)) {
    const terms = arm.toLowerCase().split(/\band\b/).map(s => s.trim());
    if (/^(?:only\s+)?(?:all|screen)$/.test(terms[0])) terms.shift();
    if (!terms.length) return null;
    let lo = 0, hi = Infinity;
    for (const term of terms) {
      const m = /^\(\s*(min|max)-width\s*:\s*(\d+(?:\.\d+)?|\.\d+)px\s*\)$/.exec(term);
      if (!m || !Number.isFinite(+m[2])) { hi = -1; break; }
      if (m[1] === 'min') lo = Math.max(lo, +m[2]); else hi = Math.min(hi, +m[2]);
    }
    if (lo <= hi) ranges.push([lo, hi]);
  }
  return mergeRanges(ranges);
}
function intersect(a, b) {
  if (!a || !b) return a || b;
  return mergeRanges(a.flatMap(([lo, hi]) => b.map(([l, h]) => [Math.max(lo, l), Math.min(hi, h)])));
}
const contains = (ranges, px) => ranges.some(([lo, hi]) => lo <= px && px <= hi);
function mediaWitnesses(conditions) {
  // Membership can change only at an endpoint. Check points, gaps and the final open tail;
  // duplicate active sets need no extra sweep. The default (no conditional evidence) runs first.
  const cuts = [...new Set([0, ...conditions.flat(2).filter(Number.isFinite)])].sort((a, b) => a - b);
  const gaps = cuts.slice(1).map((hi, i) => cuts[i] + (hi - cuts[i]) / 2);
  const last = cuts.at(-1), seen = new Set(), widths = [];
  for (const px of [...gaps, ...cuts, last + Math.max(1, last * Number.EPSILON)]) {
    const key = conditions.flatMap((r, i) => contains(r, px) ? [i] : []).join(',');
    if (key && !seen.has(key)) { seen.add(key); widths.push(px); }
  }
  return widths;
}

const compare = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function specificity(s) {
  const result = [0, 0, 0], ident = /(?:[\w\u0080-\uFFFF-]|\\.)+/y;
  for (let i = 0; i < s.length;) {
    const c = s[i++];
    if (c === '[') { result[1]++; i = balanced(s, i - 1, '[', ']') + 1; continue; }
    const pseudoElement = c === ':' && s[i] === ':';
    if (pseudoElement) i++;
    ident.lastIndex = ['.', '#', ':'].includes(c) ? i : i - 1;
    const match = ident.exec(s);
    if (!match) continue;
    i = ident.lastIndex;
    const name = match[0].toLowerCase();
    if (c === ':' && s[i] === '(') {
      const end = balanced(s, i, '(', ')'), args = s.slice(i + 1, end); i = end + 1;
      if (name === 'where') continue;
      if (['is', 'not', 'has'].includes(name)) {
        const max = selectorList(args).map(specificity).sort(compare).at(-1);
        max.forEach((n, j) => { result[j] += n; }); continue;
      }
    }
    result[c === '#' ? 0 : c === '.' || (c === ':' && !pseudoElement && !['after', 'before'].includes(name)) ? 1 : 2]++;
  }
  return result;
}

// These witnesses use the public markers + class fragments from this release and scene.test.js.
// The inspector also has a composer; the Remote portal need not have role=dialog. Neither is
// interchangeable with the middle composer / the generic dialog. Don't test arbitrary plugin DOM.
const shell = `
<div id="root"><div class="_frame_x" data-dsh-frame>
  <div class="_sidebarCol_x" data-dsh-col="sidebar"><div data-dsh-sidebar></div></div>
  <div class="_rightbarCol_x" data-rightbar-col data-dsh-col="rightbar">
    <div data-sidebar-right-panel="push" data-sidebar-right-open style="--dsh-sidebar-width: 330px"><div data-composer-card></div></div>
    <div data-sidebar-right-panel="push" style="--dsh-sidebar-width: 330px"></div>
    <div data-sidebar-right-panel="fullscreen" data-sidebar-right-open style="--dsh-sidebar-width: 330px"></div>
    <div data-sidebar-right-panel="float" data-sidebar-right-open style="--dsh-sidebar-width: 330px"></div>
  </div>
  <div class="_centerCol_x" data-dsh-col="center"><div data-dsh-main class="_mainPanel_x"><div class="_root_conv" data-phase="active">
    <div class="_body_conv" data-dsh-chat-body data-conversation-content data-content-phase="active"><div data-conversation-scroll>
      <div data-chat-flow></div><div data-composer-seat><div data-composer-card></div></div>
    </div></div></div></div></div>
  <div class="dsh-frame-lines"><div class="dsh-frame-line" data-for="center"></div></div>
  <div class="dsh-deco-stage"><img class="dsh-deco-shelf"><img class="dsh-deco-vine"><img class="dsh-deco-lamp">
    <div class="dsh-deco-lamp dsh-lamp-beam" data-mode="warm"></div><canvas class="dsh-lamp-flow" data-pool="desk"></canvas>
    <img class="dsh-deco-lamp dsh-lamp-cutout"><button class="dsh-vine-btn"></button></div>
</div></div>
<div class="dsh-pets"><img class="dsh-pets-westie"><button class="dsh-cat-btn"><img class="dsh-cat-img"></button></div>
<div class="dsh-home-scene"><img class="dsh-home-chair"></div><div class="dsh-cat-tip"></div>
<section role="dialog" aria-modal="true"></section><div class="dshRemoteBackdrop"><div class="dshRemotePage"></div></div>`;

export function analysisSheets(styles) {
  const dom = new JSDOM('', { virtualConsole: new VirtualConsole() });
  const {document: doc} = dom.window;
  const byProperty = new Map(), conditions = new Map(); let order = 0, viewport;
  try {
    for (const origin of styles) {
      const node = doc.createElement('style'); node.textContent = origin.css; doc.head.append(node);
      if (!node.sheet) throw Error(`JS:${origin.jsLine}: cannot parse ${origin.name} stylesheet`);
      const cssLine = lineMap(origin.css);
      function visit(rules, ranges = null) {
        for (const r of rules) {
          if (!r.selectorText || !r.style) {
            if (r.media && r.cssRules) {
              const active = intersect(ranges, mediaRanges(r.media.mediaText));
              if (active === null || active.length) visit(r.cssRules, active);
            }
            continue;
          }
          if (ranges) conditions.set(String(ranges), ranges);
          // __starts is optional jsdom CSSOM source metadata, NOT used for matching or proof.
          const line = Number.isInteger(r.__starts) ? cssLine(r.__starts) : undefined;
          const where = {section: origin.name, line: origin.jsLine + (origin.inline ? 0 : (line || 1) - 1), cssLine: line};
          const branches = selectorList(r.selectorText).map(selector => {
            const pseudo = selector.match(/::?(after|before)\s*$/i);
            return {selector, base: pseudo ? selector.slice(0, pseudo.index).trim() || '*' : selector,
              pseudo: pseudo?.[1].toLowerCase() || '', spec: specificity(selector)};
          });
          for (let i = 0; i < r.style.length; i++) {
            const prop = r.style[i], n = order++;
            let value = r.style.getPropertyValue(prop).trim();
            let important = !!r.style.getPropertyPriority(prop);
            if (/!\s*important\s*$/i.test(value)) { value = value.replace(/!\s*important\s*$/i, '').trim(); important = true; }
            if (!byProperty.has(prop)) byProperty.set(prop, []);
            for (const b of branches) byProperty.get(prop).push({...b, ...where, prop, value, ranges, rank: [+important, ...b.spec, n]});
          }
        }
      }
      visit(node.sheet.cssRules); node.remove();
    }
  } catch (error) { dom.window.close(); throw error; }

  function fixture(dark) {
    const d = doc.implementation.createHTMLDocument(); d.body.innerHTML = shell;
    if (dark) d.body.setAttribute('data-ds-dark-theme', '');
    for (const name of ['modal', 'global', 'rightfullscreen']) d.body.setAttribute('data-dsh-' + name, '0');
    d.body.setAttribute('data-dsh-pets', '1'); d.body.setAttribute('data-dsh-rightpanel', '1');
    return d;
  }
  const matchCache = new WeakMap();
  function matches(el, selector) {
    if (!matchCache.has(el)) matchCache.set(el, new Map());
    const cache = matchCache.get(el);
    if (!cache.has(selector)) {
      let hit = false;
      try { hit = el.matches(selector); } catch { /* unsupported selectors are not positive evidence */ }
      cache.set(selector, hit);
    }
    return cache.get(selector);
  }
  function winner(el, props, pseudo = '') {
    let best;
    for (const p of Array.isArray(props) ? props : [props]) for (const d of byProperty.get(p) || []) {
      if (d.ranges && (viewport === undefined || !contains(d.ranges, viewport))) continue;
      if (pseudo === d.pseudo && matches(el, d.base) && (!best || compare(d.rank, best.rank) > 0)) best = d;
    }
    return best;
  }
  function inherited(el, prop) {
    for (; el; el = el.parentElement) {
      const d = winner(el, prop);
      if (d && !/^(?:inherit|unset)$/i.test(d.value)) return {owner: el, d};
    }
  }
  // Custom properties inherit their *computed* value from the defining element. Support whole-
  // value var() aliases/fallbacks only; unknown CSS functions aren't guessed to be transparent.
  function resolve(el, value, seen = new Set()) {
    const v = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/i.exec(value || '');
    if (!v) return value;
    const ref = inherited(el, v[1]);
    if (!ref || seen.has(ref.d)) return resolve(el, v[2]?.trim(), seen);
    return resolve(ref.owner, ref.d.value, new Set([...seen, ref.d]));
  }
  function value(el, prop) {
    const ref = inherited(el, prop); return ref && resolve(ref.owner, ref.d.value);
  }
  const swatch = doc.createElement('i'); doc.body.append(swatch);
  const colors = new Map();
  function color(input) {
    if (!input || /^(?:currentcolor|inherit|unset|initial|revert(?:-layer)?)$/i.test(input)) return;
    if (!colors.has(input)) {
      swatch.style.color = ''; swatch.style.color = input;
      const rgb = swatch.style.color && dom.window.getComputedStyle(swatch).color;
      const m = /^rgba?\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)(?:,\s*([\d.]+))?\)$/.exec(rgb);
      colors.set(input, m ? {rgb: m.slice(1, 4).join(','), alpha: Number(m[4] ?? 1)} : undefined);
    }
    return colors.get(input);
  }
  return {fixture, matches, winner, value, color, inherited, widths: mediaWitnesses([...conditions.values()]),
    setWidth: px => { viewport = px; }, close: () => dom.window.close()};
}
