#!/usr/bin/env node
/**
 * Runs html-to-docx's own tests, unchanged, on the npm package: node tools/mirror/npm.mjs [suite...]
 * Every suite that calls the public function runs, those that mock axios, sharp or the console too: the package is put in
 * the place of index.js. Build packages/npm/html-to-docx.wasm first.
 */
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, VERSION, checkout, inFolder, run } from './work.mjs';

/** Puts the package before index.js of the checkout `js`. Jest mocks only what is required in the checkout itself. */
export const usePackage = (js) => {
  const to = path.join(js, 'package-under-test');
  mkdirSync(to);
  for (const f of ['index.js', 'outside.js', 'private-network.js']) {
    writeFileSync(path.join(to, f), readFileSync(path.join(ROOT, 'packages/npm', f), 'utf8').replace("'#host'", "'./host'"));
  }
  copyFileSync(path.join(ROOT, 'packages/npm/html-to-docx.wasm'), path.join(to, 'html-to-docx.wasm'));
  writeFileSync(path.join(to, 'host.js'), `import dns from 'dns'; import net from 'net'; import { readFileSync } from 'fs'; import path from 'path'; import { Worker } from 'worker_threads';
let sharp; try { sharp = require('sharp'); } catch { sharp = null; }
export { Worker, dns, net, sharp };
export const load = async () => readFileSync(path.join(__dirname, 'html-to-docx.wasm'));
`);
  renameSync(path.join(js, 'index.js'), path.join(js, 'original.js'));
  writeFileSync(path.join(js, 'index.js'), "export { default } from './package-under-test/index';\n");
};

if (process.argv[1] === import.meta.filename) await inFolder((dir) => {
  const js = path.join(dir, 'js');
  const from = process.env.HTML_TO_DOCX; // a checkout with its modules, to save the download
  if (from) cpSync(from, js, { recursive: true, verbatimSymlinks: true }); else checkout(js, VERSION);
  usePackage(js);
  const wanted = process.argv.slice(2);
  const suites = wanted.length ? wanted.map((s) => `${s}.test.js`) : readdirSync(path.join(js, 'tests')).filter((f) => f.endsWith('.test.js')
    && /from '\.\.\/index(\.js)?'/.test(readFileSync(path.join(js, 'tests', f), 'utf8')));
  // These two wait for JSZip, which the package does not have: packages/npm/test.test.js has its own.
  const without = '^(?!.*(is a Blob of a Word document where there is no Buffer|is an error that says so where there is neither))';
  run('npx', ['jest', '-t', without, ...suites.map((f) => `tests/${f}`)], js);
});
