import dns from 'node:dns';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import { Worker } from 'node:worker_threads';

let sharp;
try { sharp = createRequire(import.meta.url)('sharp'); } catch { /* optional */ }

export { Worker, dns, net, sharp };
export const load = () => readFile(new URL('./html-to-docx.wasm', import.meta.url));
