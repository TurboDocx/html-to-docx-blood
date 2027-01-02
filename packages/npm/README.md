# @turbodocx/html-to-docx-blood

Turns HTML into Word documents, in Node.js and in the browser. It is
[`@turbodocx/html-to-docx`](https://www.npmjs.com/package/@turbodocx/html-to-docx) 1.25.0, written in
[Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly: the same documents, several times faster.

```bash
npm install https://github.com/TurboDocx/html-to-docx-blood/releases/download/v1.25.0/turbodocx-html-to-docx-blood-1.25.0.tgz
```

```js
import { writeFile } from 'node:fs/promises';
import HTMLtoDOCX from '@turbodocx/html-to-docx-blood';

await writeFile('hello.docx', await HTMLtoDOCX('<h1>Hello</h1><p>From <b>HTML</b>.</p>'));
```

The arguments and options are those of the
[original](https://github.com/TurboDocx/html-to-docx#parameters). It gives the same
documents, errors and log, and like the original it downloads linked pictures, draws SVGs as PNGs when `sharp` is installed,
and takes `math.converter`. In a browser, it returns a `Blob`.

A conversion keeps its thread busy, as the original does. On a busy server, run it in a worker thread.

Blood is young. For anything critical, prefer the original.
