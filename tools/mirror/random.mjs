#!/usr/bin/env node
/**
 * Converts random documents with html-to-docx and with the port, and compares every byte of every part:
 * node tools/mirror/random.mjs [seed] [count]. This finds what no test says. The same seed gives the same documents.
 */
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { manifest, recordings } from '../suites.mjs';
import { ROOT, VERSION, checkout, inFolder, run } from './work.mjs';

const seed = process.argv[2] ?? String(Math.floor(Date.now() / 86400000));
const count = process.argv[3] ?? '800';
await inFolder((dir) => {
  console.log(`seed ${seed}, ${count} documents`);
  const js = path.join(dir, 'js');
  checkout(js, VERSION);
  run('patch', ['-s', '-p1', '-i', path.join(ROOT, 'tools/oracle/recorder.patch')], js);
  copyFileSync(path.join(ROOT, 'tools/oracle/fuzz.test.js'), path.join(js, 'tests/fuzz.test.js'));
  copyFileSync(path.join(ROOT, 'tools/oracle/documents.js'), path.join(js, 'tests/documents.js'));
  // Its structural check has known faults to report in random documents, and that is not the question here.
  writeFileSync(path.join(js, 'tests/helpers/check-every-document.js'), '');
  const inputs = Object.keys(manifest).flatMap((s) => recordings(s)?.cases ?? []).map((c) => c.input);
  writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(inputs));
  const rec = path.join(dir, 'rec'); const made = path.join(dir, 'made');
  mkdirSync(path.join(rec, 'unit'), { recursive: true }); mkdirSync(made);
  run('npx', ['jest', 'tests/fuzz.test.js', '-w', '1', '--silent'], js, {
    REC_DIR: rec, FN_INPUTS: path.join(dir, 'inputs.json'), FUZZ_SEED: seed, FUZZ_COUNT: count, NODE_OPTIONS: '--max-old-space-size=3500',
  });
  run(process.execPath, [path.join(ROOT, 'tools/oracle/build-fixtures.mjs'), rec, made, js], dir);
  const port = path.join(dir, 'port');
  mkdirSync(port);
  for (const f of ['package.blood', 'package.lock', 'src', 'tests']) cpSync(path.join(ROOT, f), path.join(port, f), { recursive: true });
  copyFileSync(path.join(made, 'fuzz.zip'), path.join(port, 'tests/golden/fuzz.zip'));
  run('blood', ['test', 'html_to_docx.golden.fuzz', '--timeout', '900', '--show-output'], port);
});
