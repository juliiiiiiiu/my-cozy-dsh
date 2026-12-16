import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { candidateSurfaceCss } from './layout-surfaces.proposals.js';

export const variant = process.env.LAYOUT_SURFACES_VARIANT ?? 'release';
assert.ok(['release', 'candidate'].includes(variant), 'LAYOUT_SURFACES_VARIANT must be release or candidate');

const fixtureURL = new URL('./layout-surfaces.fixture.html', import.meta.url).href;
const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8');

// Only use an already installed, dedicated test engine. No channel selection,
// personal profiles, CDP connection, executable discovery, browser/driver installs,
// HTTP server, screenshots, traces or recordings.
export function launchLayoutEngine() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  return chromium.launch({ headless: true, ...(executablePath && { executablePath }), timeout: 10000 });
}

export async function openFixture(t, browser, { width = 1440, height = 900, dark = false, fontPercent = 100 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1,
    offline: true, serviceWorkers: 'block', acceptDownloads: false,
    locale: 'en-US', reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light' });
  const unexpected = [];
  t.after(async () => { await context.close(); assert.deepEqual(unexpected, [], 'no external requests or page errors'); });
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url === fixtureURL || url.startsWith('data:')) return route.continue();
    unexpected.push(`unexpected resource: ${new URL(url).protocol}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  page.on('pageerror', error => unexpected.push(error.message));
  await page.goto(fixtureURL);
  await page.evaluate(options => {
    window.layoutFixture.configure(options);
    // Eliminate an unrelated delayed star invitation, not an initial WIDTH preference.
    localStorage.setItem('my-cozy-dsh:star-invite:v2', JSON.stringify({ dismissals: 2 }));
  }, { dark, fontPercent });
  return page;
}

export async function mountRelease(page) {
  await page.evaluate(() => { window.__ModuleLoader__ = { load: plugin => { window.fixturePlugin = plugin; } }; });
  await page.addScriptTag({ content: client });
  await page.evaluate(() => window.fixturePlugin.factory().apply({ effect: init => { window.releaseCleanup = init(); } }));
  assert.equal(await page.locator('style#dsh-desk-scene').count(), 1, 'actual release stylesheet injected exactly once');
  assert.equal(await page.locator('main[data-dsh-main]').count(), 1, 'actual release runtime recognizes fixture main');
  if (variant === 'candidate') await page.addStyleTag({ content: candidateSurfaceCss });
  await frames(page);
}

export function frames(page) {
  return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
