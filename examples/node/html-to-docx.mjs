/** The Blood port as WebAssembly. Works in Node.js and, through ../react, in the browser. */
export async function load(wasm) {
  const module = await WebAssembly.compile(wasm);
  let instance;

  return function htmlToDocx({ html, header = null, footer = null, options = {} }) {
    instance ??= new WebAssembly.Instance(module);
    const { memory, blood_alloc, blood_free, html_to_docx_convert, html_to_docx_size, html_to_docx_take } = instance.exports;
    try {
      const input = new TextEncoder().encode(JSON.stringify({ html, header, footer, options, now: Date.now() }));
      const given = blood_alloc(input.length, 16) >>> 0;
      new Uint8Array(memory.buffer, given, input.length).set(input);
      const handle = html_to_docx_convert(given, input.length);
      blood_free(given, input.length);

      const size = Number(html_to_docx_size(handle));
      const room = blood_alloc(size, 16) >>> 0;
      html_to_docx_take(handle, room, size);
      const answer = new Uint8Array(memory.buffer, room, size).slice();
      blood_free(room, size);
      if (answer[0] !== 0) throw new Error(new TextDecoder().decode(answer.subarray(1)));
      return answer.subarray(1);
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) instance = undefined; // stopped for good: start a new one
      throw error;
    }
  };
}
