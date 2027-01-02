// The original and the npm package on the same random documents, in one process: every part of the .docx, what they log
// and why they fail must be the same. Pictures come from a server, drawings go through sharp. See side-by-side.mjs.
import fs from 'fs';
import http from 'http';
import JSZip from 'jszip';
import original from '../original';
import port from '../index';
import { chance, flow, options, changed, random } from './documents';

jest.setTimeout(3600000);
// See fuzz.test.js: the one known fault of 1.25.0 that the port does not copy.
const { file } = JSZip.prototype;
JSZip.prototype.file = function bytes(name, data, ...rest) {
  if (arguments.length === 1) return file.call(this, name);
  return file.call(this, name, typeof data === 'string' && !rest[0]?.base64 && !rest[0]?.binary ? Buffer.from(data) : data, ...rest);
};

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAYAAAB8ZH1oAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><circle r="4" fill="red"/></svg>';
const serve = (request, response) => {
  const name = request.url.split('?')[0].slice(1);
  if (name === 'missing') { response.writeHead(404); response.end('no'); return; }
  if (name === 'moved') { response.writeHead(302, { location: '/a.png' }); response.end(); return; }
  response.writeHead(200, { 'content-type': name === 'c.svg' ? 'image/svg+xml' : name === 'wrong-type' ? 'text/html' : 'image/png' });
  response.end(name === 'c.svg' ? SVG : name === 'empty' ? '' : PNG);
};

const outcome = async (convert, make) => {
  const logs = []; const saved = {}; const out = { logs };
  for (const level of ['log', 'info', 'warn', 'error']) {
    saved[level] = console[level];
    console[level] = (...words) => logs.push(`${level}: ${words.map(String).join(' ')}`);
  }
  try {
    const zip = await JSZip.loadAsync(await convert(...make()));
    out.parts = {};
    for (const name of Object.keys(zip.files)) out.parts[name] = (await zip.file(name)?.async('nodebuffer'))?.toString('latin1') ?? null;
  } catch (error) { out.failed = `${error.name}: ${error.message}`; } finally { Object.assign(console, saved); }
  return out;
};

test('side by side', async () => {
  const server = http.createServer(serve); await new Promise((done) => { server.listen(Number(process.env.PICTURES.match(/:(\d+)/)[1]), '127.0.0.1', done); });
  const RealDate = Date;
  global.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['2027-01-01T00:00:00.000Z'])); } static now() { return 1798761600000; } };
  const inputs = [...new Set(JSON.parse(fs.readFileSync(process.env.FN_INPUTS, 'utf8')).map((i) => i.html).filter((h) => typeof h === 'string' && h.length < 6000 && !/src=.https?:/.test(h)))];
  const report = { same: 0, sameFailure: {}, differ: 0, first: [] };
  const end = performance.now() + Number(process.env.SECONDS) * 1000;
  while (performance.now() < end) {
    const o = options();
    o.imageProcessing = { allowPrivateNetwork: chance(90), maxRetries: 1, svgHandling: ['convert', 'native', 'auto'][random(3)], verboseLogging: chance(20), suppressSharpWarning: true };
    if (chance(30)) o.math = { converter: (mathml, { display }) => { if (mathml.length % 5 === 0) throw new Error('cannot'); return `<m:oMath><m:r><m:t>${mathml.length}${display}</m:t></m:r></m:oMath>`; } };
    const equation = chance(30) ? `<p>a <math${chance(50) ? ' display="block"' : ''}><mi>x</mi><mo>&lt;</mo><mn>${random(9999)}</mn></math> b</p>` : '';
    const args = [(chance(60) ? flow(3) : changed(inputs)) + equation, o.header && chance(85) ? flow(1) : null, o, o.footer && chance(85) ? flow(1) : null];
    const make = () => args.map((v) => (v === o ? { ...structuredClone({ ...o, math: undefined }), ...(o.math ? { math: o.math } : {}) } : v));
    const a = await outcome(original, make); const b = await outcome(port, make);
    if (JSON.stringify(a) === JSON.stringify(b)) {
      if (a.failed) report.sameFailure[a.failed.slice(0, 90)] = (report.sameFailure[a.failed.slice(0, 90)] ?? 0) + 1; else report.same += 1;
    } else {
      report.differ += 1;
      const part = Object.keys(a.parts ?? {}).find((n) => a.parts[n] !== b.parts?.[n]);
      const at = part ? [...a.parts[part]].findIndex((c, i) => c !== b.parts?.[part]?.[i]) : 0;
      if (report.first.length < 8) report.first.push({ html: args[0].slice(0, 3000), failed: [a.failed, b.failed], part, a: a.parts?.[part]?.slice(Math.max(0, at - 80), at + 120), b: b.parts?.[part]?.slice(Math.max(0, at - 80), at + 120), logs: part ? undefined : [a.logs.filter((l) => !b.logs.includes(l)).slice(0, 3), b.logs.filter((l) => !a.logs.includes(l)).slice(0, 3), a.logs.length, b.logs.length] });
    }
  }
  global.Date = RealDate; server.close();
  fs.writeFileSync(process.env.REPORT, JSON.stringify(report, null, 1));
});

// As deep as the original gets before its stack ends, by the kind of element. Where it ends, the package may go on.
test('deep nesting', async () => {
  const shapes = {
    div: ['<div>', '</div>', 1600], b: ['<b>', '</b>', 1600], span: ['<span style="color:red">', '</span>', 1600], quote: ['<blockquote>', '</blockquote>', 1600],
    list: ['<ul><li>', '</li></ul>', 800], listText: ['<ol><li>a', '</li></ol>', 800], table: ['<table><tr><td>', '</td></tr></table>', 500], mixed: ['<div><ul><li><table><tr><td>', '</td></tr></table></li></ul></div>', 240],
    svg: ['<svg><g>', '</g></svg>', 300], unclosed: ['<div><p>x', '', 800], custom: ['<x-y>', '</x-y>', 1600], font: ['<div style="font-size:1.01em;margin-left:1px">', '</div>', 1500],
  };
  const report = [];
  for (const [name, [open, close, most]] of Object.entries(shapes)) {
    for (const o of [{}, { browserLayout: true, css: 'div div{color:red} li>table td{color:blue}' }]) {
      const ceiling = []; let n = most;
      const make = () => [open.repeat(n) + 'x' + close.repeat(n), null, { deterministicIds: true, createdAt: new Date(0), modifiedAt: new Date(0), ...o }];
      for (; n > 50; n = Math.floor(n * 0.8)) {
        const a = await outcome(original, make);
        if (a.failed?.startsWith('RangeError')) { ceiling.push(n); continue; }
        const b = await outcome(port, make);
        const same = JSON.stringify(a) === JSON.stringify(b);
        report.push(`${same ? 'same' : 'DIFFER'} ${name} ${n} ${JSON.stringify(o).slice(0, 22)} ${same ? a.failed ?? '' : `${a.failed} | ${b.failed}`}${ceiling.length ? ` (the original fails at ${ceiling.at(-1)})` : ''}`);
        break;
      }
    }
  }
  fs.writeFileSync(`${process.env.REPORT}.deep`, report.join('\n'));
});
