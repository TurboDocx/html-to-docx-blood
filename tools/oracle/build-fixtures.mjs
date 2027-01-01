// Turns the recorder's .jsonl files into tests/golden/<suite>.zip (see tools/oracle/README.md).
// Usage: node build-fixtures.mjs <recordings dir> <out dir> <dir holding node_modules/jszip>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [recDir, outDir, modules] = process.argv.slice(2);
const JSZip = createRequire(path.resolve(modules, 'x.js'))('jszip');
const sha = (x) => createHash('sha256').update(x).digest('hex');
const bytes = (s) => Buffer.from(s, 'utf8');

// Canonical form of a JSON value; support_tests.blood `canonical` writes the same bytes.
export const canonical = (v) => {
  if (v === null || v === undefined) return 'z';
  if (v === true) return 't';
  if (v === false) return 'f';
  if (typeof v === 'number') return `n${v};`;
  if (typeof v === 'string') return `s${bytes(v).length}:${v}`;
  if (Array.isArray(v)) return `[${v.map(canonical).join('')}]`;
  const keys = Object.keys(v).sort((a, b) => Buffer.compare(bytes(a), bytes(b)));
  return `{${keys.map((k) => canonical(k) + canonical(v[k])).join('')}}`;
};
// A converter function is replayed from its recorded answers, so its source is not part of the key.
const plain = (v) => {
  if (Array.isArray(v)) return v.map(plain);
  if (!v || typeof v !== 'object') return v;
  if ('$function' in v) return { $function: true };
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
};
const replayOf = (fetches, blob) => (fetches ?? []).map((f) => ({ ...f, ...(f.data == null ? {} : { data: blob(Buffer.from(f.data, 'base64')) }), ...(f.png == null ? {} : { raster: blob(Buffer.from(f.raster, 'base64')), png: blob(Buffer.from(f.png, 'base64')) }) }));
// A Blood string is UTF-8, which cannot hold half a surrogate pair. v1.25.0 leaves those out as well.
const whole = (_, v) => (typeof v === 'string' ? v.replace(/\p{Cs}/gu, '') : v);
const linesOf = (file) => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l, whole)) : [];
const EPOCH = { date: new Date('1980-01-01T00:00:00Z'), createFolders: false };

mkdirSync(outDir, { recursive: true });
let total = 0; let totalCalls = 0;
for (const file of [...new Set([recDir, path.join(recDir, 'unit')].flatMap((d) => readdirSync(d)))].filter((f) => f.endsWith('.jsonl')).sort()) {
  const suite = file.replace('.test.js.jsonl', '');
  const cases = [];
  const byKey = new Map();
  const blobs = new Map();
  const blob = (b) => { const id = sha(b).slice(0, 16); blobs.set(id, b); return id; };
  for (const r of linesOf(path.join(recDir, file))) {
    if (r.error) { console.log(`skip ${suite}: ${r.error}`); continue; }
    const [html = null, header = null, options = null, footer = null] = r.args.map(plain);
    const input = { html, header, options, footer };
    const key = sha(Buffer.from(['html', 'header', 'options', 'footer'].map((k) => canonical(input[k])).join(''), 'utf8')).slice(0, 24);
    const zip = await JSZip.loadAsync(Buffer.from(r.docx, 'base64'));
    const parts = [];
    for (const [name, f] of Object.entries(zip.files)) parts.push([name, f.dir ? null : blob(await f.async('nodebuffer'))]);
    const replay = replayOf(r.fetches, blob);
    const logs = (r.logs ?? []).map(([level, words]) => [level, words.join(' ')]);
    const body = JSON.stringify([replay, r.math ?? [], logs, parts]);
    const same = byKey.get(key) ?? [];
    byKey.set(key, same);
    let hit = same.find((c) => c.body === body);
    if (!hit) {
      hit = { body, entry: { key, variant: same.length, tests: [], input, fetches: replay, math: r.math ?? [], logs, parts } };
      same.push(hit);
      cases.push(hit.entry);
    }
    if (!hit.entry.tests.includes(r.test)) hit.entry.tests.push(r.test);
  }
  const calls = [];
  const seenCalls = new Set();
  for (const r of linesOf(path.join(recDir, 'unit', file))) {
    const call = { key: sha(Buffer.from(canonical(r.fn) + canonical(plain(r.args)), 'utf8')).slice(0, 24), fn: r.fn, args: plain(r.args), fetches: replayOf(r.fetches, blob), math: [] };
    if ('throws' in r) call.throws = r.throws; else call.out = plain(r.out);
    if (r.after) call.after = plain(r.after);
    if (r.logs) call.logs = r.logs.map(([level, words]) => [level, words.join(' ')]);
    const body = JSON.stringify(call);
    if (seenCalls.has(body)) continue;
    seenCalls.add(body);
    call.variant = calls.filter((c) => c.key === call.key).length;
    calls.push(call);
  }
  const out = new JSZip();
  // As bytes: JSZip breaks an emoji on the edge of a block when it is given a string.
  out.file('index.json', Buffer.from(JSON.stringify({ suite, source: 'v1.25.0', cases, calls })), EPOCH);
  for (const [id, b] of [...blobs].sort(([a], [b]) => (a < b ? -1 : 1))) out.file(`blobs/${id}`, b, EPOCH);
  writeFileSync(path.join(outDir, `${suite}.zip`), await out.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }));
  total += cases.length; totalCalls += calls.length;
  const variants = cases.filter((c) => c.variant > 0).length;
  const callVariants = calls.filter((c) => c.variant > 0).length;
  if (variants || callVariants) console.log(`${suite}: ${variants} extra variants, ${callVariants} of calls`);
}
console.log(`${total} cases, ${totalCalls} internal calls`);
