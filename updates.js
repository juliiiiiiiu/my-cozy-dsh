import { readFileSync } from 'node:fs';

const name = 'my-cozy-dsh';
const repo = 'juliiiiiiiu/my-cozy-dsh';
const indexURL = `https://raw.githubusercontent.com/${repo}/main/index.json`;
const day = 24 * 60 * 60 * 1000;
const stable = /^(?:0|[1-9]\d{0,14})(?:\.(?:0|[1-9]\d{0,14})){2}$/;

function verify(ok) {
  if (!ok) throw new Error('Unverified update source');
}

function newer(a, b) {
  const left = a.split('.'), right = b.split('.');
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return Number(left[i]) > Number(right[i]);
  return false;
}

async function registryLatest(manager, current, signal) {
  const list = await manager.listVersions(name, undefined, signal);
  verify(list.status === 'listed' && list.installed === current && Array.isArray(list.versions));
  let latest = null;
  for (const row of list.versions) {
    if (row.prerelease || row.deprecated !== undefined || row.incompatible || row.bundle === false) continue;
    verify(row.bundle === true && row.prerelease === false && typeof row.version === 'string' && stable.test(row.version));
    if (newer(row.version, latest || current)) latest = row.version;
  }
  verify(latest || !list.omitted);
  return latest;
}

async function gitLatest(current, signal) {
  // No user-supplied URLs, headers, credentials, or installed version in the request.
  const response = await fetch(indexURL, { signal, redirect: 'error', credentials: 'omit' });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Index unavailable');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    verify(size <= 128 * 1024);
    chunks.push(chunk);
  }
  const index = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  verify(index.format === 1 && Array.isArray(index.plugins));
  const matches = index.plugins.filter(entry => entry.name === name);
  verify(matches.length === 1 && Array.isArray(matches[0].versions));
  let latest;
  for (const { version, source } of matches[0].versions) {
    if (typeof version === 'string' && /^\d+\.\d+\.\d+-[\w.-]+$/.test(version)) continue;
    verify(typeof version === 'string' && stable.test(version) && source?.type === 'git' &&
      source.url === `https://github.com/${repo}.git` && source.path === undefined &&
      typeof source.commit === 'string' && /^[a-f0-9]{40}$/i.test(source.commit));
    if (!latest || newer(version, latest)) latest = version;
  }
  verify(latest);
  return newer(latest, current) ? latest : null;
}

async function check(ctx, signal) {
  const manager = ctx.get?.('pluginManager');
  // Older hosts may not expose update metadata. Never guess a native update action.
  const bundle = manager?.listBundles
    ? (await manager.listBundles({ names: [name] })).find(item => item.name === name)
    : JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  signal.throwIfAborted();
  verify(bundle?.name === name && !bundle.error && typeof bundle.version === 'string' && stable.test(bundle.version));
  const source = bundle.update ?? 'manual';
  verify(['registry', 'git', 'manual'].includes(source));
  const latest = source === 'registry' ? await registryLatest(manager, bundle.version, signal)
    : await gitLatest(bundle.version, signal);
  return { source, latest };
}

export function registerUpdates(ctx, routes, timeout = 12000) {
  // One check shared by all windows. A manual request skips the cache, not an in-flight check.
  let cached, expires = 0, pending, controller;
  async function refresh() {
    controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const { signal } = controller;
    try {
      cached = await Promise.race([check(ctx, signal), new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      })]);
    } catch {
      cached = null; // Do not leak registry diagnostics or turn offline failures into “up to date”.
    } finally {
      clearTimeout(timer);
      expires = Date.now() + day;
      controller = pending = undefined;
    }
    return cached;
  }
  const unregister = routes.register({
    path: '/api/my-cozy-dsh/updates', methods: ['GET'], requestBody: 'buffered',
    async fetch(request) {
      const headers = { 'cache-control': 'no-store' };
      const action = request.headers.get('x-my-cozy-dsh-action');
      if (request.method !== 'GET' || new URL(request.url).search || !['check', 'manual'].includes(action)) {
        return new Response(null, { status: 400, headers });
      }
      if (!pending && (action === 'manual' || Date.now() >= expires)) pending = refresh();
      const result = pending ? await pending : cached;
      return result ? Response.json(result, { headers }) : new Response(null, { status: 503, headers });
    },
  });
  return () => { controller?.abort(); return unregister(); };
}
