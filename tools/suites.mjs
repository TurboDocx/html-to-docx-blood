// Shared by the tools: a suite's names, manifest and recordings.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));
export const manifest = json('tests/manifest.json');
/** Tests that are not ported at all; an entry with `only` leaves out just that part of its test. */
export const notPorted = Object.fromEntries(Object.entries(json('tests/not-ported.json')).map(([suite, all]) => [suite, all.filter((e) => !e.only)]));
export const moduleOf = (suite) => suite.replaceAll('-', '_');
export const linesToPort = (suite) => {
  const skip = new Set((notPorted[suite] ?? []).map((e) => e.line));
  return manifest[suite].filter((e) => !skip.has(e.line));
};

/** One file of a zip, without a dependency: these zips are ours, stored or deflated, no zip64. */
export const readZip = (file, want) => {
  const b = readFileSync(file);
  let at = b.readUInt32LE(b.length - 22 + 16);
  for (let n = b.readUInt16LE(b.length - 22 + 10); n > 0; n -= 1) {
    const nameLength = b.readUInt16LE(at + 28);
    const name = b.toString('utf8', at + 46, at + 46 + nameLength);
    if (name === want) {
      const local = b.readUInt32LE(at + 42);
      const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
      const data = b.subarray(start, start + b.readUInt32LE(at + 20));
      return b.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data;
    }
    at += 46 + nameLength + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return null;
};

/** tests/golden/<suite>.zip's index, or null when the suite records nothing. */
export const recordings = (suite) => {
  const file = path.join(ROOT, `tests/golden/${suite}.zip`);
  try { return { file, ...JSON.parse(readZip(file, 'index.json').toString('utf8')) }; }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};

// These read a regular expression that a JavaScript module exports. The port has a scanner in its place, so they can pass
// on the recordings only. tests/values_tests.blood checks the scanners on the same values.
export const ONLY_JAVASCRIPT = new Set([
  'lengths:395 unit conversions gives the fallback font for a missing font-family',
  'option-and-text-values:88 long values %s is read as before',
]);
