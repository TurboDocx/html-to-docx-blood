/** Builds what the packages and the command line need from this checkout: `node tools/build.mjs wasm|library|cli <output>`. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(import.meta.dirname);
const KINDS = {
  // Room for 2,000 open elements. An engine's own stack may run out first, which it reports as an error.
  wasm: { from: 'binding', args: ['.', '--release', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '--wasm-stack-size', '33554432'] },
  library: { from: 'binding', args: ['.', '--release', '--emit', 'cdylib'] },
  cli: { from: 'cli', args: ['html_to_docx_cli.main', '--release'] },
};

/** Makes the copy of a package in `dir` use this checkout, where the original names a tag. */
export const useCheckout = (dir) => {
  const file = path.join(dir, 'package.blood');
  const text = readFileSync(file, 'utf8');
  const head = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const url = `file://${ROOT.startsWith('/') ? '' : '/'}${ROOT.replaceAll('\\', '/')}`;
  const used = text.replace(/url: "[^"]+", tag: "[^"]+"/, `url: "${url}", rev: "${head}"`);
  if (used === text) throw new Error(`${file} does not depend on the port by its tag`);
  writeFileSync(file, used);
  execFileSync('blood', ['pkg', 'lock'], { cwd: dir, stdio: 'inherit' });
};

export const build = (kind, output) => {
  const { from, args } = KINDS[kind];
  const dir = mkdtempSync(path.join(tmpdir(), 'build-'));
  try {
    cpSync(path.join(ROOT, from), dir, { recursive: true });
    useCheckout(dir);
    const made = path.join(dir, path.basename(output));
    execFileSync('blood', ['build', ...args, '-o', made], { cwd: dir, stdio: 'inherit' });
    mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
    copyFileSync(made, output);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) build(process.argv[2], process.argv[3]);
