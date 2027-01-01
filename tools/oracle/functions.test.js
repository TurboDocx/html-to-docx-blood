// Records what each function of v1.25.0's renderer answers while it converts every document of the
// recordings. A call is kept when the same arguments, written as JSON and read again, give the same answer.
// See README.md.
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fragment } from 'xmlbuilder2';
import { VNode, VText } from '../src-fn/vdom/index';
import { enc as encode } from '../src-rec/rec';

const CAP = 250; // calls kept per function
const LONGEST = 40000;
let state = 20270102;
const random = (n) => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};

// Private helpers that the port writes otherwise, and what depends on a package this checkout has not (sharp).
const SKIPPED = ['utils/style.hasNoValue', 'utils/image.convertSVGUnitToPixels', 'utils/image.convertSVGtoPNG'];
// Which zip a function of xml-builder.js goes to, by the line it starts on.
const SECTIONS = [[1601, 'text'], [2402, 'run'], [2798, 'paragraph'], [3169, 'image'], [3403, 'paragraph'], [5153, 'cell'], [5989, 'table'], [9999, 'image']];
const suiteOf = (name, line) => {
  const [module] = name.split('.');
  if (module === 'helpers/xml-builder') return SECTIONS.find(([end]) => line < end)[1];
  return { 'helpers/render-document-file': 'render', 'utils/svg': 'svg', 'utils/math': 'math', 'utils/style': 'text', 'utils/image': 'image' }[module];
};

let DocxDocument;
let ListStyleBuilder;
const isXML = (v) => v && typeof v === 'object' && typeof v.ele === 'function' && typeof v.import === 'function';
const HIDDEN = new Set(['zip', 'htmlString', 'documentXML', '_imageCache']);
// Documents and XML fragments are marked; everything else is written as the other recordings write it.
const mark = (v, seen = new Map()) => {
  if (!v || typeof v !== 'object') return v;
  if (isXML(v)) return { $xml: v.toString() };
  if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) { const out = []; seen.set(v, out); v.forEach((x) => out.push(mark(x, seen))); return out; }
  if (v instanceof DocxDocument) {
    const out = {}; seen.set(v, out);
    for (const k of Object.keys(v)) if (!HIDDEN.has(k) && typeof v[k] !== 'function') out[k] = mark(v[k], seen);
    return { $doc: out };
  }
  if (v instanceof Map) { const out = new Map(); seen.set(v, out); v.forEach((x, k) => out.set(k, mark(x, seen))); return out; }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && !(v instanceof ListStyleBuilder) && v.type !== 'VirtualNode') return v;
  const out = Object.create(proto); seen.set(v, out);
  for (const k of Object.keys(v)) out[k] = mark(v[k], seen);
  return out;
};
const enc = (v) => encode(mark(v));
const dec = (v) => {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(dec);
  if ('$undefined' in v) return undefined;
  if ('$number' in v) return Number(v.$number);
  if ('$date' in v) return new Date(v.$date);
  if ('$xml' in v) return fragment({ namespaceAlias: { w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main' } });
  if ('$vtext' in v) return Object.assign(Object.create(VText.prototype), { text: dec(v.$vtext) });
  if ('$map' in v) return new Map(v.$map.map(([k, x]) => [k, dec(x)]));
  const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, dec(x)]));
  if ('$vnode' in v) return Object.assign(Object.create(VNode.prototype), fields(v.$vnode));
  if ('$doc' in v) {
    const d = Object.assign(Object.create(DocxDocument.prototype), fields(v.$doc));
    d.ListStyleBuilder = Object.assign(Object.create(ListStyleBuilder.prototype), d.ListStyleBuilder);
    const folder = { folder: () => folder, file: () => folder };
    d.zip = folder;
    return d;
  }
  return fields(v);
};

const functions = {};
const kept = {};
let isRecording = false;
globalThis.__trace = (name, line, f) => {
  functions[name] = { f, line, calls: 0, seen: new Set() };
  kept[name] = [];
  return (...args) => {
    const own = functions[name];
    if (!isRecording) return f(...args);
    own.calls += 1;
    let before;
    try { before = enc(args); } catch { return f(...args); }
    const text = JSON.stringify(before);
    // Fragments can only be given when they are still empty.
    if (text.length > LONGEST || /"\$(function|cycle|other|bytes|error)"/.test(text) || /"\$xml":"[^"]/.test(text)) return f(...args);
    const id = createHash('sha1').update(text).digest('base64');
    if (own.seen.has(id)) return f(...args);
    own.seen.add(id);
    const slot = own.seen.size <= CAP ? own.seen.size - 1 : random(own.seen.size);
    if (slot >= CAP) return f(...args);
    const keep = (row) => {
      const after = enc(args);
      if (JSON.stringify(after) !== text) row.after = after;
      kept[name][slot] = { fn: name, args: before, fetches: [], ...row };
    };
    let out;
    try { out = f(...args); } catch (error) { keep({ throws: String(error.message) }); throw error; }
    if (!out || typeof out.then !== 'function') { keep({ out: enc(out) }); return out; }
    return out.then((v) => { keep({ out: enc(v) }); return v; }, (error) => { keep({ throws: String(error.message) }); throw error; });
  };
};

const quietly = async (call) => {
  const logs = []; const saved = {};
  for (const level of ['log', 'info', 'warn', 'error']) { saved[level] = console[level]; console[level] = (...words) => logs.push([level, words.map((x) => (typeof x === 'string' ? x : x instanceof Error ? String(x) : JSON.stringify(x) ?? String(x)))]); }
  try { return [await call(), logs]; } finally { Object.assign(console, saved); }
};

jest.setTimeout(3000000);

test('functions', async () => {
  DocxDocument = (await import('../src-fn/docx-document')).default;
  ListStyleBuilder = (await import('../src-fn/utils/list')).default;
  const convert = (await import('../index-fn')).default;
  const inputs = JSON.parse(fs.readFileSync(process.env.FN_INPUTS, 'utf8'));
  for (let i = inputs.length - 1; i > 0; i -= 1) { const j = random(i + 1); [inputs[i], inputs[j]] = [inputs[j], inputs[i]]; }
  let failed = 0;
  for (const { html, header, options, footer } of inputs) {
    isRecording = true;
    try { await quietly(() => convert(html, header, { ...dec(options ?? {}), deterministicIds: true }, footer)); } catch { failed += 1; }
    isRecording = false;
  }
  const report = [`${inputs.length} documents, ${failed} refused`];
  for (const [name, { f, line, calls }] of Object.entries(functions)) {
    let same = 0; let other = 0;
    if (SKIPPED.includes(name)) continue;
    for (const row of kept[name].filter(Boolean)) {
      const args = dec(row.args);
      const again = {};
      const [, logs] = await quietly(async () => { try { again.out = enc(await f(...args)); } catch (error) { again.throws = String(error.message); } });
      const after = enc(args);
      if (JSON.stringify(after) !== JSON.stringify(row.args)) again.after = after;
      if (JSON.stringify([again.out, again.throws, again.after]) !== JSON.stringify([row.out, row.throws, row.after])) { other += 1; continue; }
      if (logs.length > 0) row.logs = logs;
      same += 1;
      fs.appendFileSync(path.join(process.env.REC_DIR, 'unit', `fn-${suiteOf(name, line)}.test.js.jsonl`), `${JSON.stringify(row)}\n`);
    }
    report.push(`${name}: ${calls} calls, ${same} kept, ${other} not repeatable`);
  }
  fs.writeFileSync(path.join(process.env.REC_DIR, 'report.txt'), report.join('\n'));
});
