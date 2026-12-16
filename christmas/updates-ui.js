// Embedded by scripts/build.js. Only the Host reads release metadata. The
// client receives a version and source, never executable code or remote copy.
export function updateNotices(ctx, version, messages, panel, gear, template, closePanel) {
  const doc = panel.ownerDocument, win = doc.defaultView;
  const key = 'my-cozy-dsh:updates:', cache = 'check:' + version;
  const day = 86400000;
  const get = k => { try { return win.localStorage.getItem(key+k); } catch { return null; } };
  const put = (k,v) => { try { win.localStorage.setItem(key+k,v); } catch { /* private window */ } };
  let enabled = get('off') !== '1', request, disposed, next = 0, language;
  let latest, source, status, offered, suppressStar = false;
  const root = panel.querySelector('.room-updates');
  const toggle = root.querySelector('input'), check = root.querySelector('.cozy-check');
  const action = root.querySelector('.cozy-open'), result = root.querySelector('[role=status]');
  const release = root.querySelector('a');
  const note = template.cloneNode(true);
  note.dataset.update = '';
  note.querySelector('.dsh-star-icon').remove();
  const compact = doc.createElement('span');
  compact.className = 'cozy-version';
  note.querySelector('.dsh-star-copy').after(compact);
  const button = note.querySelector('.dsh-star-action'), close = note.querySelector('.dsh-star-close');
  function navigation() {
    try { return ctx.get?.('pluginNavigation'); } catch { return null; }
  }
  function render() {
    language = /^zh\b/i.test(doc.documentElement.lang || win.navigator.language) ? 'zh' : 'en';
    const t = messages[language];
    if (latest && !note.isConnected) template.after(note);
    const nav = latest && navigation();
    const method = source === 'registry' ? 'openBundle' : 'openList';
    const route = typeof nav?.[method] === 'function' ? source : 'manual';
    const label = route === 'registry' ? t.open : route === 'git' ? t.list : t.release;
    toggle.checked = enabled;
    root.querySelector('strong').textContent = t.toggle;
    root.querySelector('small').textContent = `${t.current} ${version}`;
    check.textContent = request ? t.checking : t.check;
    check.setAttribute('aria-disabled', String(!!request));
    action.hidden = !latest;
    action.textContent = label;
    release.hidden = !latest || route === 'manual';
    release.textContent = 'GitHub';
    if (latest) release.href = 'https://github.com/juliiiiiiiu/my-cozy-dsh/releases/tag/v' + latest;
    const description = latest ? `v${latest} · ${t[route]}` : '';
    result.textContent = status === 'error' ? t.error : description || t[status] || '';
    gear.toggleAttribute('data-update', !!latest && enabled);
    if (latest && enabled) gear.setAttribute('aria-description', description);
    else gear.removeAttribute('aria-description');
    note.setAttribute('aria-label', t.title);
    close.setAttribute('aria-label', t.close);
    note.querySelector('.dsh-star-title').textContent = t.title;
    note.querySelector('.dsh-star-copy').textContent = description;
    compact.textContent = latest ? `${t.compact} v${latest}` : '';
    note.querySelector('.dsh-star-label').textContent = route === 'git' ? t.how : label;
    if (!enabled || latest !== offered) note.hidden = true;
  }
  function dismiss(restore = false) {
    const focus = restore && note.contains(doc.activeElement);
    if (!note.hidden) note.hidden = true;
    if (focus && gear.getClientRects().length) gear.focus({preventScroll:true});
  }
  function open() {
    if (!latest) return;
    dismiss();
    const nav = navigation();
    try {
      if (source === 'registry' && nav?.openBundle) nav.openBundle('my-cozy-dsh');
      else if (source === 'git' && nav?.openList) nav.openList();
      else { release.click(); return; }
      closePanel(false);
    } catch { release.click(); }
  }
  function focusUpdate() {
    if (!latest || panel.hidden) return;
    action.focus({preventScroll:true});
    action.scrollIntoView?.({block:'nearest'});
  }
  action.onclick = open;
  button.onclick = () => {
    if (source === 'git' && navigation()?.openList && gear.getClientRects().length) {
      gear.click();
    } else open();
  };
  close.onclick = () => dismiss(true);
  function read(data) {
    if (!['registry','git','manual'].includes(data?.source)) return false;
    if (data.latest !== null) {
      if (typeof data.latest !== 'string' || !/^(0|[1-9]\d{0,14})(\.(0|[1-9]\d{0,14})){2}$/.test(data.latest)) return false;
      const current = version.split('.');
      const diff = data.latest.split('.').map((v,i)=>Number(v)-Number(current[i])).find(n=>n!==0);
      if (!(diff > 0)) return false;
    }
    latest = data.latest; source = data.source; status = latest ? '' : 'latest';
    if (latest) suppressStar = true;
    return true;
  }
  function restore() {
    let data;
    try { data = JSON.parse(get(cache)); } catch { return; }
    if (!Number.isFinite(data?.at)) return;
    const age = Date.now() - data.at;
    if (!(age >= 0 && age < day)) return;
    next = data.at + day;
    if (enabled) read(data);
  }
  async function run(force) {
    if (disposed || request) return;
    const controller = new win.AbortController();
    request = controller;
    const at = Date.now();
    next = at + day;
    put(cache, JSON.stringify({at}));
    status = ''; latest = null; source = undefined; render();
    const timer = win.setTimeout(()=>controller.abort(),15000);
    try {
      const response = await win.fetch('/api/my-cozy-dsh/updates', {
        credentials:'same-origin', cache:'no-store', signal:controller.signal,
        headers:{'x-my-cozy-dsh-action':force ? 'manual' : 'check'}
      });
      const data = response.ok && await response.json();
      if (disposed || request !== controller) return;
      if (!read(data)) throw Error('Unavailable');
      // A result explicitly requested in settings does not need a second announcement.
      if (force && latest && !panel.hidden) put('seen', latest);
    } catch {
      if (force && request === controller) status = 'error';
    } finally {
      win.clearTimeout(timer);
      if (!disposed && request === controller) {
        // The Host's shared window starts after its lookup settles, not before.
        const done = Date.now();
        next = done + day;
        put(cache, JSON.stringify({at:done,latest,source}));
        request = null; render();
      }
    }
  }
  function setEnabled(on) {
    enabled = on;
    if (!on) {
      request?.abort(); request = null; latest = null; status = '';
    } else restore();
    render();
  }
  toggle.onchange = () => { put('off', toggle.checked ? '0' : '1'); setEnabled(toggle.checked); };
  check.onclick = () => run(true);
  function storage(e) {
    if (e.key === key+'off' || e.key === null) setEnabled(e.newValue !== '1');
    if (e.key === key+cache && enabled && !request) { restore(); render(); }
  }
  win.addEventListener('storage',storage);
  restore(); render();
  return {
    note, dismiss, focusUpdate,
    refresh() {
      if ((language === 'zh') !== /^zh\b/i.test(doc.documentElement.lang || win.navigator.language)) render();
      if (enabled && !doc.hidden && !doc.body.hasAttribute('data-ds-dark-theme') &&
          Date.now() >= next && typeof ctx.get === 'function') run(false);
    },
    get suppressStar() { return suppressStar || !!request; },
    get ready() {
      return enabled && latest && (!note.hidden || (offered !== latest && get('seen') !== latest));
    },
    shown() { if (offered !== latest) { offered = latest; put('seen', latest); } },
    dispose() {
      disposed = true; request?.abort(); note.remove();
      win.removeEventListener('storage',storage);
    }
  };
}
