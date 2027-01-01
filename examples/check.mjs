/** Builds and runs the examples on this checkout: `node examples/check.mjs`. */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.dirname(here);
const dir = mkdtempSync(path.join(tmpdir(), 'examples-'));
const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: 'inherit' });
const isDocx = (bytes) => { if (bytes.toString('latin1', 0, 2) !== 'PK') throw new Error('not a Word document'); };
try {
  cpSync(here, dir, { recursive: true });
  const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  for (const name of ['blood', 'binding']) {
    const file = path.join(dir, name, 'package.blood');
    const text = readFileSync(file, 'utf8');
    const here = text.replace(/url: "[^"]+", tag: "[^"]+"/, `url: "file://${root}", rev: "${head}"`);
    if (here === text) throw new Error(`${name}: no dependency on the port`);
    writeFileSync(file, here);
    run('blood', ['pkg', 'lock'], path.join(dir, name));
  }
  run('blood', ['run', 'demo.main'], path.join(dir, 'blood'));
  isDocx(readFileSync(path.join(dir, 'blood/hello.docx')));

  const binding = path.join(dir, 'binding');
  run('blood', ['build', '.', '--release', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '-o', 'html-to-docx.wasm'], binding);
  run('blood', ['build', '.', '--release', '--emit', 'cdylib', '-o', 'libhtml_to_docx.so'], binding);
  run('python3', ['html_to_docx.py'], path.join(dir, 'python'));
  isDocx(readFileSync(path.join(dir, 'python/hello.docx')));

  const server = spawn('node', ['server.mjs'], { cwd: path.join(dir, 'node'), env: { ...process.env, PORT: '3978' }, stdio: 'inherit' });
  try {
    const post = (body) => fetch('http://localhost:3978', { method: 'POST', body });
    for (let i = 0; ; i += 1) { try { await post('x'); break; } catch (e) { if (i === 50) throw e; await new Promise((r) => { setTimeout(r, 100); }); } }
    isDocx(Buffer.from(await (await post('<h1>Hello</h1>')).arrayBuffer()));
    const refused = await post('<div>'.repeat(5000));
    if (refused.status !== 422) throw new Error(`deep HTML answered ${refused.status}`);
  } finally { server.kill(); }

  run('npm', ['install', '--no-audit', '--no-fund', '--silent'], path.join(dir, 'react'));
  run('npm', ['run', 'build'], path.join(dir, 'react'));
  console.log('The examples work');
} finally { rmSync(dir, { recursive: true, force: true }); }
