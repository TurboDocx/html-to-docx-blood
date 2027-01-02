// Records what v1.25.0 makes of random documents: new ones, and recorded ones with something changed.
// See README.md.
import fs from 'fs';
import path from 'path';
import convert from '../index';
import { chance, flow, options, changed } from './documents';

const COUNT = Number(process.env.FUZZ_COUNT ?? 1500);
jest.setTimeout(3600000);
// JSZip breaks an emoji on the edge of a block when it is given a string, and v1.25.0 gives it strings. The port
// does not copy that. Remove this once html-to-docx `main` gives JSZip bytes.
const zip = require('jszip').prototype;
const { file } = zip;
zip.file = function bytes(name, data, ...rest) {
  if (arguments.length === 1) return file.call(this, name);
  return file.call(this, name, typeof data === 'string' && !rest[0]?.base64 && !rest[0]?.binary ? Buffer.from(data) : data, ...rest);
};

test('fuzz', async () => {
  const RealDate = Date;
  global.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['2027-01-01T00:00:00.000Z'])); } static now() { return 1798761600000; } };
  const inputs = [...new Set(JSON.parse(fs.readFileSync(process.env.FN_INPUTS, 'utf8')).map((i) => i.html).filter((h) => typeof h === 'string' && h.length < 6000 && !/src=.https?:/.test(h)))];
  const report = { kept: 0, refused: {} };
  for (let i = 0; i < COUNT; i += 1) {
    const o = options();
    const args = [chance(60) ? flow(3) : changed(inputs), o.header && chance(85) ? flow(1) : null, o, o.footer && chance(85) ? flow(1) : null];
    // Half an emoji, from a cut: a Blood string is UTF-8 and cannot hold it. JSON.stringify escapes only such halves.
    if (/\\ud[89a-f]/.test(JSON.stringify(args))) continue;
    const given = JSON.parse(JSON.stringify(args));
    const logs = []; const saved = {};
    for (const level of ['log', 'info', 'warn', 'error']) { saved[level] = console[level]; console[level] = (...words) => logs.push([level, words.map((x) => (typeof x === 'string' ? x : x instanceof Error ? String(x) : JSON.stringify(x) ?? String(x)))]); }
    let docx;
    try { docx = await convert(...args); } catch (error) { report.refused[error.message.slice(0, 80)] = (report.refused[error.message.slice(0, 80)] ?? 0) + 1; } finally { Object.assign(console, saved); }
    if (!docx || docx.length > 1500000) continue;
    report.kept += 1;
    fs.appendFileSync(path.join(process.env.REC_DIR, 'fuzz.test.js.jsonl'), `${JSON.stringify({ args: given, docx: Buffer.from(docx).toString('base64'), logs, fetches: [], math: [], test: 'fuzz' })}\n`);
  }
  fs.writeFileSync(path.join(process.env.REC_DIR, 'report.json'), JSON.stringify(report, null, 1));
});
