/** POST HTML to http://localhost:3000, get a Word document back. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import { load } from './html-to-docx.mjs';

const htmlToDocx = await load(await readFile(new URL('../../binding/html-to-docx.wasm', import.meta.url)));

createServer(async (request, response) => {
  try {
    const docx = htmlToDocx({ html: await text(request) });
    response.writeHead(200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': 'attachment; filename="document.docx"',
    });
    response.end(docx);
  } catch (error) {
    response.writeHead(422).end(error.message);
  }
}).listen(Number(process.env.PORT ?? 3000));
