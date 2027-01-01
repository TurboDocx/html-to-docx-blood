import { readFile } from 'node:fs/promises';

export default () => readFile(new URL('./html-to-docx.wasm', import.meta.url));
