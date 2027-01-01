import sys,re
R=sys.argv[1]
p=R+'/index.js'; s=open(p).read()
assert 'export default generateContainer;' in s
s=s.replace('export default generateContainer;','''
const recFs = require('fs');
const recPath = require('path');
const ser = (k, v) => v;
const enc = (v) => {
  if (v instanceof Date) return { $date: Number.isNaN(v.getTime()) ? 'invalid' : v.toISOString() };
  if (typeof v === 'function') return { $function: String(v).slice(0, 400) };
  if (v === undefined) return { $undefined: true };
  if (typeof v === 'number' && !Number.isFinite(v)) return { $number: String(v) };
  if (v instanceof String) return { $String: String(v) };
  if (Array.isArray(v)) return v.map(enc);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).map((k) => [k, enc(v[k])]));
  return v;
};
let recSeq = 0;
async function recorded(...args) {
  const st = expect.getState();
  const rec = { file: recPath.relative(process.cwd(), st.testPath || ''), test: st.currentTestName || null, seq: recSeq++ };
  try { rec.args = args.map(enc); } catch (e) { rec.argsError = String(e); }
  const fetches = [];
  globalThis.__recFetches = fetches;
  const opts = args[2] && typeof args[2] === 'object' ? { ...args[2] } : args[2];
  if (opts && opts.math && typeof opts.math.converter === 'function') {
    const conv = opts.math.converter; rec.math = [];
    opts.math = { ...opts.math, converter: async (m, c) => { const r = { mathml: m, context: c }; rec.math.push(r); try { const o = await conv(m, c); r.out = enc(o); return o; } catch (e) { r.error = String(e && e.message); throw e; } } };
  }
  const a = [...args]; if (args.length > 2) a[2] = opts;
  const write = () => { rec.fetches = fetches; recFs.appendFileSync(recPath.join(process.env.REC_DIR, recPath.basename(rec.file) + '.jsonl'), JSON.stringify(rec) + '\\n'); };
  try {
    const out = await generateContainer(...a);
    rec.docx = Buffer.from(Buffer.isBuffer(out) ? out : await out.arrayBuffer()).toString('base64');
    write(); return out;
  } catch (e) { rec.error = String(e && e.message); write(); throw e; }
}
export default recorded;''')
open(p,'w').write(s)
p=R+'/src/utils/image.js'; s=open(p).read()
s,n=re.subn(r"    const response = await axios\.get\(url, \{",
"    const recF = { url }; if (globalThis.__recFetches) globalThis.__recFetches.push(recF);\n    const recGet = async (...a) => { try { const r = await axios.get(...a); recF.headers = r && r.headers ? JSON.parse(JSON.stringify(r.headers)) : null; recF.data = r && r.data != null ? Buffer.from(r.data).toString('base64') : null; return r; } catch (e) { recF.error = String(e && e.message); recF.refused = !!(e && (e.isRefusedAddress || (e.cause && e.cause.isRefusedAddress))); throw e; } };\n    const response = await recGet(url, {",s); assert n==1
s,n=re.subn(r"    const pngBuffer = await sharpInstance\.png\(\)\.toBuffer\(\);",
"    const pngBuffer = await sharpInstance.png().toBuffer();\n    if (globalThis.__recFetches) globalThis.__recFetches.push({ raster: svgBuffer.toString('base64'), width: width ?? null, height: height ?? null, density, png: Buffer.from(pngBuffer).toString('base64') });",s); assert n==1
open(p,'w').write(s)
NOW="new Date('2027-01-01T00:00:00.000Z')"
for f in ['src/docx-document.js','src/constants.js','src/schemas/core.js']:
    p=R+'/'+f; s=open(p).read(); s=s.replace('new Date()',NOW)
    s=s.replace('this.deterministicIds ? this.lastMediaId.toString() : nanoid()','this.lastMediaId.toString()')
    open(p,'w').write(s)
