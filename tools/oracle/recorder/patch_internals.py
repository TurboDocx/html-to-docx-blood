import sys,re,glob,os
R=sys.argv[1]
p=R+'/index.js'; s=open(p).read()
s=s.replace("rec.docx = Buffer.from(Buffer.isBuffer(out)","rec.docx = recB.from(recB.isBuffer(out)")
s=s.replace("const recPath = require('path');","const recPath = require('path');\nconst recB = require('buffer').Buffer;",1)
s=s.replace("  const write = () => {","""  rec.logs = [];
  const saved = {};
  for (const level of ['log', 'info', 'warn', 'error']) {
    const old = console[level]; saved[level] = old;
    console[level] = (...m) => { rec.logs.push([level, m.map((x) => (typeof x === 'string' ? x : x instanceof Error ? String(x) : JSON.stringify(x) ?? String(x)))]); return old.apply(console, m); };
  }
  const write = () => { for (const l of Object.keys(saved)) console[l] = saved[l];""",1)
open(p,'w').write(s)
os.makedirs(R+'/src-rec',exist_ok=True)
open(R+'/src-rec/rec.js','w').write('''
const fs = require('fs'); const path = require('path'); const B = require('buffer').Buffer;
let seq = 0;
const enc = (v, seen = []) => {
  if (v === undefined) return { $undefined: true };
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $number: String(v) };
  if (typeof v === 'function') return { $function: String(v.name || '') };
  if (typeof v !== 'object') return { $other: String(v) };
  if (seen.includes(v)) return { $cycle: true };
  const s = [...seen, v];
  if (v instanceof Date) return { $date: Number.isNaN(v.getTime()) ? 'invalid' : v.toISOString() };
  if (v instanceof Error) return { $error: v.message };
  if (B.isBuffer(v) || ArrayBuffer.isView(v)) return { $bytes: B.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') };
  if (v instanceof RegExp) return { $regexp: String(v) };
  if (Array.isArray(v)) return v.map((x) => enc(x, s));
  const o = Object.fromEntries(Object.keys(v).filter((k) => k !== 'zip' && k !== 'parent' && k !== 'prev' && k !== 'next').map((k) => [k, enc(v[k], s)]));
  if (v.type === 'VirtualNode') return { $vnode: o };
  if (v.type === 'VirtualText') return { $vtext: v.text };
  return o;
};
const write = (r) => { const st = expect.getState(); r.test = st.currentTestName || null; r.seq = seq++; fs.appendFileSync(path.join(process.env.REC_DIR, 'unit', path.basename(st.testPath) + '.jsonl'), JSON.stringify(r) + '\\n'); };
const done = (r, args, out, threw) => { r.after = args.map((x) => enc(x)); if (JSON.stringify(r.after) === JSON.stringify(r.args)) delete r.after; if (threw) r.throws = String(out && out.message); else r.out = enc(out); r.fetches = globalThis.__recFetches; write(r); };
export const constant = (fn, v) => { if (typeof v !== 'function') setTimeout(() => {}, 0); return v; };
export const constants = {};
export const wrap = (fn, f) => {
  if (typeof f !== 'function') { constants[fn] = f; return f; }
  const go = (args, call) => {
    const r = { fn, args: args.map((x) => enc(x)) }; globalThis.__recFetches = [];
    let out; try { out = call(); } catch (e) { done(r, args, e, true); throw e; }
    if (out && typeof out.then === 'function') return out.then((v) => { done(r, args, v, false); return v; }, (e) => { done(r, args, e, true); throw e; });
    if (typeof out === 'function') return wrap(fn + '()', out);
    done(r, args, out, false); return out;
  };
  return new Proxy(f, { apply: (t, self, args) => go(args, () => Reflect.apply(t, self, args)), construct: (t, args) => go(args, () => Reflect.construct(t, args)) });
};
afterAll(() => { for (const [fn, v] of Object.entries(constants)) write({ fn, args: [], out: enc(v) }); });
''')
mods=set()
for t in glob.glob(R+'/tests/*.test.js'):
    if 'oxlint' in t: continue
    s=open(t).read()
    def sub(m):
        mods.add(m.group(2)); return m.group(1)+"../src-rec/"+m.group(2).replace('/','_')+m.group(3)
    s2=re.sub(r"((?:from |require\()['\"])\.\./src/([\w/\-]+?)(?:\.js)?(['\"])",sub,s)
    if s2!=s: open(t,'w').write(s2)
for m in mods:
    f=R+'/src/'+m+'.js'
    if not os.path.exists(f): f=R+'/src/'+m+'/index.js'
    src=open(f).read()
    names=set(re.findall(r'^export (?:async )?(?:const|function|class|let) (\w+)',src,re.M))
    for g in re.findall(r'^export \{([^}]*)\}',src,re.M|re.S): names|=set(x.strip().split(' as ')[-1] for x in g.split(',') if x.strip())
    dflt='export default' in src or 'default' in names
    names.discard('default')
    out="import * as m from '../src/%s';\nimport { wrap } from './rec';\n"%m
    for n in sorted(names): out+="const _%s = wrap('%s.%s', m.%s);\nexport { _%s as %s };\n"%(n,m,n,n,n,n)
    if dflt: out+="export default wrap('%s.default', m.default);\n"%m
    open(R+'/src-rec/'+m.replace('/','_')+'.js','w').write(out)
print(sorted(mods))
