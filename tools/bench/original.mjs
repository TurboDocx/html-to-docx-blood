// Times the original, as port.blood.txt times the port: <package folder> <html file> <options file> <output file> <milliseconds>.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [dir, htmlFile, optionsFile, outFile, budget] = process.argv.slice(2);
const HTMLtoDOCX = createRequire(path.resolve(dir, 'x.js'))('@turbodocx/html-to-docx');
const html = readFileSync(htmlFile, 'utf8');
const options = readFileSync(optionsFile, 'utf8');
const begin = performance.now();
let first = true;
while (first || performance.now() - begin < Number(budget)) {
  const given = JSON.parse(options);
  const start = performance.now();
  const docx = await HTMLtoDOCX(html, null, given);
  console.log(performance.now() - start);
  if (first) writeFileSync(outFile, Buffer.from(docx));
  first = false;
}
