import { Worker, load } from '#host';
import answerTo from './outside.js';

const KEEP = 128 * 1024 * 1024; // WebAssembly memory never shrinks: above this, start a new instance
const ID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const STATISTICS = '[CACHE] Image processing statistics: ';
let compiling;
let exports_;
let warnedAboutSharp = false; // once per process, as the original

/** For where files cannot be loaded, such as Cloudflare Workers: give it the module, or its bytes. */
export const useWasm = (wasm) => {
  compiling = wasm instanceof WebAssembly.Module ? Promise.resolve(wasm) : WebAssembly.compile(wasm);
  compiling.catch(() => {}); // the next conversion reports it
  exports_ = undefined;
};

// What JSON lacks, as the converter reads it.
const plain = (value) => {
  if (value === undefined) return { $undefined: true };
  if (typeof value === 'function') return { $function: true };
  if (typeof value === 'string') return value.replace(/\p{Surrogate}/gu, ''); // half an emoji: XML cannot hold it
  if (typeof value === 'number' && !Number.isFinite(value)) return { $number: String(value) };
  if (value instanceof String) return { $String: plain(String(value)) };
  if (value instanceof Date) return { $date: Number.isNaN(value.getTime()) ? 'invalid' : value.toISOString() };
  if (Array.isArray(value)) return Array.from(value, plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  return value;
};

// One run of the converter. It stands alone: `deeper` takes its text to another thread.
const convertOnce = (exports, given) => {
  const { memory, blood_alloc: alloc, blood_free: free } = exports;
  const room = (size) => {
    const at = alloc(size, 16) >>> 0;
    if (at === 0) throw new WebAssembly.RuntimeError('out of memory');
    return at;
  };
  const input = new TextEncoder().encode(given);
  const at = room(input.length);
  new Uint8Array(memory.buffer, at, input.length).set(input);
  const handle = exports.html_to_docx_convert(at, input.length);
  free(at, input.length);

  const size = Number(exports.html_to_docx_size(handle));
  if (size === 0) throw new WebAssembly.RuntimeError('out of memory');
  const made = room(size);
  exports.html_to_docx_take(handle, made, size);
  const answer = new Uint8Array(memory.buffer, made, size).slice();
  free(made, size);
  return answer;
};

// HTML about as deep as the original takes can need more stack than this thread has. Node.js can start one with more.
const deeper = (module, given) => new Promise((resolve, reject) => {
  const code = `const { parentPort, workerData: { module, given } } = require('node:worker_threads');
    parentPort.postMessage((${convertOnce})(new WebAssembly.Instance(module).exports, given));`;
  const worker = new Worker(code, { eval: true, workerData: { module, given }, resourceLimits: { stackSizeMb: 64 } });
  worker.once('message', resolve).once('error', reject).once('exit', () => reject(new Error('the converter stopped')));
});

const run = async (module, given) => {
  exports_ ??= new WebAssembly.Instance(module).exports;
  try {
    const answer = convertOnce(exports_, given);
    if (exports_.memory.buffer.byteLength > KEEP) exports_ = undefined;
    return answer;
  } catch (error) {
    exports_ = undefined; // it stopped halfway: start a new one next time
    if (error instanceof RangeError && Worker) return deeper(module, given);
    throw error;
  }
};

const text = (bytes) => new TextDecoder().decode(bytes);

const say = ([level, message]) => {
  if (message.startsWith('\n[INFO] Sharp not installed')) {
    if (warnedAboutSharp) return;
    warnedAboutSharp = true;
  }
  if (message.startsWith(STATISTICS)) console[level](STATISTICS.trim(), JSON.parse(message.slice(STATISTICS.length)));
  else console[level](message);
};

export default async function HTMLtoDOCX(html, header, options, footer) {
  compiling ??= load().then((bytes) => WebAssembly.compile(bytes));
  let module;
  try { module = await compiling; } catch (error) { compiling = undefined; throw error; }
  const answers = {};
  const given = {
    html: plain(html), header: plain(header), options: plain(options), footer: plain(footer),
    now: Date.now(), id: Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => ID[byte % 64]).join(''), maxDepth: 2000, ask: true, answers,
  };
  const converter = options?.math?.converter;

  // The converter cannot wait, so it says what it lacks, and runs again with the answers.
  let answer = await run(module, JSON.stringify(given));
  while (answer[0] === 2) {
    for (const question of JSON.parse(text(answer.subarray(1)))) {
      let said;
      try { said = { ok: plain(await answerTo(JSON.parse(question), converter)) ?? null }; } catch (error) { said = { error: plain(String(error.message)) }; }
      (answers[question] ??= []).push(said);
    }
    answer = await run(module, JSON.stringify(given));
  }
  const end = 5 + new DataView(answer.buffer).getUint32(1, true);
  JSON.parse(text(answer.subarray(5, end))).forEach(say);
  const docx = answer.slice(end);
  if (answer[0] !== 0) {
    const why = text(docx);
    throw why === 'Maximum call stack size exceeded' ? new RangeError(why) : new Error(why);
  }
  if (globalThis.Buffer) return globalThis.Buffer.from(docx.buffer);
  if (!globalThis.Blob) throw new Error('Add blob support using a polyfill eg https://github.com/bjornstar/blob-polyfill');
  return new Blob([docx], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
