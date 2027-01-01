#!/usr/bin/env node
/**
 * Fails when html-to-docx has a test that this port does not mirror, or the other way round. Only tests count: how
 * either side does it is its own business.
 *
 *   node tools/mirror/lockstep.mjs [branch]                  compares with that branch, main by default
 *   node tools/mirror/lockstep.mjs --accept <file>...        after porting: takes these files of tests/ over from main
 *
 * tests/mirrored.json holds the checksum of every file of html-to-docx's tests/ as it was when it was ported.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { linesToPort, manifest, moduleOf, notPorted } from '../suites.mjs';
import { HERE, ROOT, checkout, inFolder } from './work.mjs';

const RECORD = path.join(ROOT, 'tests/mirrored.json');
const accept = process.argv[2] === '--accept' ? process.argv.slice(3) : null;
const branch = accept ? 'main' : process.argv[2] ?? 'main';
// A page to open by hand, not a test.
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== 'test_browser.html')
  .map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort();
const sum = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const TEST = /^\s*(?:test|it)(?:\.each)?\s*[(`]/gm;
const titles = (file) => new Set(existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/^\s*(?:\]?\)?\(|(?:test|it)\()\s*(['"`])(.+?)\1,/gm)].map((m) => m[2]) : []);

await inFolder((dir) => {
  const js = path.join(dir, 'js');
  checkout(js, branch, false);
  const theirs = path.join(js, 'tests'); const ours = path.join(ROOT, 'reference/tests');
  const mirrored = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')) : {};
  const faults = [];

  // Every test of the version we mirror is ported, or says why not.
  const inStep = (suite, file) => {
    const wrong = [];
    const count = (readFileSync(file, 'utf8').match(TEST) ?? []).length;
    if (!manifest[suite]) return [`${suite}: not in tests/manifest.json`];
    if (count !== manifest[suite].length) wrong.push(`${suite}: has ${count} tests, tests/manifest.json ${manifest[suite].length}`);
    const blood = path.join(ROOT, `tests/${moduleOf(suite)}_tests.blood`);
    const have = new Set(existsSync(blood) ? [...readFileSync(blood, 'utf8').matchAll(/^test "[^"]*?:(\d+) /gm)].map((m) => Number(m[1])) : []);
    for (const t of linesToPort(suite)) if (!have.has(t.line)) wrong.push(`${suite}: not ported: line ${t.line}, ${t.name}`);
    for (const t of notPorted[suite] ?? []) if (!t.reason) wrong.push(`${suite}: no reason in tests/not-ported.json: ${t.name}`);
    return wrong;
  };

  if (accept) {
    for (const f of accept) {
      const from = path.join(theirs, f); const to = path.join(ours, f);
      if (!existsSync(from)) { rmSync(to, { force: true }); delete mirrored[f]; continue; }
      const suite = f.match(/^([^/]+)\.test\.js$/)?.[1];
      if (suite) {
        const wrong = inStep(suite, from);
        if (wrong.length) throw new Error(wrong.join('\n'));
        if (linesToPort(suite).length) {
          const r = spawnSync(process.execPath, [path.join(HERE, '../verify.mjs'), '--green', suite], { stdio: 'inherit' });
          if (r.status !== 0) throw new Error(`${suite} does not pass on the port`);
        }
      }
      cpSync(from, to); mirrored[f] = sum(from);
    }
    writeFileSync(RECORD, `${JSON.stringify(Object.fromEntries(Object.entries(mirrored).sort()), null, 1)}\n`);
    console.log(`took over ${accept.join(', ')}`);
    return;
  }

  const now = files(theirs);
  for (const f of now) {
    if (mirrored[f] === sum(path.join(theirs, f))) continue;
    const before = titles(path.join(ours, f)); const after = titles(path.join(theirs, f));
    const news = [...after].filter((t) => !before.has(t)); const gone = [...before].filter((t) => !after.has(t));
    faults.push(`${f}: ${mirrored[f] ? 'changed' : 'new'} in html-to-docx${news.map((t) => `\n    + ${t}`).join('')}${gone.map((t) => `\n    - ${t}`).join('')}`);
  }
  for (const f of Object.keys(mirrored)) if (!now.includes(f)) faults.push(`${f}: removed in html-to-docx`);
  for (const f of files(ours)) if (mirrored[f] !== sum(path.join(ours, f))) faults.push(`reference/tests/${f}: edited by hand; take it over with --accept`);
  for (const suite of Object.keys(manifest)) faults.push(...inStep(suite, path.join(ours, `${suite}.test.js`)));

  if (faults.length) throw new Error(`Out of step with ${branch} of html-to-docx:\n\n${faults.map((f) => `- ${f}`).join('\n')}\n\nSee "Keeping the mirror" in AGENTS.md.`);
  console.log(`In step with ${branch} of html-to-docx: ${now.length} files, ${Object.values(manifest).flat().length} tests`);
});
