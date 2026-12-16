// The existing desk tick also runs after a sleeping tab wakes. Resolve local
// civil dates there, without a second interval or a 24-hour DST assumption.
export function holidayToday(date = new Date()) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return day >= 1215 || day <= 103;
}

export function roomSettings(doc, images, button, panel, tick, inSeason) {
  const win = doc.defaultView;
  const storageKey = 'my-cozy-dsh:room-scene';
  const modes = ['auto', 'classic', 'christmas'];
  const valid = value => modes.includes(value) ? value : 'auto';
  let mode = 'auto', language, season, copy;
  try { mode = valid(win.localStorage.getItem(storageKey)); } catch { /* session only */ }
  const words = {
    zh: {title:'房间设置', scene:'场景', auto:'自动跟随节日', classic:'经典版', christmas:'圣诞限定',
      winter:'圣诞版将于 1 月 4 日切回经典版', normal:'12 月 15 日自动切换至圣诞版', schedule:'12 月 15 日至 1 月 3 日使用圣诞版',
      light:'灯光', color:'灯光颜色', warm:'暖光', white:'白光', rainbow:'彩虹', size:'光束大小', transparency:'透明度'},
    en: {title:'Room settings', scene:'Scene', auto:'Follow holidays', classic:'Classic', christmas:'Christmas',
      winter:'Back to Classic on Jan 4', normal:'Christmas starts Dec 15', schedule:'Christmas: Dec 15 to Jan 3',
      light:'Light', color:'Light color', warm:'Warm', white:'White', rainbow:'Rainbow', size:'Beam size', transparency:'Transparency'}
  };
  button.innerHTML = `<svg class="room-gear" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" fill="none">
    <path d="M10.2 2h3.6l.6 2.3 1.4.5 2-1.1 2.5 2.5-1.1 2 .5 1.4 2.3.6v3.6l-2.3.6-.5 1.4 1.1 2-2.5 2.5-2-1.1-1.4.5-.6 2.3h-3.6l-.6-2.3-1.4-.5-2 1.1-2.5-2.5 1.1-2-.5-1.4-2.3-.6v-3.6l2.3-.6.5-1.4-1.1-2 2.5-2.5 2 1.1 1.4-.5Z"/>
    <circle cx="12" cy="12" r="3.6"/>
  </svg>`;
  panel.id = 'dsh-light-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'group');
  panel.innerHTML = `<div class="room-scroll">
    <fieldset class="room-scenes"><legend data-word="scene"></legend>
    ${modes.map(id => `<label class="room-choice"><img alt="" draggable="false"><span><strong data-word="${id}"></strong>${id==='auto'?'<small id="cozy-room-date"></small>':''}</span><input type="radio" name="cozy-room" value="${id}" aria-labelledby="cozy-room-${id}" ${id==='auto'?'aria-describedby="cozy-room-date"':''}></label>`).join('')}
    </fieldset>
    <label class="dsh-light-heading"><strong data-word="light"></strong><input type="checkbox" role="switch"></label>
    <fieldset class="room-color"><legend data-word="color"></legend><div class="dsh-light-modes">
    ${['warm','white','rainbow'].map(id => `<label><input type="radio" name="dsh-light-mode" value="${id}"><span data-word="${id}"></span></label>`).join('')}
    </div></fieldset>
    <label class="dsh-light-range-label" for="dsh-light-range"><span data-word="size"></span><output for="dsh-light-range"></output></label>
    <input id="dsh-light-range" type="range" min="50" max="150" step="5">
    <label class="dsh-light-range-label" for="dsh-light-transparency"><span data-word="transparency"></span><output for="dsh-light-transparency"></output></label>
    <input id="dsh-light-transparency" type="range" min="0" max="100" step="5">
    <div class="room-updates">
      <label><strong></strong><input type="checkbox" role="switch"></label>
      <div><small></small><button class="cozy-check" type="button"></button></div>
      <p role="status"></p>
      <div><button class="cozy-open" type="button" hidden></button><a target="_blank" rel="noopener noreferrer" hidden></a></div>
    </div>
  </div>`;
  const radios = panel.querySelectorAll('input[name="cozy-room"]');
  const hint = panel.querySelector('#cozy-room-date');
  for (const radio of radios) {
    const label = radio.parentElement;
    label.querySelector('img').src = images['room-' + radio.value];
    label.querySelector('strong').id = 'cozy-room-' + radio.value;
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      mode = radio.value;
      try { win.localStorage.setItem(storageKey, mode); } catch { /* session only */ }
      tick();
    });
  }
  function onStorage(event) {
    if (event.key !== storageKey && event.key !== null) return;
    mode = valid(event.newValue);
    tick();
  }
  win.addEventListener('storage', onStorage);
  function refresh() {
    const lang = /^zh\b/i.test(doc.documentElement.lang || win.navigator.language) ? 'zh' : 'en';
    const today = inSeason();
    if (lang !== language) {
      language = lang;
      copy = words[lang];
      button.title = copy.title;
      button.setAttribute('aria-label', copy.title);
      panel.setAttribute('aria-label', copy.title);
      for (const node of panel.querySelectorAll('[data-word]')) node.textContent = copy[node.dataset.word];
      season = undefined;
    }
    if (season !== today || panel.dataset.mode !== mode) {
      season = today;
      hint.textContent = mode !== 'auto' ? copy.schedule : season ? copy.winter : copy.normal;
    }
    if (panel.dataset.mode !== mode) {
      panel.dataset.mode = mode;
      for (const radio of radios) radio.checked = radio.value === mode;
    }
    return mode === 'auto' ? today : mode === 'christmas';
  }
  const scroll = panel.querySelector('.room-scroll');
  let previousSize;
  function position() {
    const r = button.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    const width = panel.offsetWidth;
    const top = Math.round(r.bottom) + 9;
    const left = Math.round(Math.max(8, Math.min(mid-width/2, win.innerWidth-width-8)));
    panel.style.left = left+'px';
    panel.style.top = top+'px';
    panel.style.setProperty('--tip', (mid-left)+'px');
    panel.style.setProperty('--available', Math.max(0, win.innerHeight-top-12)+'px');
    // Keep the keyboard target visible on reflow without fighting manual scroll
    // on the desk's periodic repositioning ticks. Only scroll our own panel.
    const size = [scroll.clientWidth, scroll.clientHeight, scroll.scrollHeight].join(':');
    const active = doc.activeElement;
    if (previousSize !== size && scroll.contains(active)) {
      const view = scroll.getBoundingClientRect();
      const box = active.getBoundingClientRect();
      if (box.bottom > view.bottom - 4) scroll.scrollTop += box.bottom - view.bottom + 4;
      else if (box.top < view.top + 4) scroll.scrollTop += box.top - view.top - 4;
    }
    previousSize = size;
  }
  return {
    refresh, position,
    open() {
      refresh();
      position();
      scroll.scrollTop = 0;
      const current = panel.querySelector('.room-choice input:checked');
      current.focus({preventScroll:true});
      current.parentElement.scrollIntoView?.({block:'nearest', inline:'nearest'});
    },
    updateLight() {
      for (const input of panel.querySelectorAll('input[type=range]')) {
        input.style.setProperty('--fill', 100*(input.value-input.min)/(input.max-input.min)+'%');
        input.setAttribute('aria-valuetext', input.value+'%');
      }
    },
    dispose() { win.removeEventListener('storage', onStorage); }
  };
}
