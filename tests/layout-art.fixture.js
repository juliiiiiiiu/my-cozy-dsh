// Numeric integration probes: the released client runs unchanged inside the repository's
// offline shell. Rectangles and canvas pixels below come from the engine, not mocks.
import { readFileSync } from 'node:fs';
import { shellHtml } from './dsh-shell.js';

function installProbes() {
  const q = (s, parent = document) => parent.querySelector(s);
  const rect = el => el.getBoundingClientRect();
  const relayout = () => window.dispatchEvent(new Event('resize'));
  const settings = q('#settings');
  settings.remove(); // Test absent and resident-but-hidden overlays separately.
  window.checkLayoutCase = async function (s) {
    const failures = [], findings = [], metrics = {};
    let assertions = 0;
    const check = (ok, name) => { assertions++; if (!ok) failures.push(name); };
    const probe = (ok, name) => { if (!ok) findings.push(name); };
    const center = q('[data-dsh-col="center"]'), home = q('.dsh-home-scene');
    const visibility = el => getComputedStyle(el).visibility;
    settings.remove();
    window.__setTracks(s.width < 850 ? 0 : 220, 0);
    window.__show(s.kind === 'home' || s.kind === 'home-space' || s.kind === 'resident-modal' ? 'hero' : 'chat');
    const scene = q(`.room-choice input[value="${s.scene}"]`);
    if (!scene.checked) scene.click();
    relayout();
    await Promise.all([...home.querySelectorAll('img')].map(img => img.decode()));
    check(innerWidth === s.width && innerHeight === s.height, 'fixture viewport is exact');
    check(document.body.dataset.cozyScene === s.scene, 'explicit scene independent of system date');

    if (s.kind === 'light' || s.kind === 'retained-card') {
      q(`input[name="dsh-light-mode"][value="${s.mode}"]`).click();
      const range = q('#dsh-light-range');
      range.value = s.size; range.dispatchEvent(new Event('input', { bubbles: true }));
      // Includes both narrow- and wide-header lamp scales. Never assert an
      // absolute screen coordinate for the pool; the composer can move.
      relayout();
      const flow = q('.dsh-lamp-flow'), beam = q('.dsh-lamp-beam'), c = rect(q('[data-composer-card]'));
      const bounds = rect(flow);
      check(bounds.width > 0 && bounds.height > 0 && flow.dataset.pool === 'desk', 'continuous field is mounted in active reply');
      check(visibility(beam) === 'hidden' && flow.dataset.mode === s.mode, 'no second independent beam');
      check(getComputedStyle(flow).pointerEvents === 'none', 'light does not intercept input');
      function sample() {
        const { width: w, height: h } = flow;
        const pixels = flow.getContext('2d').getImageData(0, 0, w, h).data;
        const r = rect(flow);
        let cardN = 0, cardMax = 0, lowerLight = 0, maxJump = 0, holes = 0;
        for (let y = 0; y < h; y++) {
          const py = r.top + (y + .5) * r.height / h;
          for (let x = 0; x < w; x++) {
            const px = r.left + (x + .5) * r.width / w, i = (y * w + x) * 4 + 3, a = pixels[i];
            if (px > c.left + 2 && px < c.right - 2 && py > c.top + 2 && py < c.bottom - 2) { cardN++; cardMax = Math.max(cardMax, a); }
            if (py > (r.top + c.top) / 2 && py < c.top - 6) lowerLight += a;
            if (y >= h / 4 && py < c.top - 6 && y < h - 1 && x > 0 && x < w - 1) {
              maxJump = Math.max(maxJump, Math.abs(a - pixels[i - 4]), Math.abs(a - pixels[i + w * 4]));
              if (!a && pixels[i - 4] > 8 && pixels[i + 4] > 8) holes++;
            }
          }
        }
        return {cardN, cardMax, lowerLight, maxJump, holes};
      }
      const initial = sample();
      check(initial.cardN > 0 && initial.cardMax === 0, 'sampled interior of the real composer is fully masked');
      check(initial.lowerLight > 0, 'lower reply area actually receives light');
      check(initial.holes === 0, 'no isolated zero-alpha holes inside the beam');
      // Original continuity harness threshold, only at its original viewport sizes.
      if (s.height === 1000 && [800, 1440].includes(s.width)) check(initial.maxJump <= 10, 'alpha step above composer ≤10/255');
      Object.assign(metrics, initial);
      if (s.kind === 'retained-card') {
        const hidden = document.createElement('section'); hidden.hidden = true;
        hidden.innerHTML = '<div data-composer-card></div>';
        const current = q('[data-composer-card]');
        q('#main').prepend(hidden); relayout();
        check(rect(current).top === c.top && rect(current).right === c.right, 'hidden sibling has zero layout impact');
        metrics.withHidden = sample().lowerLight;
        probe(metrics.withHidden === initial.lowerLight, 'GAP-LIGHT-ANCHOR');
        hidden.remove(); relayout();
        check(sample().lowerLight === initial.lowerLight, 'light restores when hidden sibling is removed');
        // A parked complete conversation is a different trap: its still-active
        // content marker, not just its card, precedes the active visible reply.
        hidden.setAttribute('data-conversation-content', ''); hidden.setAttribute('data-content-phase', 'active');
        hidden.innerHTML = '<div data-conversation-scroll><div data-chat-flow></div><div data-composer-seat><div data-composer-card></div></div></div>';
        q('#main').prepend(hidden); relayout();
        probe(flow.dataset.pool === 'desk' && sample().lowerLight === initial.lowerLight, 'GAP-LIGHT-ANCHOR:retained-content');
        hidden.remove(); relayout();
        check(flow.dataset.pool === 'desk' && sample().lowerLight === initial.lowerLight, 'removing parked session restores active response field');
      }
    } else if (s.kind === 'sidebar') {
      const frame = q('[data-dsh-frame]'), sidebar = q('[data-dsh-col="sidebar"]');
      const expand = document.createElement('button'); expand.textContent = '›'; expand.setAttribute('aria-label','Expand sidebar');
      expand.style.cssText = 'width:24px;height:24px;padding:0;display:block'; sidebar.prepend(expand);
      const screen = parseFloat(getComputedStyle(frame).getPropertyValue('--dsk-screen-margin'));
      try {
        for (const [mode, track] of [['expanded',180],['rail',52],['drawer',180],['expanded',180]]) {
          frame.toggleAttribute('data-sidebar-collapsed',mode === 'rail'); frame.toggleAttribute('data-sidebar-drawer', mode === 'drawer');
          window.__setTracks(track,0); relayout();
          const cs = getComputedStyle(sidebar), f = rect(frame), b = rect(expand), side = rect(sidebar);
          check(getComputedStyle(frame).paddingLeft === '0px' && getComputedStyle(frame).paddingRight === '0px', 'do not inflate viewport tracks with frame padding');
          check(f.left >= 0 && f.right <= innerWidth+1 && rect(center).right <= f.right+1, `frame and center stay inside viewport in ${mode}`);
          check(parseFloat(cs.marginLeft) === (mode === 'rail' ? 8 : screen) && parseFloat(cs.marginRight) === (mode === 'drawer' ? screen : 0), `margins belong to sidebar in ${mode}`);
          check(b.width >= 24 && b.left >= side.left && b.right <= side.right && expand.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)), `sidebar control is not clipped or intercepted in ${mode}`);
        }
      } finally { frame.removeAttribute('data-sidebar-collapsed'); frame.removeAttribute('data-sidebar-drawer'); expand.remove(); window.__setTracks(s.width < 850 ? 0 : 220,0); relayout(); }
    } else if (s.kind === 'lamp-anchor') {
      const main = q('#main'), header = q('header[data-window-drag]',main), lamp = q('.dsh-deco-lamp:not(.dsh-lamp-beam):not(.dsh-lamp-cutout)');
      const prev = main.style.width; main.style.width = s.panel + 'px'; relayout();
      check(Math.abs(rect(main).width-s.panel)<.1, 'test the actual pane width, not the window');
      check((lamp.style.left !== '') === (s.panel < 850), 'compact lamp rule uses the actual panel threshold');
      const baseY = rect(lamp).top + rect(lamp).width / 502 * 108;
      check(Math.abs(baseY-rect(header).bottom) <= 1, 'visible lamp base, not the bottom of the transparent canvas, meets header');
      main.style.width = prev; relayout();
    } else if (s.kind === 'header') {
      const header = q('#main header'), light = q('.dsh-light-ui');
      const target = document.createElement('button'); target.textContent = '非常长的原生操作 / Existing host action';
      check(getComputedStyle(light).display !== 'none', 'there is room for Adjust light before native controls expand');
      header.style.position = 'relative'; target.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      header.append(target); relayout();
      check(getComputedStyle(light).display === 'none', 'yield to native controls in a full header');
      const h = rect(target); check(target.contains(document.elementFromPoint(h.left+h.width/2, h.top+h.height/2)), 'native control wins hit test');
      target.remove(); relayout();
      check(getComputedStyle(light).display !== 'none', 'Adjust light returns when the header is clear');
    } else if (s.kind === 'tree') {
      const root = q('[data-dsh-sidebar]'), previous = Array.from(root.childNodes), style = root.style.cssText;
      const tree = q('.dsh-deco-tree'), project = document.createElement('div'), foot = document.createElement('div');
      root.replaceChildren(project, foot, tree);
      root.style.cssText = `position:relative;box-sizing:border-box;width:${s.rail}px!important;height:360px;padding:0;border:0`;
      project.className = '_projectRow_probe'; project.style.cssText = 'position:absolute;top:20px;height:20px;width:90px';
      foot.className = '_footArea_probe'; foot.style.cssText = `position:absolute;top:${40+12+s.gap+8}px;width:90px;height:20px`;
      const session = document.createElement('div'); session.className = '_sessionRow_probe';
      const enabled = s.rail >= 150 && s.gap >= 120;
      try {
        relayout();
        check(rect(root).width === s.rail && rect(foot).top - 8 - (rect(project).bottom + 12) === s.gap, 'measured rail width and clearance match inputs');
        check((getComputedStyle(tree).display !== 'none') === enabled, 'tree obeys both independent minimums');
        if (enabled) check(rect(tree).top >= rect(project).bottom + 11 && rect(tree).bottom <= rect(foot).top - 7, 'art stays between rows and account');
        root.append(session); relayout(); check(getComputedStyle(tree).display === 'none', 'any session row wins over spare space');
        session.remove(); relayout(); check((getComputedStyle(tree).display !== 'none') === enabled, 'removing final session restores correct decision');
      } finally { root.replaceChildren(...previous); root.style.cssText = style; relayout(); }
    } else {
      const art = [q('.dsh-home-chair'), q('.dsh-home-drawer')];
      if (s.kind === 'home') {
        check(visibility(home) === 'visible', 'hero art is present on a clear floor');
        const obstacles = [];
        for (const group of s.groups) {
          const a = rect(art[group]); check(a.width > 0 && a.height > 0, 'obstacle placed on decoded artwork');
          const button = document.createElement('button'); button.setAttribute('aria-label', 'Workspace action');
          button.style.cssText = `position:fixed;left:${a.left+a.width/2}px;top:${a.top+a.height/2}px;width:12px;height:12px;padding:0`;
          center.append(button); obstacles.push(button);
        }
        relayout();
        for (const [index, el] of art.entries()) check((visibility(el) === 'hidden') === s.groups.includes(index), `hide only intersecting hero group ${index}`);
        check(getComputedStyle(home).pointerEvents === 'none', 'hero art cannot capture a click');
        obstacles.forEach(el => el.remove()); relayout();
        check(art.every(el => visibility(el) === 'visible'), 'hidden groups return after controls leave');
      } else if (s.kind === 'home-space') {
        const card = q('#main [data-composer-card]'), bottom = Math.min(rect(center).bottom - 12, innerHeight - 12);
        card.style.cssText = `position:fixed;left:300px;width:320px;height:72px;box-sizing:border-box;top:${bottom-18-s.gap-72}px`;
        relayout(); check(Math.abs(bottom - 18 - rect(card).bottom - s.gap) < .1, 'measured hero clearance matches input');
        check((visibility(home) === 'visible') === (s.gap >= 124), 'omit below 40% scale, admit exact boundary');
      } else if (s.kind === 'resident-modal') {
        check(visibility(home) === 'visible', 'clear floor is initially visible');
        settings.hidden = true; document.body.append(settings); relayout();
        check(rect(settings).width === 0 && document.body.dataset.dshModal === '0', 'resident hidden dialog is not modal');
        probe(visibility(home) === 'visible', 'GAP-HERO-DIALOG');
        settings.hidden = false; relayout(); check(visibility(home) === 'hidden', 'open dialog must suppress hero');
        settings.remove(); relayout(); check(visibility(home) === 'visible', 'unmount restores hero art');
        const portal = document.createElement('div'); document.body.append(portal); portal.append(settings);
        for (const kind of ['hidden', 'display:none']) {
          if (kind === 'hidden') portal.hidden = true; else portal.style.display = 'none';
          relayout(); check(rect(settings).width === 0, 'ancestor actually hides the resident modal');
          probe(document.body.dataset.dshModal === '0' && visibility(home) === 'visible', `GAP-MODAL-ANCESTOR:${kind}`);
          portal.hidden = false; portal.style.display = 'contents'; relayout();
          check(document.body.dataset.dshModal === '1' && visibility(home) === 'hidden', 'display:contents must not hide a visible dialog');
        }
        settings.remove(); portal.remove(); relayout();
        const frame = q('[data-dsh-frame]'); frame.setAttribute('data-rightbar-fullscreen', ''); relayout();
        check(document.body.dataset.dshRightfullscreen === '1' && getComputedStyle(q('.dsh-deco-stage')).display === 'none', 'native fullscreen owns the scene');
        probe(visibility(home) === 'hidden' || getComputedStyle(home).display === 'none', 'GAP-HERO-FULLSCREEN');
        frame.removeAttribute('data-rightbar-fullscreen'); relayout();
        check(visibility(home) === 'visible', 'leaving fullscreen restores the floor');
      }
    }
    return {id: s.id, assertions, failures, findings, metrics};
  };
}

export function artFixture() {
  const js = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  const inline = text => `<script>${text.replace(/<\/script/gi, '<\\/script')}</script>`;
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'">`;
  const bootstrap = `window.__ModuleLoader__ = {load(def){window.fixturePlugin=def}};`;
  const run = `window.fixturePlugin.factory().apply({effect(fn){window.disposeFixture=fn()}}); (${installProbes})();`;
  const html = shellHtml().replace('<head>', '<head>'+csp).replace('</body>', () => inline(bootstrap)+inline(js)+inline(run)+'</body>');
  const cases = [];
  const add = (kind, width, height, extra = {}) => {
    for (const scene of ['classic','christmas']) cases.push({id: `${scene}-${kind}-${cases.length+1}`, kind, scene, width, height, ...extra});
  };
  for (const [w,h] of [[390,844],[800,1000],[1440,1000]]) for (const mode of ['warm','white','rainbow']) for (const size of [50,150]) add('light',w,h,{mode,size});
  for (const rail of [149,150,151]) for (const gap of [119,120,121]) add('tree',1280,800,{rail,gap});
  for (const groups of [[],[0],[1],[0,1]]) add('home',1280,800,{groups});
  for (const gap of [123,124,125]) add('home-space',1280,800,{gap});
  for (const width of [320,1440]) add('sidebar',width,800);
  for (const panel of [849,850,851]) add('lamp-anchor',1440,900,{panel});
  add('header',1280,800);
  add('resident-modal',1280,800);
  add('retained-card',1280,800,{mode:'warm',size:100});
  return {html, cases};
}
