// Runs the port against the recorded calls of one suite, for the functions named.
// Usage: node tools/stage.mjs <suite> [function or prefix]...
//
// Prints the first wrong answers of each function and how many are right. Succeeds when every recorded call
// of the named functions (all, when none is named) is answered as v1.25.0 answered it.
import { spawnSync } from 'node:child_process';
import { ROOT } from './suites.mjs';

const [suite, ...wanted] = process.argv.slice(2);
if (!suite) { console.error('name a suite'); process.exit(2); }
const run = spawnSync('blood', ['test', `html_to_docx.golden.${suite}`, '--show-output', '--timeout', '300'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 2 ** 30 });
const lines = `${run.stdout}${run.stderr}`.split('\n');
const mine = (name) => wanted.length === 0 || wanted.some((w) => name.startsWith(w));
// Blood prints a failing test's output twice.
const counts = [...new Set(lines)].map((l) => l.match(/@@fn (\S+) (\d+) (\d+)/)).filter((m) => m && mine(m[1]));
if (counts.length === 0) { console.log(lines.slice(-60).join('\n')); console.log('FAILED: nothing ran'); process.exit(1); }
for (const l of new Set(lines)) { const m = l.match(/\b([0-9a-f]{24}): (.*)/); if (m && mine(m[2])) console.log(`${m[1]}: ${m[2].slice(0, 1500)}`); }
let missing = 0;
for (const [, name, right, all] of counts) { missing += all - right; console.log(`${name}: ${right} of ${all}`); }
for (const w of wanted) if (!counts.some((m) => m[1].startsWith(w))) { missing += 1; console.log(`${w}: no recorded call in ${suite}`); }
console.log(missing === 0 ? `SAME AS v1.25.0: ${suite} ${wanted.join(' ')}`.trim() : `FAILED: ${missing} wrong`);
process.exit(missing === 0 ? 0 : 1);
