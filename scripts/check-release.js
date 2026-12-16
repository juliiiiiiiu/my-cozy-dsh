// Verify exactly what a push can carry, never an ignored preview or an unstaged
// copy. Requires a Git checkout, tar, installed dev dependencies and Chromium.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

if (process.argv.slice(2).some(arg=>arg!=='--webkit')) throw Error('Usage: npm run check:release [-- --webkit]');
const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const status = () => git('status','--porcelain','--untracked-files=all');
const pending = status();
if (pending) throw Error(`Not a clean release. Review and commit the intended files first:\n${pending}`);
const head = git('rev-parse','HEAD');
const out = mkdtempSync(join(tmpdir(),'cozy-verified-'));
const cwd = mkdtempSync(join(out,'source-'));
console.log(`Verifying ${head} in ${cwd}`);
const run = (cmd,...args) => execFileSync(cmd,args,{cwd,stdio:'inherit'});
const node = (...args) => run(process.execPath,...args);
const archive = join(out,'source.tar');
git('archive','--format=tar','-o',archive,head);
run('tar','-xf',archive);
const read = path => readFileSync(join(cwd,path));
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.equal(pkg.version,lock.version);
assert.equal(pkg.version,lock.packages[''].version);
const client = read('client.js');
node('scripts/build.js','--check');
node('scripts/build.js');
assert.ok(client.equals(read('client.js')), 'rebuild changed committed client');
const paths = ['index.js','client.js','updates.js','github-star.js','github-proxy.js','cordis.patch.yml',
  'locale/zh.json','locale/en.json','icon.svg','README.md','CHANGELOG.md','LICENSE','package.json'];
// Pack before linking any test dependency. Leave the verified archive outside
// both the repository and the preview; a failed test never produces a release.
const pack = mkdtempSync(join(out,'pack-'));
run('npm','pack','--pack-destination',pack);
const name = `${pkg.name}-${pkg.version}.tgz`;
const tgz = join(pack,name);
const entries = execFileSync('tar',['-tzf',tgz],{encoding:'utf8'}).trim().split('\n');
assert.deepEqual(entries.sort(),paths.map(s=>'package/'+s).sort());
for (const path of paths) {
  const bytes = execFileSync('tar',['-xOzf',tgz,'package/'+path],{maxBuffer:20*1024*1024});
  assert.ok(bytes.equals(read(path)) && bytes.equals(readFileSync(join(root,path))),`package drift: ${path}`);
}
symlinkSync(realpathSync(join(root,'node_modules')),join(cwd,'node_modules'),'junction');
node('scripts/check-layout.js',...process.argv.slice(2));
const home = join(out,'home.html'), chat = join(out,'chat.html');
node('tests/snow-home.fixture.js',home);
node('christmas/preview.mjs','client.js',chat);
const updates = join(out,'updates.html');
node('tests/updates.fixture.js',chat,updates);
node('tests/updates.browser.js',updates);
node('christmas/header-check.mjs',home);
node('christmas/room-check.mjs',home,chat);
node('tests/snow-home.browser.js',home);
node('christmas/check.mjs',chat);
assert.equal(git('rev-parse','HEAD'),head,'HEAD changed during verification');
assert.equal(status(),'','working tree changed during verification');
const sha = data => createHash('sha256').update(data).digest('hex');
console.log(`Verified ${head} · ${paths.length} package files\nclient ${sha(client)}\n${sha(readFileSync(tgz))}  ${tgz}`);
