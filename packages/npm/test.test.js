import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import HTMLtoDOCX, { useWasm } from './index.js';

const isDocx = (bytes) => assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'PK\x03\x04');

test('converts, with a header, a footer and options', async () => {
  isDocx(await HTMLtoDOCX('<h1>Hi 😀</h1>'));
  isDocx(await HTMLtoDOCX('<p>x</p>', '<p>top</p>', { header: true, footer: true, title: undefined, createdAt: new Date(0) }, '<p>end</p>'));
});

test('refuses what it cannot do, and goes on working', async () => {
  await assert.rejects(HTMLtoDOCX('<div>'.repeat(5000)), /nested more than 256/);
  await assert.rejects(HTMLtoDOCX('<p>x</p>', null, { math: { converter: () => '' } }), /math\.converter/);
  isDocx(await HTMLtoDOCX('<p>again</p>'));
});

test('nesting up to the limit', async () => {
  isDocx(await HTMLtoDOCX(`${'<table><tr><td>'.repeat(84)}x${'</td></tr></table>'.repeat(84)}`));
});

test('many at once', async () => {
  const made = await Promise.all(Array.from({ length: 20 }, () => HTMLtoDOCX('<p>x</p>'.repeat(200))));
  made.forEach(isDocx);
});

test('bad bytes fail the conversion, not the process', async () => {
  useWasm(new Uint8Array([1, 2, 3]));
  await new Promise((done) => setTimeout(done, 50));
  await assert.rejects(HTMLtoDOCX('<p>x</p>'), WebAssembly.CompileError);
});

test('takes the module from its caller', async () => {
  useWasm(await readFile(new URL('./html-to-docx.wasm', import.meta.url)));
  isDocx(await HTMLtoDOCX('<p>x</p>'));
});
