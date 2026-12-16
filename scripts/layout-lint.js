#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintClient, RULES } from './layout-lint-rules.js';
export { lintClient, RULES };

const usage = 'Usage: node scripts/layout-lint.js [--rule ID ...] [path/to/client.js | -]\n       node scripts/layout-lint.js --list\nDefault: the release client.js next to this repository’s package.json. Use - for stdin.';
function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log(usage); return 0; }
  if (args.length === 1 && args[0] === '--list') { for (const [id, why] of Object.entries(RULES)) console.log(`${id}\t${why}`); return 0; }
  let path; const rules = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--rule' && Object.hasOwn(RULES, args[i + 1])) rules.push(args[++i]);
    else if (!path && (!args[i].startsWith('-') || args[i] === '-')) path = args[i];
    else { console.error(`Invalid argument: ${args[i]}\n${usage}`); return 2; }
  }
  path ??= fileURLToPath(new URL('../client.js', import.meta.url));
  let source;
  try { source = readFileSync(path === '-' ? 0 : path, 'utf8'); }
  catch (error) { console.error(`${path}: [input] ${error.message}`); return 2; }
  const findings = lintClient(source, rules.length ? {rules} : {});
  for (const d of findings) console.error(`${path}:${d.line} (${d.section}${d.cssLine ? ':' + d.cssLine : ''}) [${d.rule}] ${d.message}${d.viewport !== undefined ? ` Screen witness: ${d.viewport}px.` : ''}${d.selector ? ' Selector: ' + d.selector : ''}`);
  if (findings.length) return findings.some(d => d.rule === 'input') ? 2 : 1;
  console.log(`${path}: layout lint passed (${rules.length ? new Set(rules).size : Object.keys(RULES).length} rules).`); return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
