// What v1.25.0 was asked and answered in a suite. Usage:
//   node tools/cases.mjs <suite>                 every recorded input, by test name
//   node tools/cases.mjs <suite> <key> [part]    one case in full, or one part of its document
import { readZip, recordings } from './suites.mjs';

const [suite, key, part] = process.argv.slice(2);
const r = recordings(suite);
if (!r) throw new Error(`no recordings for ${suite}`);
const cut = (v, n = 300) => { const s = JSON.stringify(v); return s.length > n ? `${s.slice(0, n)}... (${s.length} characters)` : s; };
if (!key) {
  for (const c of r.cases) console.log(`case ${c.key} variant ${c.variant}\n  ${c.tests.join('\n  ')}\n  ${cut(c.input)}`);
  for (const c of r.calls) console.log(`call ${c.key} variant ${c.variant}  ${c.fn}\n  args ${cut(c.args)}\n  ${'throws' in c ? `throws ${cut(c.throws)}` : `out ${cut(c.out)}`}`);
} else {
  const c = [...r.cases, ...r.calls].find((x) => x.key === key);
  if (!c) throw new Error(`no case ${key}`);
  if (part) process.stdout.write(readZip(r.file, `blobs/${c.parts.find(([name]) => name === part)[1]}`));
  else console.log(JSON.stringify(c, null, 2));
}
