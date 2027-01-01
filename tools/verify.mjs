// Proves ported test suites against v1.25.0. Usage: node tools/verify.mjs [--green] <suite>...
//
// 1. Each test the manifest lists is there, once, named "<suite>:<line> ...".
// 2. On v1.25.0's recordings (mode Oracle) every test passes, reports all of its rows, and together
//    they use every recorded input of the suite.
// 3. On the port itself (mode Live) each test that uses a recording fails: nothing is written yet, so a
//    pass means the test checks nothing. With --green every test must pass instead.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ROOT, linesToPort, manifest, moduleOf, notPorted, recordings } from './suites.mjs';

const green = process.argv.includes('--green');
const suites = process.argv.slice(2).filter((a) => a !== '--green');
if (suites.length === 0) { console.error('name at least one suite'); process.exit(2); }
const faults = [];
const fault = (suite, text) => faults.push(`${suite}: ${text}`);

// These read a regular expression that a JavaScript module exports. The port has a scanner in its place, so they can pass
// on the recordings only. tests/values_tests.blood checks the scanners on the same values.
const ONLY_JAVASCRIPT = new Set([
  'lengths:395 unit conversions gives the fallback font for a missing font-family',
  'option-and-text-values:88 long values %s is read as before',
]);

const names = new Map();
for (const suite of suites) {
  if (!manifest[suite]) { fault(suite, 'not in tests/manifest.json'); continue; }
  const file = path.join(ROOT, `tests/${moduleOf(suite)}_tests.blood`);
  if (!existsSync(file)) { fault(suite, `missing ${path.relative(ROOT, file)}`); continue; }
  const source = readFileSync(file, 'utf8');
  if (!source.includes(`namespace html_to_docx.suites.${moduleOf(suite)}\n`)) fault(suite, `must declare namespace html_to_docx.suites.${moduleOf(suite)}`);
  if (/@skip|unloaded/.test(source)) fault(suite, 'no test may be skipped');
  const found = [...source.matchAll(/^test "([^"\\]*(?:\\.[^"\\]*)*)"/gm)].map((m) => m[1]);
  const lines = found.map((n) => Number(n.match(/^[\w-]+:(\d+) /)?.[1]));
  const want = linesToPort(suite).map((e) => e.line);
  for (const l of want) { const n = lines.filter((x) => x === l).length; if (n !== 1) fault(suite, `line ${l} has ${n} tests, wants 1: ${manifest[suite].find((e) => e.line === l).name}`); }
  for (const [i, l] of lines.entries()) if (!want.includes(l)) fault(suite, `test not in the manifest: ${found[i]}`);
  names.set(suite, found);
}

const run = (cwd, args) => new Promise((resolve) => {
  const child = spawn('blood', args, { cwd });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => resolve({ code, out }));
});
const scratch = (mode) => {
  const dir = mkdtempSync(path.join(tmpdir(), `h2d-${mode}-`));
  for (const f of ['package.blood', 'package.lock', 'src', 'tests']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  const file = path.join(dir, 'tests/mode_tests.blood');
  const text = readFileSync(file, 'utf8');
  if (!text.includes('{ .Oracle }')) throw new Error('tests/mode_tests.blood must say { .Oracle }');
  writeFileSync(file, text.replace('{ .Oracle }', `{ .${mode} }`));
  return dir;
};

/** Each test of a run: its name, whether it passed, and the @@ lines it printed. */
const results = (out, module) => {
  const tests = new Map();
  let now = null;
  for (const line of out.split('\n')) {
    const head = line.match(new RegExp(`^(?:refused )?html_to_docx\\.suites\\.${module}\\.(.+?)(?: \\(depth \\d+, \\w+\\) \\w+$|: \\[)`));
    if (head) { now = { passed: false, notes: [] }; if (!tests.has(head[1])) tests.set(head[1], now); else now = tests.get(head[1]); continue; }
    if (!now) continue;
    if (/^ {2}pass\b/.test(line)) now.passed = true;
    const note = line.match(/@@(\w+) (.+)$/);
    if (note) now.notes.push([note[1], ...note[2].trim().split(' ')]);
  }
  return tests;
};

if (faults.length === 0) {
  const check = await run(ROOT, ['check', '--all-errors']);
  if (check.code !== 0) { console.log(check.out); fault('blood check', 'failed'); }
}
if (faults.length === 0) {
  const dirs = [scratch('Oracle'), scratch('Live')];
  try {
    for (const suite of names.keys()) {
      const target = ['test', `html_to_docx.suites.${moduleOf(suite)}`, '--show-output', '--timeout', '120'];
      const [oracle, live] = await Promise.all(dirs.map((d) => run(d, target)));
      const [onOracle, onLive] = [oracle, live].map((r) => results(r.out, moduleOf(suite)));
      const used = new Set();
      const silent = [];
      for (const name of names.get(suite)) {
        const o = onOracle.get(name); const l = onLive.get(name);
        if (!o?.passed) { fault(suite, `does not pass on v1.25.0's recordings: ${name}`); continue; }
        const line = Number(name.match(/:(\d+) /)[1]);
        const entry = manifest[suite].find((e) => e.line === line);
        const ran = o.notes.filter((n) => n[0] === 'ran' && n[1] === suite && Number(n[2]) === line);
        if (ran.length !== 1 || Number(ran[0][3]) !== entry.rows) fault(suite, `${name}: reports ${ran.map((n) => n[3]).join('+') || 'no'} rows, the JavaScript test runs ${entry.rows}`);
        const keys = o.notes.filter((n) => n[0] === 'case' || n[0] === 'call').map((n) => `${n[2]} ${n[3]}`);
        for (const k of keys) used.add(k);
        if (keys.length === 0) silent.push(name);
        if (green && ONLY_JAVASCRIPT.has(name)) { console.log(`${name}: not run on the port, see ONLY_JAVASCRIPT`); continue; }
        if (green ? !l?.passed : keys.length > 0 && l?.passed) fault(suite, green ? `fails on the port: ${name}` : `passes on an empty port, so it checks nothing: ${name}`);
      }
      const skipped = (notPorted[suite] ?? []).map((e) => e.name);
      const r = recordings(suite);
      for (const c of r ? [...r.cases, ...r.calls] : []) {
        if (c.fn?.startsWith('constants.') || c.fn === 'utils/svg-sanitizer.default' || c.out?.$regexp) continue;
        if (c.tests && c.tests.every((t) => skipped.some((s) => s === t))) continue;
        if (!used.has(`${c.key} ${c.variant}`)) fault(suite, `recorded input never used: ${c.fn ?? c.tests.join(' | ')} (node tools/cases.mjs ${suite} ${c.key})`);
      }
      console.log(`${suite}: ${names.get(suite).length} tests, ${used.size} recorded inputs${silent.length ? `, ${silent.length} use none:\n  ${silent.join('\n  ')}` : ''}`);
      if (faults.some((f) => f.startsWith(`${suite}:`))) console.log(oracle.out.split('\n').filter((x) => !x.startsWith('@@')).slice(-60).join('\n'));
    }
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }); }
}
if (faults.length > 0) { console.log(`\n${faults.length} FAULTS\n${faults.slice(0, 80).join('\n')}`); process.exit(1); }
console.log(`VERIFIED ${suites.length} suites`);
