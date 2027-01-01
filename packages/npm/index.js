import load from '#load';

const KEEP = 128 * 1024 * 1024; // WebAssembly memory never shrinks: above this, start a new instance
let compiling;
let exports_;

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
  if (typeof value === 'number' && !Number.isFinite(value)) return { $number: String(value) };
  if (value instanceof Date) return { $date: Number.isNaN(value.getTime()) ? 'invalid' : value.toISOString() };
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  return value;
};

export default async function HTMLtoDOCX(html, header, options, footer) {
  if (typeof options?.math?.converter === 'function') throw new Error('math.converter is not supported here: use @turbodocx/html-to-docx');
  compiling ??= load().then((bytes) => WebAssembly.compile(bytes));
  let module;
  try { module = await compiling; } catch (error) { compiling = undefined; throw error; }
  exports_ ??= new WebAssembly.Instance(module).exports;
  const { memory, blood_alloc: alloc, blood_free: free, html_to_docx_convert: convert, html_to_docx_size: sizeOf, html_to_docx_take: take } = exports_;
  const room = (size) => {
    const at = alloc(size, 16) >>> 0;
    if (at === 0) throw new WebAssembly.RuntimeError('out of memory');
    return at;
  };
  try {
    const input = new TextEncoder().encode(JSON.stringify({ html: plain(html), header: plain(header), options: plain(options), footer: plain(footer), now: Date.now() }));
    const given = room(input.length);
    new Uint8Array(memory.buffer, given, input.length).set(input);
    const handle = convert(given, input.length);
    free(given, input.length);

    const size = Number(sizeOf(handle));
    if (size === 0) throw new WebAssembly.RuntimeError('out of memory');
    const made = room(size);
    take(handle, made, size);
    const answer = new Uint8Array(memory.buffer, made, size).slice();
    free(made, size);
    if (memory.buffer.byteLength > KEEP) exports_ = undefined;
    if (answer[0] !== 0) throw new Error(new TextDecoder().decode(answer.subarray(1)));
    return answer.slice(1);
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError) exports_ = undefined; // it stopped for good: start a new one next time
    throw error;
  }
}
