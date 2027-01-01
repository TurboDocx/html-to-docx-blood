#!/usr/bin/env node
/**
 * Compares the speed of the committed port with the published @turbodocx/html-to-docx 1.25.0.
 * node tools/bench/run.mjs [rounds] [milliseconds per round]. Needs GNU time and unzip.
 * port.blood.txt is no .blood file, because Blood would compile it as a part of this package.
 * Both must write the same word/document.xml for a document, or the run stops.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import path from 'node:path';

const HERE = import.meta.dirname;
const ROOT = path.join(HERE, '../..');
const rounds = Number(process.argv[2] ?? 5);
const budget = process.argv[3] ?? '3000';
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.stdout}${r.stderr}${r.error ?? ''}`);
  return r;
};

const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const WORDS = 'The quick brown fox jumps over the lazy dog while seven wizards judge my vow and pack five dozen jugs';
const row = (i) => `<tr><td style="border:1px solid #ccc;padding:4px">${i}</td><td><b>Item ${i}</b></td><td style="text-align:right;color:#333">${i * 7}.00</td><td>${WORDS}</td></tr>`;
const section = (i) => `<h2>Section ${i}</h2><p style="line-height:1.5;color:#222">${WORDS}, <b>bold</b>, <i>italic</i> and <a href="https://example.com/${i}">a link</a>.</p>`
  + `<ul><li>One</li><li>Two<ol><li>Nested</li></ol></li></ul><table border="1"><tr><th>A</th><th>B</th></tr>${times(5, (j) => `<tr><td>${j}</td><td>${WORDS}</td></tr>`)}</table>`;
const DOCUMENTS = {
  'One heading, one paragraph': ['<h1>Hello</h1><p>From <b>Blood</b>.</p>', {}],
  'Report, 20 sections': [times(20, section), {}],
  'Report, 20 sections, style sheet and browser layout': [times(20, section), { browserLayout: true, css: 'h2{color:#900;margin-top:20px} ul li{margin-left:10px} table td:first-child{font-weight:bold} p a{color:green}' }],
  '2,000 paragraphs': [times(2000, (i) => `<p style="color:#333;margin-bottom:8px">${i} ${WORDS} <b>bold</b> <i>italic</i></p>`), {}],
  'List of 2,000 items': [`<ul>${times(2000, (i) => `<li>${i} ${WORDS}</li>`)}</ul>`, {}],
  'Table of 1,000 rows': [`<table>${times(1000, row)}</table>`, {}],
};

const dir = mkdtempSync(path.join(tmpdir(), 'h2d-bench-'));
try {
  mkdirSync(path.join(dir, 'src'));
  copyFileSync(path.join(HERE, 'port.blood.txt'), path.join(dir, 'src/bench.blood'));
  writeFileSync(path.join(dir, 'package.blood'), 'Package {\n    name: "bench"\n    toolchain: "0.0.30"\n    caps: [.Fs, .Stdio, .Clock, .Env]\n}\n');
  const rev = run('git', ['-C', ROOT, 'rev-parse', 'HEAD']).stdout.trim();
  run('blood', ['pkg', 'add', `file://${path.resolve(ROOT)}`, '--name', 'html_to_docx', `--rev=${rev}`], { cwd: dir });
  run('blood', ['build', 'bench.main', '--release', '-o', 'port'], { cwd: dir });
  const js = process.env.ORIGINAL ?? dir;
  if (!existsSync(path.join(js, 'node_modules/@turbodocx/html-to-docx'))) {
    run('npm', ['install', '--prefix', dir, '--ignore-scripts', '--no-audit', '--no-fund', '@turbodocx/html-to-docx@1.25.0']);
  }
  const sides = { original: [process.execPath, path.join(HERE, 'original.mjs'), js], port: [path.join(dir, 'port')] };

  const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  // Milliseconds of each conversion, of the whole process, and its peak memory in MB.
  const measure = (side, files, ms) => {
    const start = performance.now();
    const r = run('/usr/bin/time', ['-f', '%M', ...sides[side], ...files, ms]);
    return { each: r.stdout.trim().split('\n').map(Number), whole: performance.now() - start, memory: Number(r.stderr.trim().split('\n').pop()) / 1024 };
  };

  console.log(`commit ${rev.slice(0, 7)}, ${cpus()[0].model}, Node ${process.version}, ${rounds} rounds of ${budget} ms\n`);
  console.log('| Document | HTML | Warm, original | Warm, port | | One run, original | One run, port | | Memory, original | Memory, port |');
  console.log('|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|');
  for (const [name, [html, options]] of Object.entries(DOCUMENTS)) {
    const h = path.join(dir, 'in.html'); const o = path.join(dir, 'options.json');
    writeFileSync(h, html); writeFileSync(o, JSON.stringify(options));
    const got = { original: { warm: [], whole: [], memory: [] }, port: { warm: [], whole: [], memory: [] } };
    for (let i = 0; i < rounds; i += 1) {
      for (const side of i % 2 ? ['port', 'original'] : ['original', 'port']) {
        const out = path.join(dir, `${side}.docx`);
        const warm = measure(side, [h, o, out], budget).each;
        // The first half warms up: Node compiles hot code only after a while.
        got[side].warm.push(median(warm.slice(warm.length >> 1)));
        const once = measure(side, [h, o, out], '0');
        got[side].whole.push(once.whole); got[side].memory.push(once.memory);
      }
      const xml = Object.keys(sides).map((side) => run('unzip', ['-p', path.join(dir, `${side}.docx`), 'word/document.xml']).stdout);
      if (xml[0] !== xml[1]) throw new Error(`${name}: the two documents differ`);
    }
    const cell = (key, unit, digits) => {
      const [a, b] = ['original', 'port'].map((side) => median(got[side][key]));
      return `${a.toFixed(digits)} ${unit} | ${b.toFixed(digits)} ${unit}${key === 'memory' ? '' : ` | ${(a / b).toFixed(1)}x`}`;
    };
    console.log(`| ${name} | ${(html.length / 1024).toFixed(1)} KB | ${cell('warm', 'ms', 2)} | ${cell('whole', 'ms', 0)} | ${cell('memory', 'MB', 0)} |`);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
