import assert from 'node:assert/strict';
import test from 'node:test';
import { apply } from '../index.js';
import { registerUpdates } from '../updates.js';

const name = 'my-cozy-dsh';
const url = 'https://dsh.example/api/my-cozy-dsh/updates';
const installed = '1.0.9';
const version = (version, overrides) => ({ version, bundle: true, prerelease: false, ...overrides });
const listed = (...versions) => ({ status: 'listed', installed, versions, omitted: 0 });
const source = { type: 'git', url: 'https://github.com/juliiiiiiiu/my-cozy-dsh.git', commit: 'b'.repeat(40) };
const index = (...versions) => ({ format: 1, plugins: [{ name, versions }] });

function setup(t, update, listVersions, timeout) {
  const handlers = new Map(), cleanups = [];
  const routes = { register(route) { handlers.set(route.path, route); return () => handlers.delete(route.path); } };
  const manager = {
    async listBundles(options) {
      assert.deepEqual(options, { names: [name] });
      return [{ name, update, version: installed, source: '/not-to-be-sent' }];
    },
    listVersions,
  };
  const ctx = {
    get(service) { assert.equal(service, 'pluginManager'); return manager; },
    inject(_, run) { run({ effect(fn) { cleanups.push(fn()); }, connection: { fetch: routes } }); },
  };
  if (timeout) cleanups.push(registerUpdates(ctx, routes, timeout));
  else apply(ctx);
  const dispose = () => { for (const cleanup of cleanups.splice(0)) cleanup(); assert.equal(handlers.size, 0); };
  t.after(dispose);
  const route = handlers.get('/api/my-cozy-dsh/updates');
  assert.deepEqual(route.methods, ['GET']);
  assert.equal(route.requestBody, 'buffered');
  const request = (action = 'check') => route.fetch(new Request(url, { headers: { 'x-my-cozy-dsh-action': action } }));
  return { request, route, ctx, manager, dispose };
}

test('update route refuses non-UI, parameterized and wrong-method requests without lookup', async t => {
  const { route, ctx } = setup(t, 'registry');
  const get = t.mock.method(ctx, 'get');
  const headers = { 'x-my-cozy-dsh-action': 'manual' };
  for (const request of [new Request(url), new Request(url, { headers: { 'x-my-cozy-dsh-action': 'star' } }),
    new Request(`${url}?name=other`, { headers }), new Request(url, { method: 'POST', headers })]) {
    const response = await route.fetch(request);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal(get.mock.callCount(), 0);
});

test('DSH registry checks select only compatible stable bundles; coalesces, caches 24h and refreshes manually', async t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const read = t.mock.fn(async (pkg, opts, signal) => {
    assert.equal(pkg, name); assert.equal(opts, undefined); assert.ok(signal instanceof AbortSignal);
    return listed(version('3.0.0', { incompatible: {} }), version('2.0.0-rc.1', { prerelease: true }),
      version('1.9.0', { bundle: false }), version('1.8.0', { deprecated: 'old' }),
      version('1.0.10'), version('1.1.0'), version('1.0.8'));
  });
  const { request } = setup(t, 'registry', read);
  for (const response of await Promise.all([request(), request(), request('manual')])) {
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { source: 'registry', latest: '1.1.0' });
  }
  now += 86400000 - 1;
  await request(); assert.equal(read.mock.callCount(), 1);
  now++; await request(); assert.equal(read.mock.callCount(), 2);
  await request('manual'); assert.equal(read.mock.callCount(), 3);
});

test('unverified or incomplete registry checks stay private; manual retry recovers', async t => {
  let answer;
  const { request } = setup(t, 'registry', async () => answer);
  for (answer of [{ status: 'refused', reason: 'private' }, { ...listed(), installed: '2.0.0' },
    { ...listed(), omitted: 1 }, listed(version('1.2.bad')), {}]) {
    const response = await request('manual');
    assert.equal(response.status, 503); assert.equal(await response.text(), '');
  }
  answer = listed();
  assert.equal((await request()).status, 503);
  assert.deepEqual(await (await request('manual')).json(), { source: 'registry', latest: null });
});

test('Git and legacy installations read only the fixed public index, no user input or credentials', async t => {
  let body = index({ version: '2.0.0-beta.1', source }, { version: '1.0.11', source }, { version: '1.0.10', source });
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    assert.equal(target, 'https://raw.githubusercontent.com/juliiiiiiiu/my-cozy-dsh/main/index.json');
    assert.deepEqual(options, { signal: options.signal, credentials: 'omit', redirect: 'error' });
    return Response.json(body);
  });
  const { request, ctx, manager } = setup(t, 'git');
  assert.deepEqual(await (await request()).json(), { source: 'git', latest: '1.0.11' });
  body = index({ version: '1.0.9', source });
  assert.deepEqual(await (await request('manual')).json(), { source: 'git', latest: null });
  body = index({ version: '999.0.0', source });
  manager.listBundles = async () => [{ name, version: installed }];
  assert.deepEqual(await (await request('manual')).json(), { source: 'manual', latest: '999.0.0' });
  delete ctx.get;
  assert.deepEqual(await (await request('manual')).json(), { source: 'manual', latest: '999.0.0' });
});

test('Git refuses foreign, malformed, unpinned, oversized and empty results', async t => {
  let body;
  t.mock.method(globalThis, 'fetch', async () => Response.json(body));
  const { request } = setup(t, 'git');
  for (body of [{}, index(), index({ version: '1.0.10 ', source }), 'x'.repeat(131072),
    ...[{ url: `${source.url}.evil` }, { path: 'other' }, { commit: 'main' }, { type: 'npm' }]
      .map(change => index({ version: '1.0.10', source: { ...source, ...change } }))]) {
    assert.equal((await request('manual')).status, 503);
  }
});

test('timeout and disposal abort shared work even if the provider never settles', async t => {
  let signal;
  const { request, dispose } = setup(t, 'registry', (_, __, s) => { signal = s; return new Promise(() => {}); }, 30);
  assert.equal((await request()).status, 503);
  assert.equal(signal.aborted, true);
  const pending = request('manual');
  await Promise.resolve();
  assert.equal(signal.aborted, false);
  dispose();
  assert.equal(signal.aborted, true);
  assert.equal((await pending).status, 503);
});
