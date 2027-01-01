/* Stands in for the index.js of html-to-docx while tools/mirror/run.mjs runs that library's own tests: it has the same
 * signature, and the Blood port does the work. PORT is the built convert.blood.txt. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

// What JSON lacks, as html_to_docx.Input writes it.
const plain = (v) => {
  if (v === undefined) return { $undefined: true };
  if (typeof v === 'function') return { $function: true };
  if (typeof v === 'number' && !Number.isFinite(v)) return { $number: String(v) };
  if (v instanceof Date) return { $date: Number.isNaN(v.getTime()) ? 'invalid' : v.toISOString() };
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
};

export default async function HTMLtoDOCX(html, header, options, footer) {
  const dir = mkdtempSync(path.join(tmpdir(), 'h2d-port-'));
  try {
    const input = path.join(dir, 'in.json');
    const output = path.join(dir, 'out.docx');
    writeFileSync(input, JSON.stringify({ html: plain(html), header: plain(header), options: plain(options), footer: plain(footer) }));
    const child = spawn(process.env.PORT, [input, output], { stdio: ['pipe', 'pipe', 'inherit'] });
    const exit = new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
    let failed;
    for await (const line of createInterface({ input: child.stdout })) {
      const said = JSON.parse(line);
      if (said.failed !== undefined) failed = said.failed;
      else {
        let answer;
        try { answer = { ok: (await options.math.converter(said.mathml, { display: said.display })) ?? null }; }
        catch (e) { answer = { error: e.message }; }
        child.stdin.write(`${JSON.stringify(answer)}\n`);
      }
    }
    const code = await exit;
    if (failed !== undefined) throw new Error(failed);
    if (code !== 0) throw new Error(`the port stopped with ${code}`);
    return readFileSync(output);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
