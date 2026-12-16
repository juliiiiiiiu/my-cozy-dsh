#!/usr/bin/env node
// One release gate. Run every layer even when another one fails: a red surface test
// must not hide a separate failure in pet geometry (or vice versa).
import { spawnSync } from 'node:child_process';
import { cpSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const flags = new Set(process.argv.slice(2));
const usage = 'node scripts/check-layout.js [--baseline | --proposal] [--webkit]\nDefault: strict release checks. --baseline executes and reports known findings without blocking; --proposal tests a disposable candidate copy; --webkit adds system WebKit on macOS.';
if (flags.has('--help')) { console.log(usage); process.exit(0); }
if ([...flags].some(f => !['--baseline', '--proposal', '--webkit'].includes(f)) || flags.has('--baseline') && flags.has('--proposal')) { console.error(usage); process.exit(2); }
const strict = !flags.has('--baseline'), proposal = flags.has('--proposal');
const env = {...process.env, COZY_LAYOUT_STRICT: strict ? '1' : '0', LAYOUT_SURFACES_VARIANT: 'release'};
const parent = realpathSync(tmpdir());
let cwd = root, tmp, identity;
try {
  if (proposal) {
    const { proposedClient } = await import('./layout-proposal.js');
    const client = proposedClient(readFileSync(join(root, 'client.js'), 'utf8'));
    tmp = mkdtempSync(join(parent, 'cozy-layout-proposal-')); identity = lstatSync(tmp);
    cwd = tmp;
    // Copy only the development test inputs; run exactly the same scripts against
    // the resulting client. No profile, release archive, network or npm lifecycle.
    for (const file of ['package.json', 'package-lock.json', 'index.js', 'github-proxy.js', 'github-star.js', 'locale', 'scripts', 'tests']) cpSync(join(root, file), join(tmp, file), {recursive: true});
    symlinkSync(realpathSync(join(root, 'node_modules')), join(tmp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    writeFileSync(join(tmp, 'client.js'), client, {flag: 'wx'});
  }
  console.log(`Layout gate: ${proposal ? 'ISOLATED PROPOSAL (not released)' : 'current working client'}; ${strict ? 'STRICT' : 'BASELINE (not release clearance)'}.`);
  const units = readdirSync(join(cwd, 'tests')).filter(f => f.endsWith('.test.js')).sort().map(f => join('tests', f));
  const jobs = [
    ['syntax', ['--check', 'client.js']], ['layout lint', ['scripts/layout-lint.js']],
    ['all Node tests', ['--test', ...units]], ['Chromium surfaces', ['--test', 'tests/layout-surfaces.browser.js']],
    ['Chromium inspector', ['--test', 'tests/layout-inspector.browser.js']],
    ['Chromium composer width', ['--test', 'tests/composer-width.browser.js']],
    ['Chromium scenes', ['tests/layout-art.browser.js', ...(strict ? ['--strict'] : [])]],
  ];
  if (flags.has('--webkit')) jobs.push(['system WebKit scenes', ['tests/layout-art.browser.js', '--webkit', ...(strict ? ['--strict'] : [])]]);
  const results = [];
  for (const [name, args] of jobs) {
    console.log(`\n== ${name} ==`);
    const run = spawnSync(process.execPath, args, {cwd, env, stdio: 'inherit', timeout: 180_000});
    if (run.error) console.error(run.error.message);
    results.push([name, run.status === 0]);
  }
  console.log('\n' + results.map(([name, ok]) => `${ok ? 'PASS' : 'FAIL'}  ${name}`).join('\n'));
  if (results.some(([,ok]) => !ok)) process.exitCode = 1;
} finally {
  if (tmp) {
    const current = lstatSync(tmp);
    if (!identity || !current.isDirectory() || current.dev !== identity.dev || current.ino !== identity.ino ||
        realpathSync(tmp) !== tmp || dirname(tmp) !== parent || !basename(tmp).startsWith('cozy-layout-proposal-')) {
      throw Error('Temporary path changed; refusing cleanup');
    }
    rmSync(tmp, {recursive: true});
  }
}
