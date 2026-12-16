// Mounted inside the existing pet layer. A static texture wraps a rotating drum;
// neither the glass nor the snow needs a JS frame loop during idle rotation.
export function snowGlobe(doc, images, labels) {
  const win = doc.defaultView;
  const reduce = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const storageKey = 'my-cozy-dsh:globe-paused';
  let paused = false, available = false, animation, raf, clearTimer;
  try { paused = win.localStorage.getItem(storageKey) === '1'; } catch { /* private session */ }
  const root = doc.createElement('div');
  root.className = 'dsh-pets-bowl cozy-globe';
  root.innerHTML = `<button type="button" class="cozy-shake">
    <span class="cozy-glass" aria-hidden="true">
      <span class="cozy-orbit"></span><canvas width="1" height="1"></canvas>
      <span class="cozy-glint"></span>
    </span>
    <svg aria-hidden="true" class="cozy-shake-icon" viewBox="0 0 24 24">
      <path d="M4 8Q1 12 4 16M20 8Q23 12 20 16M7 18h10M8 15a5.7 5.7 0 1 1 8 0Z"/>
      <path d="M12 7.6v4.8M9.9 8.8l4.2 2.4m0-2.4-4.2 2.4"/>
    </svg></button>
    <button type="button" class="cozy-turn"><svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg></button>`;
  const shake = root.querySelector('.cozy-shake');
  const turn = root.querySelector('.cozy-turn');
  const drum = root.querySelector('.cozy-orbit');
  const glass = root.querySelector('.cozy-glass');
  const canvas = root.querySelector('canvas');
  const url = data => 'url("' + data + '")';
  root.querySelector('.cozy-glint').style.backgroundImage = url(images.crystal);
  // 2 half-circumferences, 8 facets each. Overlap by one screen pixel to
  // avoid antialiasing cracks. TranslateZ uses half of the actual globe width.
  for (let i = 0; i < 16; ++i) {
    const face = doc.createElement('span');
    face.style.transform = 'rotateY(' + ((i - 3.5) * 22.5) + 'deg) translateZ(var(--radius))';
    face.style.backgroundImage = url(images.village);
    face.style.backgroundPosition = ((i % 8) * 100 / 7) + '% center';
    drum.appendChild(face);
  }
  let ctx;
  function cancel() {
    if (raf) win.cancelAnimationFrame(raf);
    if (clearTimer) win.clearTimeout(clearTimer);
    animation?.cancel(); animation = null;
    clearTimer = raf = 0;
    ctx?.clearRect(0, 0, 1, 1);
    root.removeAttribute('data-snow');
  }
  function sync() {
    const lang = (doc.documentElement.lang || win.navigator.language || 'en').split(/[-_]/)[0];
    const words = labels[lang] || labels.en;
    const sleep = !available || doc.hidden || !!reduce?.matches;
    if (sleep) cancel();
    root.dataset.rest = String(sleep || paused);
    turn.hidden = !!reduce?.matches;
    turn.setAttribute('aria-label', paused ? words.play : words.pause);
    turn.querySelector('path').setAttribute('d', paused ? 'M7 4L19 12 7 20Z' : 'M8 5v14M16 5v14');
    shake.setAttribute('aria-label', words.shake);
  }
  function activate() {
    if (!available || doc.hidden) return;
    cancel();
    if (!ctx) {
      canvas.width = canvas.height = 256;
      ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(256, 256);
    }
    const still = !!reduce?.matches;
    root.dataset.snow = still ? 'still' : 'burst';
    if (!still && glass.animate) animation = glass.animate([
      {transform:'none'}, {transform:'rotate(-6deg)'}, {transform:'rotate(5deg)'},
      {transform:'rotate(-2deg)'}, {transform:'none'}
    ], {duration:360, easing:'ease-out'});
    const rand = Math.random;
    const flakes = Array.from({length:112}, () => {
      const x = .06 + rand() * .88;
      const y = .51 - Math.sqrt(.24 - (x-.5)**2) * (.21 + .77 * rand());
      return {x, y, from:.26 + rand()*.48, size:.004 + rand()**2*.011,
        delay:rand()*90, rise:220+rand()*390, fall:2200+rand()*3500,
        phase:rand()*6.28, drift:rand()*.079+.024};
    });
    const start = win.performance.now();
    let last = -100;
    function paint(now) {
      const t = now - start;
      if (!still) raf = win.requestAnimationFrame(paint);
      if (t - last < 1000/36) return;
      last = t;
      ctx.clearRect(0,0,1,1);
      let live = 0;
      ctx.fillStyle = '#fff';
      for (const f of flakes) {
        const age = t - f.delay;
        const u = still ? 1 : Math.min(1, Math.max(0,age/f.rise));
        const v = still ? (f.phase / 7) : Math.max(0,(age-f.rise)/f.fall);
        if (v >= 1) continue;
        ++live;
        const lift = 1-(1-u)**3;
        const x = f.from + (f.x-f.from)*lift + f.drift*Math.sin(f.phase+v*11)*v;
        const y = .82 + (f.y-.82)*lift + (.95-f.y)*v**1.22;
        ctx.globalAlpha = Math.min(1, u*6, (1-v)*5) * (.78+.21*Math.cos(v*9+f.phase));
        ctx.beginPath(); ctx.arc(x,y,f.size,0,Math.PI*2); ctx.fill();
      }
      if (!live) cancel();
      else if (!still && t > 650 && root.dataset.snow !== 'fall') root.dataset.snow = 'fall';
    }
    paint(start);
    if (still) clearTimer = win.setTimeout(cancel, 1400);
  }
  shake.addEventListener('click', activate);
  turn.addEventListener('click', () => {
    paused = !paused;
    try { win.localStorage.setItem(storageKey, paused ? '1' : '0'); } catch { /* optional */ }
    sync();
  });
  doc.addEventListener('visibilitychange', sync);
  reduce?.addEventListener?.('change', sync);
  sync();
  return {
    root,
    show(visible, diameter) {
      if (visible) {
        const radius = (diameter/2).toFixed(2)+'px';
        if (root.style.getPropertyValue('--radius') !== radius) {
          root.style.setProperty('--radius',radius);
          root.toggleAttribute('data-small', diameter < 72);
        }
      }
      if (visible !== available) { available = visible; sync(); }
    },
    dispose() {
      cancel();
      doc.removeEventListener('visibilitychange', sync);
      reduce?.removeEventListener?.('change', sync);
      root.remove();
    }
  };
}
