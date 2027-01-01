// Shared by the tools beside it: running a command, a checkout of html-to-docx, and a program that uses this package.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const HERE = import.meta.dirname;
export const ROOT = path.resolve(HERE, '../..');
/** The version of html-to-docx that this port mirrors. */
export const VERSION = `v${JSON.parse(readFileSync(path.join(ROOT, 'reference/package.json'), 'utf8')).version}`;

export const run = (cmd, args, cwd, env = {}) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${args[0]} failed`);
};

/** Gives `work` a folder that is gone afterwards. An error ends the program with 1. */
export const inFolder = async (work) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'h2d-mirror-'));
  try { await work(dir); } catch (e) { console.error(e.message); process.exitCode = 1; } finally { rmSync(dir, { recursive: true, force: true }); }
};

export const checkout = (dir, ref, install = true) => {
  run('git', ['clone', '-q', '--depth', '1', '--branch', ref, 'https://github.com/TurboDocx/html-to-docx.git', dir]);
  if (install) run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--silent'], dir);
};

/** Builds convert.blood.txt with the last commit of this repository, and puts index.js before it in the checkout. */
export const usePort = (dir, js) => {
  const port = path.join(dir, 'port');
  mkdirSync(path.join(port, 'src'), { recursive: true });
  copyFileSync(path.join(HERE, 'convert.blood.txt'), path.join(port, 'src/convert.blood'));
  writeFileSync(path.join(port, 'package.blood'), 'Package {\n    name: "convert"\n    toolchain: "0.0.30"\n    caps: [.Fs, .Stdio, .Clock, .Env]\n}\n');
  const head = spawnSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  run('blood', ['pkg', 'add', `file://${ROOT}`, '--name', 'html_to_docx', `--rev=${head}`], port);
  run('blood', ['build', 'convert.main', '--release', '-o', 'convert'], port);
  copyFileSync(path.join(HERE, 'index.js'), path.join(js, 'index.js'));
  return { PORT: path.join(port, 'convert') };
};
