// Records what each stage of v1.25.0 makes of every HTML of the recordings, and of broken variants of it,
// so that a stage can be ported and proven before the rest exists. See README.md.
import fs from 'fs';
import path from 'path';
import { create, fragment } from 'xmlbuilder2';
import { decode } from 'html-entities';
import { minifyHTMLString } from '../index';
import createHTMLtoVDOM from '../src/helpers/html-parser';
import normalizeOptions from '../src/utils/options-utils';
import { contrastOf, fixupColorCode, isColorCode, isLightColor } from '../src/utils/color-conversion';
import { fontFamilyToTableObject } from '../src/utils/font-family-conversion';
import * as units from '../src/utils/unit-conversion';
import { isValidUrl } from '../src/utils/url';
import { escapeXml, removeNotAllowedInXML } from '../src/utils/xml-escape';
import { isPrivateAddress } from '../src/utils/private-network';
import { buildOmmlFragment, escapeOmmlText, getMathTextContent, isDisplayMath, serializeVNodeToMathML } from '../src/utils/math';
import { pickInheritedStyles } from '../src/utils/style';
import { sanitizeSVGVNode } from '../src/utils/svg-sanitizer';
import { getMimeType, guessMimeTypeFromBase64, parseDataUrl, parseSVGDimensions } from '../src/utils/image';
import generateStyles from '../src/schemas/styles';
import generateTheme from '../src/schemas/theme';
import { enc } from '../src-rec/rec';

const corpus = JSON.parse(fs.readFileSync(process.env.STAGE_CORPUS, 'utf8'));
const LONGEST = 8000;

// mulberry32: the same variants on every run.
let state = 20270101;
const random = (n) => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = (all) => all[random(all.length)];
const BITS = ['<', '>', '</', '/>', '"', "'", '=', '&', '&amp;', '&nbsp;', '&#9;', '&#x1F600;', '&notit;', ' ', '\n', '\t', '\u00a0', '<!--', '-->', '<!-', '<![CDATA[', ']]>', '<?', '<!DOCTYPE html>', '<br>', '<p>', '</p>', '<li>', '<td>', '<tr>', '</table>', '<pre>\n', '<script>', '</script>', '<style>', '</style>', '<textarea>', '<title>', '<svg viewBox="0 0 1 1">', '<option>', '<math>', '</b>', '\u{1F600}', '\u0000', ';', ':', 'é'];
const broken = (text) => {
  let out = text;
  for (let n = 1 + random(3); n > 0; n -= 1) {
    const at = random(out.length + 1);
    const to = Math.min(out.length, at + 1 + random(12));
    out = pick([() => out.slice(0, at) + pick(BITS) + out.slice(at), () => out.slice(0, at) + out.slice(to), () => out.slice(0, to) + out.slice(at)])();
  }
  return out.toWellFormed();
};

// Blood's JSON reader stops at 256 levels; deeper HTML is covered by the whole documents.
const depth = (v) => (v && typeof v === 'object' ? 1 + Math.max(0, ...Object.values(v).map(depth)) : 0);
const write = async (suite, fn, args, call) => {
  const row = { fn, args: enc(args), fetches: [] };
  const logs = [];
  const saved = {};
  for (const level of ['log', 'info', 'warn', 'error']) {
    saved[level] = console[level];
    console[level] = (...words) => logs.push([level, words.map(String)]);
  }
  try { row.out = enc(await call()); } catch (error) { row.throws = String(error.message); }
  Object.assign(console, saved);
  if (logs.length > 0) row.logs = logs;
  if (depth(row) > 250) return row.out;
  fs.appendFileSync(path.join(process.env.REC_DIR, 'unit', `stage-${suite}.test.js.jsonl`), `${JSON.stringify(row)}\n`);
  return row.out;
};

const html = [...new Set(corpus.html)].filter((h) => h.length <= LONGEST);
const variants = Array.from({ length: 1500 }, () => broken(pick(html))).filter((h) => h.length <= 3000);
const convertHTML = createHTMLtoVDOM();

jest.setTimeout(600000);

test('minify', async () => {
  for (const keepMath of [false, true]) {
    for (const htmlString of [...html, ...variants]) {
      if (keepMath && !/<math/i.test(htmlString)) continue;
      await write('minify', 'index.minifyHTMLString', [{ htmlString, keepMath }], () => minifyHTMLString({ htmlString, keepMath }));
    }
  }
});

const svgs = [];
const maths = [];
const styles = new Map();
const visit = (node) => {
  if (!node || node.text !== undefined) return;
  if (node.tagName === 'svg') svgs.push(node);
  if (node.tagName === 'math') maths.push(node);
  if (node.properties?.style) styles.set(JSON.stringify(node.properties.style), node.properties.style);
  (node.children ?? []).forEach(visit);
};

test('parse', async () => {
  const seen = new Set();
  const parse = async (suite, options, text) => {
    const id = JSON.stringify([options, text]);
    if (seen.has(id)) return;
    seen.add(id);
    await write(suite, 'helpers/html-parser.default()', [options, text], () => { const tree = convertHTML(options, text); [tree].flat().forEach(visit); return tree; });
  };
  for (const text of [...html, ...variants]) {
    const small = await minifyHTMLString({ htmlString: text, keepMath: false });
    await parse('parse', {}, text);
    if (small) await parse('parse', { browserLayout: true }, small);
  }
  const sheets = [...new Set(corpus.css)].filter((c) => c.length <= LONGEST);
  const own = html.filter((h) => /<style/i.test(h));
  for (const [text, css] of corpus.styled) if (text.length <= LONGEST && css.length <= LONGEST) await parse('css', { css }, text);
  for (const text of own) await parse('css', { css: '' }, text);
  for (let n = 0; n < 600; n += 1) await parse('css', { css: n % 3 ? broken(pick(sheets)) : pick(sheets) }, pick([...own, ...html]));
});

test('values', async () => {
  const declared = [...new Set([...styles.values()].flatMap((s) => Object.values(s)))];
  const numbers = [0, 1, -1, 0.5, 1.5, 2.5, 10.4, 11, 12.75, 96, 100.1, 1e6, 1e21, NaN];
  const texts = [...new Set([...declared, ...Array.from({ length: 400 }, () => broken(pick(declared)))])].filter((t) => t.length <= 2000);
  for (const t of texts) {
    await write('values', 'utils/color-conversion.fixupColorCode', [t], () => fixupColorCode(t));
    await write('values', 'utils/color-conversion.isColorCode', [t], () => isColorCode(t));
    await write('values', 'utils/font-family-conversion.fontFamilyToTableObject', [t, 'Arial'], () => fontFamilyToTableObject(t, 'Arial'));
    await write('values', 'utils/url.isValidUrl', [t], () => isValidUrl(t));
    await write('values', 'utils/xml-escape.escapeXml', [t], () => escapeXml(t));
    await write('values', 'utils/xml-escape.removeNotAllowedInXML', [t], () => removeNotAllowedInXML(t));
  }
  const colors = [...new Set(texts.map((t) => fixupColorCode(t)))].filter((c) => /^[0-9a-f]{6}$/i.test(c));
  for (const c of colors) {
    await write('values', 'utils/color-conversion.isLightColor', [c], () => isLightColor(c));
    await write('values', 'utils/color-conversion.contrastOf', [c, 'ffffff'], () => contrastOf(c, 'ffffff'));
  }
  for (const [name, f] of Object.entries(units)) if (typeof f === 'function') for (const n of numbers) await write('values', `utils/unit-conversion.${name}`, [n], () => f(n));
  for (const s of styles.values()) await write('values', 'utils/style.pickInheritedStyles', [s], () => pickInheritedStyles(s));
  for (const t of [...corpus.html.filter((h) => h.includes('&')).slice(0, 400), ...variants.filter((h) => h.includes('&'))].filter((h) => h.length <= 2000)) await write('values', 'html-entities.decode', [t], () => decode(t));
  for (const o of corpus.options) await write('values', 'utils/options-utils.default', [o], () => normalizeOptions(o));
  for (const o of corpus.options.filter((x) => x.heading || x.font || x.fontSize || x.lang)) {
    const n = normalizeOptions(o);
    await write('values', 'schemas/styles.default', [n.font, n.fontSize, n.complexScriptFontSize, n.lang, n.heading], () => generateStyles(n.font, n.fontSize, n.complexScriptFontSize, n.lang, n.heading));
    await write('values', 'schemas/theme.default', [n.font], () => generateTheme(n.font));
  }
  const octets = [0, 1, 9, 10, 100, 127, 168, 169, 172, 192, 198, 223, 224, 255, 256];
  for (let n = 0; n < 400; n += 1) { const a = [pick(octets), pick([0, 15, 16, 18, 31, 32, 63, 64, 127, 128, 168, 254]), pick([0, 1, 129, 255]), pick(octets)].join('.'); await write('values', 'utils/private-network.isPrivateAddress', [a], () => isPrivateAddress(a)); }
  const groups = ['::', '::1', ':', 'fe80', 'fc00', 'ff02', '2001', '2002', '2606', '0', '64', 'ff9b', 'ffff', '7f00', '1', '127.0.0.1', '8.8.8.8', '%eth0', 'db8', '3fff'];
  for (let n = 0; n < 800; n += 1) { const a = Array.from({ length: 1 + random(8) }, () => pick(groups)).join(pick([':', ':', '::', ''])); await write('values', 'utils/private-network.isPrivateAddress', [a], () => isPrivateAddress(a)); }
});

test('pictures', async () => {
  for (const svg of svgs) for (const options of [{}, { verboseLogging: true }]) await write('svg', 'utils/svg-sanitizer.sanitizeSVGVNode', [svg, options], () => sanitizeSVGVNode(svg, options));
  const sources = [...new Set(corpus.html.flatMap((h) => h.match(/(?:src|href)="[^"]*"/g) ?? []).map((s) => s.slice(s.indexOf('"') + 1, -1)))].filter((s) => s.length <= 4000);
  for (const s of [...sources, ...sources.map(broken)]) {
    await write('svg', 'utils/image.parseDataUrl', [s], () => parseDataUrl(s));
    const base64 = s.slice(s.indexOf(',') + 1);
    await write('svg', 'utils/image.guessMimeTypeFromBase64', [base64], () => guessMimeTypeFromBase64(base64));
    await write('svg', 'utils/image.getMimeType', [s, base64], () => getMimeType(s, base64));
  }
  const drawn = corpus.html.flatMap((h) => h.match(/<svg[\s\S]*?<\/svg>/gi) ?? []).filter((s) => s.length <= LONGEST);
  for (const s of [...drawn, ...drawn.map(broken)]) await write('svg', 'utils/image.parseSVGDimensions', [s], () => parseSVGDimensions(s));
});

test('math', async () => {
  for (const m of maths) {
    await write('math', 'utils/math.serializeVNodeToMathML', [m], () => serializeVNodeToMathML(m));
    await write('math', 'utils/math.getMathTextContent', [m], () => getMathTextContent(m));
    await write('math', 'utils/math.isDisplayMath', [m], () => isDisplayMath(m));
  }
  for (const o of [...new Set(corpus.omml)]) for (const t of [o, broken(o), broken(o)]) {
    await write('math', 'utils/math.escapeOmmlText', [t], () => escapeOmmlText(t));
    for (const display of [true, false]) await write('math', 'utils/math.buildOmmlFragment', [t, display], () => buildOmmlFragment(t, display).toString());
  }
});

test('xml', async () => {
  const parts = [...new Set(corpus.parts)];
  for (const part of [...parts, ...Array.from({ length: 600 }, () => broken(pick(parts)))]) {
    for (const prettyPrint of [true, false]) await write('xml', 'xmlbuilder2.create', [part, { prettyPrint }], () => create({ encoding: 'UTF-8', standalone: true }, part).toString({ prettyPrint }));
    await write('xml', 'xmlbuilder2.fragment', [part], () => fragment(part).toString());
  }
});

// The builder calls the converter makes, in random order: [register, method, ...arguments]. Each call adds
// its result as the next register; `null` starts a new document. The answer is what every document is in
// the end, and what the calls that read something read.
const W = 'urn:w';
const NAMESPACES = { w: W, r: 'urn:r', wp: 'urn:wp', a: 'urn:a', dc: 'http://purl.org/dc/elements/1.1/', x: 'urn:w' };
const VALUES = ['', '0', 'a & b', '<&>"\'', '&amp;', '\u{1F600}\u00a0', 'two\nlines\t', ' ', 12, 0.5, -3, true, null];
const PARTS = ['<w:p xmlns:w="urn:w"><w:r>t</w:r></w:p>', '<p a="1">x<b/>y</p>', '<a/><b/>', '<m:oMath xmlns:m="urn:m"><m:r m:v="1"/></m:oMath>', '<p xmlns="urn:w" xmlns:r="urn:r" r:id="3"><q/></p>'];
const isBuilder = (v) => v !== null && typeof v === 'object';
const apply = (registers, [at, method, ...args]) => {
  const self = registers[at];
  if (at === null) return { fragment, create }[method](...args);
  if (method === 'import') return self.import(registers[args[0]]);
  if (method === 'localName' || method === 'tagName') return self.node[method];
  if (method === 'childCount') return self.node.childNodes.length;
  return self[method](...args);
};
const starts = [
  () => [null, 'fragment', { namespaceAlias: { w: W, r: 'urn:r', wp: 'urn:wp', a: 'urn:a' } }],
  () => [null, 'fragment', { namespaceAlias: { w: W, r: 'urn:r' } }],
  () => [null, 'fragment', { namespaceAlias: { w: W } }],
  () => [null, 'fragment', { namespaceAlias: { a: 'urn:a' } }],
  () => [null, 'fragment', { defaultNamespace: { ele: pick([W, 'urn:r']) } }],
  () => [null, 'fragment'],
  () => [null, 'fragment', pick(PARTS)],
  () => [null, 'fragment', { namespaceAlias: { w: W } }, pick(PARTS)],
  () => [null, 'create', { encoding: 'UTF-8', standalone: true }, pick([PARTS[0], PARTS[1], PARTS[4]])],
];
const alias = () => pick(['@w', '@w', '@w', '@r', '@a']);
const local = () => pick(['p', 'r', 't', 'pPr', 'val']);
const calls = [
  [30, () => ['ele', alias(), local()]],
  [4, () => ['ele', pick(['Override', 'p', 'w:p', 'x y'])]],
  [4, () => { const p = pick(['dc', 'x', 'w', 'r']); return ['ele', NAMESPACES[p], `${p}:${pick(['title', 'p'])}`]; }],
  [18, () => ['att', pick(['@w', '@w', '@w', '@r', '@xml']), pick(['val', 'id', 'space']), pick(VALUES)]],
  [6, () => ['att', pick(['val', 'x', 'id', 'xmlns:q', 'xml:space']), pick(VALUES)]],
  [3, () => ['att', pick(['urn:xsi', 'urn:r', W]), pick(['xsi:type', 'r:id', 'w:val']), pick(VALUES)]],
  [1, () => ['att', 'http://www.w3.org/2000/xmlns/', pick(['xmlns:dc', 'xmlns:w']), pick(['urn:xsi', W])]],
  [7, () => ['txt', pick(VALUES)]],
  [14, () => ['up']],
  [3, () => [pick(['first', 'last', 'root', 'doc'])]],
  [1, () => ['remove']],
  [3, () => [pick(['localName', 'tagName', 'childCount'])]],
].flatMap(([weight, make]) => Array(weight).fill(make));
const script = () => {
  const ops = [];
  const registers = [];
  const roots = [];
  for (let n = 4 + random(26); n > 0; n -= 1) {
    const builders = registers.map((_, i) => i).filter((i) => isBuilder(registers[i]));
    const at = random(5) ? builders[builders.length - 1] : pick(builders);
    const others = roots.map((_, i) => i).filter((i) => roots[i] === i && i !== roots[at]);
    const op = at === undefined || random(12) === 0 ? pick(starts)()
      : others.length > 0 && random(8) === 0 ? [at, 'import', pick(others)] : [at, ...pick(calls)()];
    try {
      registers.push(apply(registers, op));
    } catch {
      if (random(12)) continue;
      return [...ops, op];
    }
    ops.push(op);
    roots.push(op[0] === null ? registers.length - 1 : roots[op[0]]);
  }
  return ops;
};
const run = (ops, prettyPrint) => {
  const registers = [];
  for (const op of ops) registers.push(apply(registers, op));
  return registers.map((v, i) => (!isBuilder(v) ? v : ops[i][0] === null ? v.toString({ prettyPrint }) : null));
};

test('build', async () => {
  for (let made = 0; made < 3000; made += 1) {
    const ops = script();
    const prettyPrint = random(3) === 0;
    await write('build', 'xmlbuilder2.build', [ops, prettyPrint], () => run(ops, prettyPrint));
  }
});
