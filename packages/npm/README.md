# @turbodocx/html-to-docx-blood

Turns HTML into Word documents, in Node.js and in the browser. It is
[`@turbodocx/html-to-docx`](https://www.npmjs.com/package/@turbodocx/html-to-docx) 1.25.0, written in
[Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly: the same documents, no dependencies.

```bash
npm install https://github.com/TurboDocx/html-to-docx-blood/releases/download/v1.25.0/turbodocx-html-to-docx-blood-1.25.0.tgz
```

```js
import { writeFile } from 'node:fs/promises';
import HTMLtoDOCX from '@turbodocx/html-to-docx-blood';

await writeFile('hello.docx', await HTMLtoDOCX('<h1>Hello</h1><p>From <b>HTML</b>.</p>'));
```

The arguments and options are those of the
[original](https://github.com/TurboDocx/html-to-docx#parameters). What differs:

- It never downloads anything. Linked pictures are left out: put pictures in the HTML as `data:` addresses.
- SVGs are not turned into PNGs, and `math.converter` is refused.
- It returns a `Uint8Array`, and is an ES module only.
- HTML nested deeper than 256 levels is refused.

A conversion keeps its thread busy, as the original does. On a busy server, run it in a worker thread.

Blood is young. For anything critical, prefer the original.
