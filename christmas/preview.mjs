// node christmas/preview.mjs [path/to/client.js] [path/to/chat.html]
// Only the shell is simulated. The single inline client owns all theme assets,
// CSS, measurements and interactions; this file does not patch its behavior.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const output = new URL('../../圣诞会话·雪夜值班室/', import.meta.url);
const clientPath = process.argv[2] || new URL('../client.js', import.meta.url);
const [client, template, logo] = await Promise.all([
  readFile(clientPath, 'utf8'),
  readFile(new URL('./preview-shell.html', import.meta.url), 'utf8'),
  readFile(new URL('.art/logo.png', output), 'base64').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  }),
]);
if (!client.includes('__ModuleLoader__')) throw new Error('需要完整的 DSH 客户端插件');
const hash = createHash('sha256').update(client).digest('hex');
const html = template
  .replace('<!-- brand -->', logo ? `<img width="192" alt="DeepSeek Harness" src="data:image/png;base64,${logo}">` : 'DeepSeek Harness')
  .replace('<!-- client -->', () => `<script data-client-sha256="${hash}">\n${client.replace(/<\/script/gi, '<\\/script')}\n</script>`);
const target = process.argv[3] ? pathToFileURL(process.argv[3]) : new URL('圣诞会话体验.html', output);
await mkdir(new URL('.',target), { recursive: true });
await writeFile(target, html);
console.log(`${fileURLToPath(target)}\nclient SHA-256: ${hash}`);
