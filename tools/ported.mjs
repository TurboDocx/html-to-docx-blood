#!/usr/bin/env node
/** Runs every test on both sides: all on the recordings (and the port's own tests), then the ported suites on the port. */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { ONLY_JAVASCRIPT, ROOT } from './suites.mjs';

// blood names every test it runs, then says "pass" or "fail" below it.
const test = (cwd, targets) => {
  const r = spawnSync('blood', ['test', ...targets, '--all-reaching', '--timeout', '600'], { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
  const out = r.stdout + r.stderr;
  const failed = [...out.matchAll(/^(html_to_docx\.\S.*?) \(depth \d+, \w+\) \w+\n {2}fail/gm)].map((m) => m[1]);
  return { ok: r.status === 0, failed, out, last: out.trim().split('\n').pop() };
};
const listed = readFileSync(path.join(ROOT, 'tests/mode_tests.blood'), 'utf8');
const names = spawnSync('grep', ['-hE', '^namespace html_to_docx', '-r', path.join(ROOT, 'tests')], { encoding: 'utf8' }).stdout;
const own = [...new Set(names.trim().split('\n').map((l) => l.split(' ')[1]))]
  .filter((n) => !/^html_to_docx\.(suites|golden|support|js)\b/.test(n));
let bad = false;

const recorded = test(ROOT, ['html_to_docx.suites', ...own]);
console.log(`on the recordings, and the port's own: ${recorded.last}`);
if (!recorded.ok) { bad = true; console.log(recorded.out.slice(-6000)); }

const dir = mkdtempSync(path.join(tmpdir(), 'h2d-live-'));
try {
  for (const f of ['package.blood', 'package.lock', 'src', 'tests']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  writeFileSync(path.join(dir, 'tests/mode_tests.blood'), listed.replace('{ .Oracle }', '{ .Live }'));
  const live = test(dir, ['html_to_docx.suites']);
  console.log(`on the port: ${live.last}`);
  const expected = live.failed.filter((n) => [...ONLY_JAVASCRIPT].some((o) => n.endsWith(`.${o}`)));
  // Exactly the tests that cannot run on the port may fail: none more, and no run that stopped early.
  if (live.failed.length !== ONLY_JAVASCRIPT.size || expected.length !== ONLY_JAVASCRIPT.size) {
    bad = true; console.log(`failed: ${live.failed.join('\n')}\n${live.out.slice(-6000)}`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
if (bad) process.exit(1);
console.log('ALL GOOD');
