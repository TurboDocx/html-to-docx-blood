#!/usr/bin/env node
/**
 * Converts random documents with html-to-docx and with the npm package, in one process, for a number of seconds:
 * node tools/mirror/side-by-side.mjs [seed] [seconds]. Pictures come from a local server and drawings go through sharp.
 * Build packages/npm/html-to-docx.wasm first. random.mjs compares the Blood package the same way, without a network.
 */
import { copyFileSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { manifest, recordings } from '../suites.mjs';
import { usePackage } from './npm.mjs';
import { HERE, ROOT, VERSION, checkout, inFolder, run } from './work.mjs';

const seed = process.argv[2] ?? String(Math.floor(Date.now() / 86400000));
const seconds = process.argv[3] ?? '60';
await inFolder((dir) => {
  const js = path.join(dir, 'js');
  const from = process.env.HTML_TO_DOCX;
  if (from) cpSync(from, js, { recursive: true, verbatimSymlinks: true }); else checkout(js, VERSION);
  if (!from) run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--silent', 'sharp@0.34'], js);
  usePackage(js);
  copyFileSync(path.join(ROOT, 'tools/oracle/documents.js'), path.join(js, 'tests/documents.js'));
  copyFileSync(path.join(HERE, 'side-by-side.test.js'), path.join(js, 'tests/side-by-side.test.js'));
  writeFileSync(path.join(js, 'tests/helpers/check-every-document.js'), ''); // knows index.js only, and reports known faults
  const inputs = Object.keys(manifest).flatMap((s) => recordings(s)?.cases ?? []).map((c) => c.input);
  writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(inputs));
  const report = path.join(dir, 'report.json');
  run('npx', ['jest', 'tests/side-by-side.test.js', '-w', '1', '--silent', '--coverage=false'], js, {
    FN_INPUTS: path.join(dir, 'inputs.json'), FUZZ_SEED: seed, SECONDS: seconds, REPORT: report, PICTURES: `http://127.0.0.1:${20000 + (Number(seed) % 20000)}/`,
  });
  const found = JSON.parse(readFileSync(report, 'utf8'));
  console.log(`seed ${seed}: ${JSON.stringify(found, null, 1)}`);
  const deep = readFileSync(`${report}.deep`, 'utf8');
  console.log(deep);
  if (found.differ > 0 || deep.includes('DIFFER') || found.same === 0) throw new Error('documents differ');
});
