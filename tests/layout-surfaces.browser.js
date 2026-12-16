/* Standalone offline integration spec, intentionally outside npm's *.test.js glob.
 * node --test tests/layout-surfaces.browser.js
 * COZY_LAYOUT_STRICT=1 turns the known, still-executed TODOs into hard failures.
 * LAYOUT_SURFACES_VARIANT=candidate runs the SAME strict checks with test-only proposals.
 * An optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH must point to a dedicated test binary.
 * No real React/DSH shell, OS text accessibility setting, touch device, AT or visual audit.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { frames, launchLayoutEngine, mountRelease, openFixture, variant } from './layout-surfaces.fixture.js';

const sizes = [[320, 568], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]];
const strict = process.env.COZY_LAYOUT_STRICT === '1' || variant === 'candidate';
let browser;
before(async () => {
  browser = await launchLayoutEngine();
  console.log(`Offline Chromium ${browser.version()} | ${variant} | ${strict ? 'strict' : 'known TODOs execute'}`);
});
after(async () => { if (browser) await browser.close(); });
const known = (condition, issue) => condition && !strict ? { todo: `Confirmed in release: ${issue}; rerun COZY_LAYOUT_STRICT=1` } : {};
const measure = page => page.evaluate(() => window.layoutFixture.metrics());
const near = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `${label}: got ${actual}, expected ${expected} ± ${tolerance}`);
const clear = 'rgba(0, 0, 0, 0)';

// Test the renderer's actual target at document coordinates; no forced clicks or DOM .click().
async function hit(locator) {
  const reading = await locator.evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const target = document.elementFromPoint(x, y);
    return { x, y, target: target?.id || target?.tagName, hit: r.width > 0 && r.height > 0 && el.contains(target) };
  });
  assert.ok(reading.hit, `expected ${locator} at its center: ${JSON.stringify(reading)}`);
  return reading;
}

async function clickAt(page, locator) {
  const { x, y } = await hit(locator);
  await page.mouse.click(x, y);
}

function layout(m, { width, height, fontPercent }) {
  assert.deepEqual([m.width, m.height], [width, height]);
  assert.equal(m.rootFont, fontPercent === 200 ? '32px' : '16px');
  assert.ok(m.pageWidth <= width + 1 && m.portScrollWidth <= m.portWidth + 1,
    `horizontal overflow: document ${m.pageWidth}/${width}, port ${m.portScrollWidth}/${m.portWidth}`);
  for (const sample of [m.en, m.zh]) {
    assert.equal(sample.font, m.rootFont, 'host prose responds to simulated root text size');
    assert.ok(sample.lines >= 2, 'actual wrapped text fragments, not a zero-size sentinel');
    assert.ok(sample.minX >= sample.box.x - 1 && sample.maxX <= sample.box.right + 1,
      `line fragments escape their paragraph: ${JSON.stringify(sample)}`);
  }
  assert.ok(m.port.height > 0 && m.draft.width > 0 && m.draft.height > 0);
  assert.ok(m.draft.x >= 0 && m.draft.right <= width + 1 && m.draft.y >= 0 && m.draft.bottom <= height + 1,
    `composer input clipped: ${JSON.stringify(m.draft)}`);
  for (const consumer of [m.flow, m.composer]) {
    assert.equal(consumer.user, ''); assert.equal(consumer.content, '72%');
    near(consumer.box.width, consumer.available * .72, 1, 'first-use host width reaches consumer');
  }
  assert.equal(m.stored, null, 'mount does not manufacture a native width preference');
}

function luminance(rgb) {
  // Only a SOLID, resolved sRGB text/surface pair, never wallpaper or image contrast.
  const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
  assert.ok(m, `expected opaque sRGB, got ${rgb}`);
  const channels = m.slice(1).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}

async function overlay(page, kind, themed) {
  await page.evaluate(kind => window.layoutFixture.layer(kind), kind);
  if (themed && kind === 'modal') await page.waitForFunction(() => document.body.dataset.dshModal === '1');
  const sample = await page.evaluate(() => {
    const css = selector => getComputedStyle(document.querySelector(selector));
    return { sheet: css('.sheet').backgroundColor, nested: css('.sheet span').backgroundColor,
      text: css('.sheet span').color, outside: css('#shell-surface').backgroundColor, scrim: css('.scrim').backgroundColor,
      dialog: !!document.querySelector('[role=dialog]'), stage: document.querySelector('.dsh-deco-stage') && css('.dsh-deco-stage').display };
  });
  assert.equal(sample.dialog, kind === 'modal');
  assert.equal(sample.nested, sample.sheet, 'base token reaches nested sheet content');
  const [a, b] = [sample.text, sample.nested].map(luminance).sort((a, b) => b - a);
  assert.ok((a + .05) / (b + .05) >= 4.5, `solid sample text/surface contrast: ${sample.text} / ${sample.nested}`);
  if (themed && kind === 'modal') assert.equal(sample.stage, 'none');
  await clickAt(page, page.getByRole('textbox', { name: 'Sheet input' }));
  await page.keyboard.insertText('Remote 远程');
  assert.equal(await page.locator('.sheet-input').inputValue(), 'Remote 远程');
  await clickAt(page, page.getByRole('button', { name: 'Close', exact: true }));
  assert.equal(await page.locator('.scrim').count(), 0);
  if (themed && kind === 'modal') await page.waitForFunction(() => document.body.dataset.dshModal === '0');
  return sample;
}

async function observe(page, options, themed) {
  const m = await measure(page);
  layout(m, options);
  await clickAt(page, page.getByRole('textbox', { name: 'Message' }));
  await page.keyboard.press('Home');
  await page.keyboard.insertText(themed ? '主题 Theme' : '宿主 Host');
  assert.ok((await page.locator('#draft').inputValue()).startsWith(themed ? '主题 Theme' : '宿主 Host'));
  await page.evaluate(() => { document.getElementById('port').scrollTop = 96; });
  const bar = await page.evaluate(() => {
    const el = id => document.getElementById(id), pin = el('pin'), plain = el('static-row');
    const swatch = document.createElement('i'); swatch.style.backgroundColor = 'var(--dsk-surface-paper)';
    document.body.append(swatch); const paper = getComputedStyle(swatch).backgroundColor; swatch.remove();
    return { scroll: el('port').scrollTop, offset: pin.getBoundingClientRect().top - el('port').getBoundingClientRect().top,
      position: getComputedStyle(pin).position, z: getComputedStyle(pin).zIndex, pin: getComputedStyle(pin).backgroundColor,
      tagged: pin.hasAttribute('data-dsh-sticky-bar'), plain: getComputedStyle(plain).backgroundColor,
      plainTagged: plain.hasAttribute('data-dsh-sticky-bar'), wrapperTagged: el('wrapper').hasAttribute('data-dsh-sticky-bar'),
      wrapper: getComputedStyle(el('wrapper')).display, paper };
  });
  assert.ok(bar.scroll > 0); near(bar.offset, 0, 1, 'bar stays pinned while content scrolls');
  assert.equal(bar.position, 'sticky'); assert.equal(bar.tagged, themed);
  assert.equal(bar.plainTagged, false); assert.equal(bar.wrapperTagged, false); assert.equal(bar.wrapper, 'contents');
  const taps = await page.evaluate(() => window.layoutFixture.taps());
  await clickAt(page, page.getByRole('tab', { name: 'Chat / 会话' }));
  assert.equal(await page.evaluate(() => window.layoutFixture.taps()), taps + 1);
  const modal = await overlay(page, 'modal', themed), remote = await overlay(page, 'remote', themed);
  await page.evaluate(() => { document.getElementById('port').scrollTop = 0; });
  return { m, bar, modal, remote };
}

for (const [width, height] of sizes) for (const fontPercent of [100, 200]) for (const dark of [false, true]) {
  test(`contract: ${width}×${height}, root ${fontPercent}%, ${dark ? 'dark' : 'light'} — EN+中文, native width, sticky, modal, Remote, input`, async t => {
    const options = { width, height, fontPercent, dark }, page = await openFixture(t, browser, options);
    const host = await observe(page, options, false);
    await mountRelease(page);
    const theme = await observe(page, options, true);
    assert.equal(theme.bar.plain, host.bar.plain); assert.equal(theme.bar.z, host.bar.z);
    if (!dark) luminance(theme.bar.paper); // a missing/unresolved token must not compare equal by accident
    assert.equal(theme.bar.pin, dark ? host.bar.pin : theme.bar.paper);
    for (const kind of ['modal', 'remote']) {
      assert.equal(theme[kind].scrim, host[kind].scrim, 'theme does not recolor the host scrim');
      assert.equal(theme[kind].outside, dark ? host[kind].outside : clear, 'paper may not leak into the shell');
      assert.equal(theme[kind].sheet, dark ? host[kind].sheet : theme.bar.paper);
    }
    const stage = page.locator('.dsh-deco-stage');
    assert.equal(await stage.isVisible(), !dark, 'art is absent in dark, present in the light chat');
    if (dark) assert.equal(await page.locator('.dsh-light-trigger').isVisible(), false);
  });
}

async function nativeSequence(t, width, saved, themed) {
  const p = await openFixture(t, browser, { width, height: 768 });
  if (saved !== null) await p.evaluate(value => localStorage.setItem('dsh.conversation.contentWidth', value), saved);
  await p.evaluate(() => window.layoutFixture.widthInput());
  if (themed) await mountRelease(p);
  const slider = p.getByRole('slider', { name: 'Host width signal' });
  async function readWidth(stored) {
    const m = await measure(p), percent = Number(stored ?? 72);
    assert.equal(m.stored, stored); assert.equal(m.input, String(percent));
    for (const c of [m.flow, m.composer]) {
      assert.equal(c.content, `${percent}%`); assert.equal(c.user, stored === null ? '' : `${percent}%`);
      near(c.box.width, c.available * percent / 100, 1, 'inherited width reaches transcript and composer');
    }
    return { stored: m.stored, input: m.input, content: m.flow.content, user: m.composer.user };
  }
  const initial = await readWidth(saved);
  await slider.focus(); await p.keyboard.press('ArrowRight');
  const first = await readWidth(String(Number(initial.input) + 1)); // first input cannot jump to a theme baseline
  const r = await slider.boundingBox(), x = r.x + r.width * (Number(first.input) - 50) / 40, y = r.y + r.height / 2;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 12, y, { steps: 4 }); await p.mouse.up();
  const changed = await slider.inputValue(); assert.ok(Number(changed) > Number(first.input), 'a pointer drag changed the native range');
  const drag = await readWidth(changed);
  await p.reload(); await p.evaluate(() => window.layoutFixture.widthInput());
  if (themed) await mountRelease(p);
  const reload = await readWidth(changed);
  return { initial, first, drag, reload };
}
for (const width of [320, 1440]) for (const saved of [null, '61']) {
  test(`contract: ${width}px host-owned preference ${saved === null ? 'first use' : 'already stored'}; first step, pointer drag and reload`, async t => {
    const host = await nativeSequence(t, width, saved, false), theme = await nativeSequence(t, width, saved, true);
    assert.deepEqual(theme, host);
  });
}

// Check actual keyboard traversal, not just an enabled element with a tabindex.
async function tabsTo(page, selector) {
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(s => document.activeElement?.matches(s), selector)) return true;
  }
  return false;
}

test('contract: desktop art passes a pointer to a lower host target; actual controls remain keyboard-operable', async t => {
  const p = await openFixture(t, browser); await mountRelease(p);
  const art = await p.evaluate(() => {
    const q = s => document.querySelector(s), shelf = q('.dsh-deco-shelf');
    const r = shelf.getBoundingClientRect(), b = document.createElement('button'); b.id = 'under-art'; b.textContent = '•';
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    // Insert BELOW the real stage, at a point inside the real art box. No pointer-events overrides.
    b.style.cssText = `position:fixed;left:${x-12}px;top:${y-12}px;width:24px;height:24px;z-index:10;padding:0`;
    b.onclick = () => { b.dataset.pressed = 'yes'; }; q('[data-dsh-frame]').prepend(b);
    const selectors = ['.dsh-deco-stage', '.dsh-deco-shelf', '.dsh-deco-vine', '.dsh-lamp-cutout', '.dsh-lamp-beam', '.dsh-lamp-flow', '.dsh-frame-lines', '.dsh-pets'];
    return { paintedBox: r.width > 0 && r.height > 0, stageAbove: Number(getComputedStyle(q('.dsh-deco-stage')).zIndex) > 10,
      passive: selectors.map(s => [s, getComputedStyle(q(s)).pointerEvents, q(s).tabIndex]),
      alt: Array.from(q('.dsh-deco-stage').querySelectorAll('img'), img => img.alt),
      controlsExposed: !q('.dsh-vine-close').closest('[aria-hidden="true"], [inert]') };
  });
  assert.ok(art.paintedBox && art.stageAbove && art.controlsExposed);
  assert.ok(art.alt.length > 0 && art.alt.every(a => a === ''));
  for (const [s, pe, index] of art.passive) { assert.equal(pe, 'none', s); assert.equal(index, -1, s); }
  await clickAt(p, p.locator('#under-art')); assert.equal(await p.locator('#under-art').getAttribute('data-pressed'), 'yes');
  assert.ok(await tabsTo(p, '.dsh-vine-close'), 'wide-screen vine control reached by Tab');
  await p.keyboard.press('Enter'); assert.equal(await p.getByRole('button', { name: 'Show hanging plant' }).isVisible(), true);
  assert.ok(await tabsTo(p, '.dsh-light-trigger'), 'lamp control reached by Tab');
  await p.keyboard.press('Enter');
  if (await p.locator('.room-scenes').count()) {
    assert.equal(await p.locator('.room-scenes input:checked').evaluate(el => el === document.activeElement), true);
    await p.keyboard.press('Tab');
  }
  const light = p.locator('.dsh-light-heading').getByRole('switch');
  assert.equal(await light.evaluate(el => el === document.activeElement), true);
  await p.keyboard.press('Space'); assert.equal(await light.isChecked(), false);
  await p.locator('#dsh-light-transparency').focus(); await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('#dsh-light-transparency').inputValue(), '5');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.dsh-light-trigger').getAttribute('aria-expanded'), 'false');
  assert.equal(await p.locator('.dsh-light-trigger').evaluate(el => el === document.activeElement), true);
});

for (const dark of [false, true]) {
  test(`scale: ${dark ? 'dark' : 'light'} host tab retains root-relative text and line scaling`, known(true, 'fixed-pixel tab text'), async t => {
    const p = await openFixture(t, browser, { dark });
    async function pair() {
      const results = [];
      for (const fontPercent of [100, 200]) {
        await p.evaluate(o => window.layoutFixture.configure(o), { fontPercent, dark });
        results.push(await p.locator('#tab').evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).lineHeight].map(parseFloat)));
      }
      return results;
    }
    const host = await pair(); await mountRelease(p); const themed = await pair();
    // Text metrics alone can pass even though a fixed tab box clips the lines.
    // At 200% constrain the port, use long real text, and hit the rendered button.
    await p.setViewportSize({ width: 320, height: 568 }); await frames(p);
    const tabBounds = await p.locator('#tab').evaluate(el => {
      el.textContent = '回到这次对话与检查器 / Return to the active conversation';
      const r = el.getBoundingClientRect(), text = document.createRange(); text.selectNodeContents(el);
      const lines = [...text.getClientRects()];
      return {lines: lines.length, fits: lines.every(line => line.left >= r.left-1 && line.right <= r.right+1 && line.top >= r.top-1 && line.bottom <= r.bottom+1),
        noOverflow: el.closest('.port').scrollWidth <= el.closest('.port').clientWidth+1};
    });
    assert.ok(tabBounds.lines > 1 && tabBounds.fits && tabBounds.noOverflow, `long enlarged tab: ${JSON.stringify(tabBounds)}`);
    await clickAt(p, p.locator('#tab')); assert.equal(await p.evaluate(() => window.layoutFixture.taps()), 1);
    for (let i = 0; i < 2; i++) near(themed[1][i] / themed[0][i], host[1][i] / host[0][i], .02,
      `100%→200% (font-size,line-height), host=${JSON.stringify(host)}, theme=${JSON.stringify(themed)}`);
  });
}

const panelSizes = [...sizes, [479, 736], [480, 736], [481, 736]];
for (const [width, height] of panelSizes) for (const fontPercent of [100, 200]) {
  test(`panel: ${width}×${height}, root ${fontPercent}% opened light controls fit viewport`, known(width === 320, 'light panel extends left of 320px viewport'), async t => {
    const p = await openFixture(t, browser, { width, height, fontPercent });
    const trigger = p.getByRole('button', { name: /Adjust light|Room settings|房间设置/ });
    assert.equal(await trigger.count(), 0);
    await mountRelease(p); await clickAt(p, trigger);
    const box = await p.locator('.dsh-light-panel').boundingBox(), button = await p.locator('.dsh-light-trigger').boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0 && box.y >= button.y + button.height,
      `panel must open below trigger: ${JSON.stringify({ box, button })}`);
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
      `opened panel outside ${width}×${height}: ${JSON.stringify(box)}`);
    const room = await p.locator('.room-scenes').count();
    if (room) near(box.x, Math.max(8, Math.min(button.x + button.width/2 - box.width/2, width - box.width - 8)), 1, 'popover anchored to the house');
    else if (width === 481) near(Math.min(Math.abs(box.x - button.x), Math.abs(box.x + box.width - button.x - button.width)), 0, 1,
      'outside the candidate breakpoint the panel returns to its trigger edge');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'open panel must not widen document');
    const light = p.locator('.dsh-light-heading').getByRole('switch');
    if (room) await light.scrollIntoViewIfNeeded();
    await clickAt(p, light); assert.equal(await light.isChecked(), false);
    if (room) await p.locator('#dsh-light-transparency').scrollIntoViewIfNeeded();
    await hit(p.locator('#dsh-light-transparency'));
    await p.keyboard.press('Escape'); assert.equal(await p.locator('.dsh-light-panel').isVisible(), false);
  });
}

for (const width of [899, 900, 901]) for (const collapsed of [false, true]) {
  const pref = collapsed ? 'collapsed' : 'open';
  test(`vine: ${width}px, ${pref}; artwork, pointer target, tab stop, return to wide`, known(width <= 900, 'orphan vine control at/below 900px'), async t => {
    const p = await openFixture(t, browser, { width: 901, height: 768 });
    if (collapsed) await p.evaluate(() => localStorage.setItem('dsh-cozy-hanging-plant', 'collapsed'));
    assert.equal(await p.locator('.dsh-vine-btn').count(), 0);
    await mountRelease(p);
    const active = collapsed ? '.dsh-vine-show' : '.dsh-vine-close';
    const button = p.getByRole('button', { name: collapsed ? 'Show hanging plant' : 'Hide hanging plant' });
    assert.ok(await button.isVisible());
    await p.setViewportSize({ width, height: 768 }); await frames(p);
    const visible = await p.locator('.dsh-vine-btn:visible').count();
    const artwork = await p.locator('.dsh-deco-vine').isVisible(), shelf = await p.locator('.dsh-deco-shelf').isVisible();
    const tabStop = await tabsTo(p, active);
    let pointerToggles = false;
    if (visible) {
      await clickAt(p, button);
      pointerToggles = (await p.locator('body').getAttribute('data-dsh-vine')) === (collapsed ? '1' : '0');
      await clickAt(p, p.getByRole('button', { name: collapsed ? 'Hide hanging plant' : 'Show hanging plant' }));
    }
    // Verify recovery BEFORE checking the known compact failure; neither direction is skipped.
    await p.setViewportSize({ width: 901, height: 768 }); await frames(p);
    assert.equal(await p.locator('.dsh-vine-btn:visible').count(), 1);
    assert.equal(await p.locator('.dsh-deco-vine').isVisible(), !collapsed); await hit(button);
    const wide = width > 900;
    assert.deepEqual({ visible, artwork, shelf, tabStop, pointerToggles },
      { visible: wide ? 1 : 0, artwork: wide && !collapsed, shelf: wide, tabStop: wide, pointerToggles: wide });
  });
}
