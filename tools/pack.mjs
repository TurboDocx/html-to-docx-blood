/** Builds, tests and packs the npm, Python and .NET packages into `dist/`. Needs npm, Python 3.10 and the .NET 8 SDK. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { build } from './build.mjs';

const ROOT = path.dirname(import.meta.dirname);
const DIST = path.join(ROOT, 'dist');
const run = (command, args, cwd, env) => execFileSync(command, args, { cwd: path.join(ROOT, 'packages', cwd), stdio: 'inherit', env: { ...process.env, ...env } });

mkdirSync(DIST, { recursive: true });
const wasm = path.join(DIST, 'html-to-docx.wasm');
build('wasm', wasm);
for (const [name, source] of [['npm', '.'], ['python', 'src/turbodocx_html_to_docx'], ['dotnet', 'src']]) {
  const dir = path.join(ROOT, 'packages', name);
  copyFileSync(wasm, path.join(dir, source, 'html-to-docx.wasm'));
  for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) copyFileSync(path.join(ROOT, file), path.join(dir, file));
}
run('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund', '--silent'], 'npm');
run('npm', ['test'], 'npm');
run('npm', ['pack', '--pack-destination', DIST], 'npm');
run('python3', ['-m', 'pip', 'install', '--quiet', 'build', 'wasmtime'], 'python');
run('python3', ['tests/test_convert.py'], 'python', { PYTHONPATH: 'src' });
run('python3', ['-m', 'build', '--outdir', DIST], 'python');
run('dotnet', ['run', '--project', 'test'], 'dotnet');
run('dotnet', ['pack', 'src', '-c', 'Release', '-o', DIST], 'dotnet');
