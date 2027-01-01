// Copies src/ of a patched checkout to src-fn/, where every top-level function of the rendering modules
// reports its calls to functions.test.js. Usage: node tools/oracle/instrument.mjs <checkout>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(process.argv[2]);
const { parse } = createRequire(path.join(root, 'x.js'))('@babel/parser');
const edit = (file, change) => fs.writeFileSync(path.join(root, file), change(fs.readFileSync(path.join(root, file), 'utf8')));
const replaced = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`not found: ${from}`);
  return text.replace(from, to);
};

fs.rmSync(path.join(root, 'src-fn'), { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), path.join(root, 'src-fn'), { recursive: true });
fs.copyFileSync(path.join(root, 'index.js'), path.join(root, 'index-fn.js'));
edit('index-fn.js', (text) => text.replaceAll("'./src/", "'./src-fn/").replaceAll("'./src-rec/", "'./src-fn/"));

// The state kept beside a document goes on it, where a recording shows it.
edit('src-fn/helpers/xml-builder.js', (text) => replaced(text, 'const spanAllowances = new WeakMap();',
  'const spanAllowances = { get: (o) => o._spanAllowance, set: (o, v) => { o._spanAllowance = v; }, delete: (o) => { delete o._spanAllowance; } };'));

for (const file of ['helpers/xml-builder', 'helpers/render-document-file', 'utils/svg', 'utils/math', 'utils/style', 'utils/image']) {
  edit(`src-fn/${file}.js`, (text) => {
    const edits = [];
    for (const statement of parse(text, { sourceType: 'module' }).program.body) {
      const d = statement.type.startsWith('Export') ? statement.declaration : statement;
      if (!d) continue;
      if (d.type === 'FunctionDeclaration') edits.push([statement.end, `\n${d.id.name} = globalThis.__trace('${file}.${d.id.name}', ${d.loc.start.line}, ${d.id.name});`]);
      if (d.type !== 'VariableDeclaration') continue;
      for (const { id, init } of d.declarations) {
        if (!init || !/^(Arrow)?FunctionExpression$/.test(init.type)) continue;
        edits.push([init.start, `globalThis.__trace('${file}.${id.name}', ${d.loc.start.line}, `], [init.end, ')']);
      }
    }
    let out = text;
    for (const [at, more] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + more + out.slice(at);
    return out;
  });
}
