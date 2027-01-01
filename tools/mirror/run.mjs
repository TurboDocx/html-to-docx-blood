#!/usr/bin/env node
/**
 * Runs html-to-docx's own tests, unchanged, on the Blood port: node tools/mirror/run.mjs [branch or tag] [suite...]
 * The default is the version in reference/. Without suites it runs every one that only calls the public function:
 * the rest mock or import JavaScript modules, and are ported in tests/. The LibreOffice suites need soffice and gs.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { VERSION, checkout, inFolder, run, usePort } from './work.mjs';

const [ref = VERSION, ...wanted] = process.argv.slice(2);
await inFolder((dir) => {
  const js = path.join(dir, 'js');
  checkout(js, ref);
  const env = usePort(dir, js);
  const suites = wanted.length ? wanted.map((s) => `${s}.test.js`) : readdirSync(path.join(js, 'tests')).filter((f) => {
    if (!f.endsWith('.test.js')) return false;
    const text = readFileSync(path.join(js, 'tests', f), 'utf8');
    return /from '\.\.\/index(\.js)?'/.test(text) && !/jest\.(mock|spyOn|fn)\b|from '\.\.\/src|axios|from '\.\/helpers\//.test(text);
  });
  console.log(`${ref}: ${suites.join(' ')}`);
  run('npx', ['jest', ...suites.map((f) => `tests/${f}`)], js, { ...env, RENDER_TESTS: '1' });
});
