#!/usr/bin/env node
/**
 * Runs tests/shared/ on html-to-docx and on the port: node tools/mirror/shared.mjs [branch]
 * A behaviour that is changed or fixed here gets its test there, so this fails until both have it.
 * The default branch is develop, where html-to-docx takes its fixes first.
 */
import { copyFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, checkout, inFolder, run, usePort } from './work.mjs';

await inFolder((dir) => {
  const js = path.join(dir, 'js');
  checkout(js, process.argv[2] ?? 'develop');
  const shared = path.join(ROOT, 'tests/shared');
  const files = readdirSync(shared).filter((f) => f.endsWith('.test.js'));
  for (const f of files) copyFileSync(path.join(shared, f), path.join(js, 'tests', `shared-${f}`));
  const both = (env) => { try { run('npx', ['jest', '--ci', ...files.map((f) => `tests/shared-${f}`)], js, env); return true; } catch { return false; } };
  console.log('--- html-to-docx'); const original = both({});
  const env = usePort(dir, js);
  console.log('--- the port'); const port = both(env);
  if (!original) throw new Error('html-to-docx fails tests/shared: take the change there too');
  if (!port) throw new Error('the port fails tests/shared');
});
