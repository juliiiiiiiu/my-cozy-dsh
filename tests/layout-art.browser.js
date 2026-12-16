// Run from npm scripts; this is an offline release test, not a live DSH session.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { artFixture } from './layout-art.fixture.js';

const flags = new Set(process.argv.slice(2));
for (const flag of flags) if (!['--webkit', '--strict', '--json'].includes(flag)) throw Error(`Unknown option ${flag}`);
const fixture = artFixture();
let output;
if (flags.has('--webkit')) {
  if (process.platform !== 'darwin') throw Error('The system WebKit check requires macOS and Swift; use the Chromium check on other platforms.');
  const executable = fileURLToPath(new URL('./layout-webkit.swift', import.meta.url));
  const run = spawnSync('xcrun', ['swift', executable], { input: JSON.stringify(fixture), encoding: 'utf8', timeout: 105_000, maxBuffer: 8 * 1024 * 1024 });
  if (run.error || run.status !== 0) throw Error(run.error?.message ?? run.stderr);
  output = JSON.parse(run.stdout);
} else {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
  const timeout = setTimeout(() => { console.error('Offline Chromium check timed out'); void browser.close(); }, 90_000);
  try {
    const context = await browser.newContext({ offline: true, reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
    const page = await context.newPage(), errors = [], results = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.setContent(fixture.html);
    for (const spec of fixture.cases) {
      await page.setViewportSize({width: spec.width, height: spec.height});
      results.push(await page.evaluate(s => window.checkLayoutCase(s), spec));
    }
    assert.deepEqual(errors, [], 'no exceptions in offline release client');
    await context.close();
    output = {engine: `Chromium ${browser.version()}`, results};
  } finally { clearTimeout(timeout); await browser.close(); }
}
assert.deepEqual(output.results.map(r => r.id), fixture.cases.map(s => s.id), 'all declared cases ran, in order');
const failures = [], findings = [];
output.results.forEach((r,i) => {
  assert.ok(r.assertions > 0);
  const tag = JSON.stringify(fixture.cases[i]);
  for (const message of r.failures) failures.push(`${tag}: ${message}; ${JSON.stringify(r.metrics)}`);
  for (const issue of r.findings) findings.push(`${tag}: ${issue}; ${JSON.stringify(r.metrics)}`);
});
if (flags.has('--json')) console.log(JSON.stringify(output));
else {
  console.log(`${output.engine}: ${output.results.length} cases, ${output.results.reduce((a,r)=>a+r.assertions,0)} release assertions, ${failures.length} failed. Exploratory findings: ${findings.length}.`);
  for (const message of failures) console.error('FAIL', message);
  for (const message of findings) console.log('OPEN (not passed)', message);
}
if (failures.length || (flags.has('--strict') && findings.length)) process.exitCode = 1;
