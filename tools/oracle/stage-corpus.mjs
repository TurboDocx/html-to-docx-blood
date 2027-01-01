// Gathers the inputs for stages.test.js from tests/golden. Usage: node tools/oracle/stage-corpus.mjs > corpus.json
import path from 'node:path';
import { ROOT, manifest, readZip, recordings } from '../suites.mjs';

const html = new Set(); const css = new Set(); const styled = new Map(); const options = new Map(); const omml = new Set(); const parts = new Set();
for (const suite of Object.keys(manifest).sort()) {
  const r = recordings(suite);
  for (const c of r?.cases ?? []) {
    const o = c.input.options ?? {};
    const bands = [o.firstPage, ...(Array.isArray(o.sections) ? o.sections : [])].flatMap((b) => [b?.headerHTML, b?.footerHTML]);
    for (const text of [c.input.html, c.input.header, c.input.footer, ...bands]) if (typeof text === 'string') html.add(text);
    if (typeof o.css === 'string') { css.add(o.css); if (typeof c.input.html === 'string') styled.set(JSON.stringify([c.input.html, o.css]), [c.input.html, o.css]); }
    if (!JSON.stringify(o).includes('"$')) options.set(JSON.stringify(o), o);
    for (const m of c.math) if (typeof m.out === 'string') omml.add(m.out);
    if (parts.size < 400) for (const [name, blob] of c.parts) {
      if (!blob || name.startsWith('word/media/')) continue;
      const text = readZip(path.join(ROOT, `tests/golden/${suite}.zip`), `blobs/${blob}`).toString('utf8');
      if (text.length <= 4000) parts.add(text);
    }
  }
}
console.log(JSON.stringify({ html: [...html], css: [...css], styled: [...styled.values()], options: [...options.values()], omml: [...omml], parts: [...parts] }));
