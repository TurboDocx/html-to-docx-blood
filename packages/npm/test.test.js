import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import test from 'node:test';
import HTMLtoDOCX, { useWasm } from './index.js';

const isDocx = (bytes) => assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'PK\x03\x04');

test('converts, with a header, a footer and options', async () => {
  isDocx(await HTMLtoDOCX('<h1>Hi 😀</h1>'));
  isDocx(await HTMLtoDOCX('<p>x</p>', '<p>top</p>', { header: true, footer: true, title: undefined, createdAt: new Date(0) }, '<p>end</p>'));
});

test('fails on HTML that is too deep, and goes on working', async () => {
  await assert.rejects(HTMLtoDOCX('<div>'.repeat(5000)), { name: 'RangeError', message: 'Maximum call stack size exceeded' });
  isDocx(await HTMLtoDOCX('<p>again</p>'));
});

test('nesting as deep as the original', async () => {
  for (const [open, close, levels] of [['<table><tr><td>', '</td></tr></table>', 515], ['<span style="color:red">', '</span>', 1625], ['<ul><li>', '</li></ul>', 826]]) {
    isDocx(await HTMLtoDOCX(open.repeat(levels) + 'x' + close.repeat(levels)));
  }
});

test('downloads pictures, in parallel conversions too, and asks the converter for each equation', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAYAAAB8ZH1oAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
  let asked = 0;
  const server = createServer((request, response) => { asked += 1; response.setHeader('content-type', 'image/png'); response.end(png); });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const picture = `<img src="http://127.0.0.1:${server.address().port}/a.png">`;
  const equations = [];
  const converter = async (mathml, { display }) => { equations.push(display); return '<m:oMath><m:r><m:t>EQ</m:t></m:r></m:oMath>'; };
  const equation = '<p><math><mi>x</mi></math></p>';
  const options = { imageProcessing: { allowPrivateNetwork: true }, math: { converter } };
  try {
    const made = await Promise.all([1, 2, 3].map(() => HTMLtoDOCX(`${picture}${picture}${equation}${equation}`, null, options)));
    for (const bytes of made) assert.ok(bytes.includes(png) && bytes.includes('EQ'));
    assert.equal(asked, 3); // once in each document
    assert.deepEqual(equations, Array(6).fill(false));
  } finally { server.close(); }
});

test('keeps off the private network', async (t) => {
  const error = t.mock.method(console, 'error', () => {});
  isDocx(await HTMLtoDOCX('<img src="http://127.0.0.1:1/a.png">'));
  assert.match(error.mock.calls[0].arguments[0], /127\.0\.0\.1 is on a private network/);
});

test('require() gives the function', async () => {
  const required = createRequire(import.meta.url)('./index.cjs');
  assert.ok(Buffer.isBuffer(await required('<p>x</p>')));
});

test('a Blob where there is no Buffer, and an error where there is neither', async () => {
  const { Buffer: buffer, Blob: blob } = globalThis;
  try {
    delete globalThis.Buffer;
    const made = await HTMLtoDOCX('<p>x</p>');
    assert.ok(made instanceof blob && made.type.endsWith('wordprocessingml.document'));
    delete globalThis.Blob;
    await assert.rejects(HTMLtoDOCX('<p>x</p>'), /Add blob support using a polyfill/);
  } finally { Object.assign(globalThis, { Buffer: buffer, Blob: blob }); }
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
