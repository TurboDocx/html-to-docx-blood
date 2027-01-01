// Records what v1.25.0 makes of random documents: new ones, and recorded ones with something changed.
// See README.md.
import fs from 'fs';
import path from 'path';
import convert from '../index';

const COUNT = Number(process.env.FUZZ_COUNT ?? 1500);
let state = Number(process.env.FUZZ_SEED ?? 20270101);
const random = (n) => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = (list) => list[random(list.length)];
const chance = (percent) => random(100) < percent;
const many = (most, make) => Array.from({ length: random(most + 1) }, make);

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAYAAAB8ZH1oAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
const length = () => pick(['0', '1px', '12px', '3.5pt', '10pt', '1cm', '0.5in', '2em', '1.5rem', '50%', '100%', '-4px', 'auto', '200px', '640px', '1e2px', ' 7px ', '5', 'calc(1px + 2px)', '']);
const color = () => pick(['red', '#f00', '#00FF00', '#12345678', 'rgb(1,2,3)', 'rgba(10, 20, 30, 0.5)', 'hsl(120, 50%, 50%)', 'rgb(10% 20% 30%)', 'transparent', 'inherit', 'auto', 'RebeccaPurple', 'nocolor', '#ggg', 'white', 'black']);
const border = () => pick([`${length()} ${pick(['solid', 'dashed', 'dotted', 'double', 'none', 'groove'])} ${color()}`, 'none', '0', '1px', 'solid', `solid 2px ${color()}`, `thin solid`]);
const STYLES = {
  color, background: color, 'background-color': color, border, 'border-top': border, 'border-bottom': border, 'border-left': border, 'border-right': border,
  'border-width': length, 'border-color': color, 'border-style': () => pick(['solid', 'dashed', 'none', 'double']), 'border-collapse': () => pick(['collapse', 'separate']),
  'font-size': () => pick([length(), 'small', 'x-large', 'larger', 'smaller', '14PT']), 'font-family': () => pick(['Arial', "'Times New Roman', serif", '"Courier New",monospace', 'x', ',', 'Segoe UI, sans-serif']),
  'font-weight': () => pick(['bold', 'normal', '700', '400', 'bolder', '500']), 'font-style': () => pick(['italic', 'normal', 'oblique']),
  'text-align': () => pick(['left', 'center', 'right', 'justify', 'start', 'middle']), 'vertical-align': () => pick(['top', 'middle', 'bottom', 'baseline', 'super']),
  'text-decoration': () => pick(['underline', 'line-through', 'none', 'underline line-through', 'underline dotted red', 'overline', 'double underline']), 'text-transform': () => pick(['uppercase', 'lowercase', 'capitalize', 'none']),
  'line-height': () => pick(['1', '1.5', '20px', '150%', 'normal', '2em', '0']), margin: () => many(4, length).join(' '), 'margin-left': length, 'margin-right': length, 'margin-top': length, 'margin-bottom': length,
  padding: () => many(5, length).join(' '), 'padding-left': length, 'padding-top': length, 'text-indent': length, width: length, height: length, 'min-width': length, 'max-width': length,
  'page-break-before': () => pick(['always', 'auto']), 'page-break-after': () => pick(['always', 'avoid']), 'page-break-inside': () => 'avoid', 'text-shadow': () => `1px 1px 2px ${color()}`,
  'list-style-type': () => pick(['disc', 'circle', 'square', 'decimal', 'lower-alpha', 'upper-roman', 'lower-alpha-bracket-end', 'decimal-leading-zero', 'x']), display: () => pick(['none', 'block', 'inline']),
  'column-span': () => pick(['2', 'all']), float: () => pick(['left', 'right', 'none']), 'table-layout': () => 'fixed', direction: () => pick(['rtl', 'ltr']), 'white-space': () => pick(['pre', 'nowrap']), 'letter-spacing': length,
};
const ATTRIBUTES = {
  width: length, height: length, align: () => pick(['left', 'center', 'right']), border: () => pick(['0', '1', '3', 'x']), colspan: () => pick(['1', '2', '3', '0', '-1', '99', 'x', '1.5']), rowspan: () => pick(['1', '2', '3', '0', '70', 'x']),
  href: () => pick(['https://example.com/?a=1&b=2', '#here', '', 'mailto:a@example.com', 'x y']), class: () => pick(['a', 'b c', 'page-break']), id: () => 'n', dir: () => pick(['rtl', 'ltr']), alt: () => pick(['A "picture"', '<alt>', '']), title: () => 't',
  start: () => pick(['3', '0', 'x']), 'data-start': () => pick(['4', '-2']), 'data-numbering': () => pick(['outline', 'x']), 'data-checklist': () => pick(['true', 'false']), 'data-checked': () => pick(['true', 'false']), 'data-strike': () => 'true',
  'data-bullet': () => pick(['\u2756', '\u2022', 'ab']), 'data-suffix': () => ')', 'data-no-spacing-after': () => pick(['', 'false']), bgcolor: color, cellpadding: () => pick(['0', '5']), cellspacing: () => '2', 'data-docx-section': () => pick(['0', '1', '7', 'x']),
  'data-transparency': () => pick(['30', '200']), 'data-page-number': () => pick(['', 'true']), lang: () => 'de',
};
const TEXTS = ['Hello', ' ', '  two  spaces ', 'a\tb', 'line\nbreak', '&amp;', '&nbsp;', '&lt;b&gt;', '&copy; &#8364; &#x1F600;', '\u00e9\u00df\ufb01', "don't na\u00efve", '\u4f60\u597d', '\u0645\u0631\u062d\u0628\u0627', '\ud83d\ude00', '&unknown;', '5 < 6', 'a & b', '\u0001x\u000b', '\u00a0', '1. first', 'AT&T', '\r\n', '', '$1 ${x}'];
const text = () => many(3, () => pick(TEXTS)).join('');
const attributes = (names) => {
  const out = [];
  if (chance(45)) out.push(`style="${many(5, () => { const key = pick(Object.keys(STYLES)); return `${key}${pick([':', ': ', ' : '])}${STYLES[key]()}${chance(5) ? ' !important' : ''}`; }).join(pick([';', '; '])).replaceAll('"', "'")}"`);
  for (const name of names) if (chance(20)) out.push(`${name}=${pick(['"', '"', "'"])}${ATTRIBUTES[name]().replaceAll('"', '&quot;').replaceAll("'", '&#39;')}`.replace(/=(["'])(.*)$/s, '=$1$2$1'));
  return out.length ? ` ${out.join(' ')}` : '';
};
const GLOBAL = ['class', 'id', 'dir', 'title', 'align', 'lang'];
const INLINE = ['span', 'strong', 'b', 'em', 'i', 'u', 'ins', 's', 'del', 'strike', 'sub', 'sup', 'mark', 'code', 'a', 'small', 'font', 'label'];
const BLOCK = ['p', 'p', 'p', 'div', 'div', 'h1', 'h2', 'h6', 'blockquote', 'pre', 'section', 'figure', 'dl', 'center', 'article'];
const element = (tag, names, inner) => `<${tag}${attributes([...GLOBAL, ...names])}>${inner}${chance(2) ? '' : `</${tag}>`}`;
const image = () => `<img src="${pick([PNG, PNG, PNG, '', 'x.png', 'data:image/png;base64,AAAA', 'data:text/plain,hi'])}"${attributes(['width', 'height', 'alt', 'data-transparency'])}${pick(['', '/'])}>`;
const inline = (depth) => many(4, () => (depth <= 0 || chance(45) ? text() : chance(10) ? image() : chance(10) ? '<br>' : element(pick(INLINE), ['href'], inline(depth - 1)))).join('');
const list = (depth) => element(pick(['ul', 'ol']), ['start', 'data-start', 'data-numbering', 'data-checklist', 'data-bullet', 'data-suffix'],
  many(4, () => (chance(5) ? text() : element('li', ['data-checked', 'data-strike'], chance(60) ? inline(2) : flow(depth - 1)))).join(chance(20) ? '\n  ' : ''));
const row = (depth) => element('tr', [], many(4, () => element(pick(['td', 'td', 'th']), ['colspan', 'rowspan', 'width', 'bgcolor'], chance(65) ? inline(1) : flow(depth - 1))).join(chance(20) ? '\n ' : ''));
const rows = (depth) => many(4, () => row(depth)).join('');
const table = (depth) => element('table', ['border', 'width', 'cellpadding', 'cellspacing', 'data-no-spacing-after', 'bgcolor'], [
  chance(15) ? '<caption>Cap</caption>' : '', chance(20) ? `<colgroup>${many(4, () => `<col${attributes(['width'])}>`).join('')}</colgroup>` : '',
  chance(25) ? element('thead', [], rows(depth)) : '', chance(60) ? element('tbody', [], rows(depth)) : rows(depth), chance(10) ? element('tfoot', [], rows(depth)) : '',
].join(''));
const flow = (depth) => many(4, () => {
  if (depth <= 0) return element('p', [], inline(1));
  const what = random(100);
  if (what < 12) return text();
  if (what < 28) return table(depth - 1);
  if (what < 44) return list(depth - 1);
  if (what < 50) return '<hr>';
  if (what < 55) return image();
  if (what < 57) return '<svg width="20" height="10" viewBox="0 0 20 10"><rect width="5" height="5" fill="red"/><script>x()</script></svg>';
  if (what < 59) return '<!-- note -->';
  return element(pick(BLOCK), ['data-docx-section'], chance(65) ? inline(3) : flow(depth - 1));
}).join(chance(25) ? '\n' : '');

const css = () => many(5, () => `${pick(['p', 'table td', '.a', '#n', 'li:first-child', 'div > p', 'h1, h2', 'td:nth-child(2n+1)', '*', 'a[href^="https"]', 'p:not(.a)', 'ul li + li', '.b.c'])} { ${many(3, () => { const key = pick(Object.keys(STYLES)); return `${key}: ${STYLES[key]()}`; }).join('; ')} }`).join('\n');
const options = () => {
  const o = { deterministicIds: true };
  if (chance(65)) o.browserLayout = true;
  if (chance(25)) o.css = css();
  if (chance(15)) o.orientation = pick(['landscape', 'portrait']);
  if (chance(15)) o.margins = { top: random(3000), left: pick(['1in', '2cm', 720]), right: 900 };
  if (chance(10)) o.pageSize = { width: pick([11906, '21cm', 5000]), height: pick([16838, '29.7cm']) };
  if (chance(15)) o.font = pick(['Arial', 'Georgia', 'X & Y']);
  if (chance(15)) o.fontSize = pick([24, '12pt', '18px', 20]);
  if (chance(10)) o.direction = 'rtl';
  if (chance(15)) o.table = { row: { cantSplit: chance(50) }, addSpacingAfter: chance(50), cellHeadings: chance(50), borderOptions: { size: random(9), stroke: pick(['nil', 'single']), color: '112233' } };
  if (chance(10)) o.numbering = { defaultOrderedListStyleType: pick(['lower-alpha', 'decimal']), levelIndent: pick([400, 'x']), hangingIndent: 200 };
  if (chance(10)) o.sections = [{ orientation: 'landscape', headerHTML: '<p>Section header</p>' }, { margins: { left: 300 } }];
  if (chance(25)) { o.header = true; o.headerType = pick(['default', 'first', 'even']); }
  if (chance(25)) { o.footer = true; o.pageNumber = chance(50); }
  if (chance(8)) o.firstPage = { headerHTML: '<p>First</p>' };
  if (chance(8)) o.skipFirstHeaderFooter = true;
  if (chance(8)) { o.lineNumber = true; o.lineNumberOptions = { start: 1, countBy: 2, restart: 'continuous' }; }
  if (chance(8)) o.decodeUnicode = true;
  if (chance(10)) o.preprocessing = { skipHTMLMinify: true };
  if (chance(10)) o.heading = { heading1: { font: 'Impact', fontSize: 40, bold: chance(50) }, heading2: { color: '#123456' } };
  if (chance(30)) o.title = text();
  return o;
};
// A recorded document with pieces cut out, repeated, or swapped with another's.
const changed = (inputs) => {
  let html = pick(inputs);
  for (let i = 0; i <= random(3); i += 1) {
    const pieces = html.split(/(?=<)/);
    const at = random(pieces.length);
    const what = random(4);
    if (what === 0) pieces.splice(at, 1 + random(3));
    else if (what === 1) pieces.splice(at, 0, ...pieces.slice(random(pieces.length)).slice(0, 4));
    else if (what === 2) pieces.splice(at, 0, ...pick(inputs).split(/(?=<)/).slice(0, 1 + random(6)));
    else pieces[at] = pieces[at].slice(0, random(pieces[at].length + 1));
    html = pieces.join('');
  }
  return html;
};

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
