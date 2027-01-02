# The port for other languages

One file to load from any language that can run WebAssembly or call C. There are finished packages for
[npm](../packages/npm), [Python](../packages/python) and [.NET](../packages/dotnet); read one of them as an example.

```bash
node tools/build.mjs wasm binding/html-to-docx.wasm        # WebAssembly, 2.6 MB, 0.9 MB compressed. It imports nothing
node tools/build.mjs library binding/libhtml_to_docx.so    # a shared library for this machine
```

| Function | |
|---|---|
| `html_to_docx_convert(input, length)` → `u64` | Takes UTF-8 JSON: `html`, `header`, `footer`, `options`, and `now` in milliseconds since 1970. Returns a handle, or 0 when out of memory |
| | `maxDepth` is how many elements may be open at once, 256 if left out. For 2,000, the thread needs a stack of 64 MB, or WebAssembly one of 2 MB |
| | With `"ask": true` the answer can also be 2 and a list of questions: see `packages/npm/index.js` |
| | A date, such as the option `createdAt`, is `{"$date": "2027-01-01T00:00:00.000Z"}` |
| `html_to_docx_size(handle)` → `u64` | How many bytes the answer has |
| `html_to_docx_take(handle, out, length)` → `u64` | Copies the answer and lets go of the handle |

The first byte of the answer is 0 and the document follows, or 1 and the reason follows as text.
In WebAssembly, make room with `blood_alloc(size, 16)` and give it back with `blood_free(at, size)`.

**Limits**
- Linked pictures are left out. Put pictures in the HTML as `data:` addresses. This also means that HTML from others
  cannot make your server load anything.
- SVGs are not turned into PNGs, and equations are not converted. A Blood program can do both, with a `Host` of its own.
- A conversion keeps its thread busy. On a busy server, run it in a worker thread.
- One WebAssembly instance does one conversion at a time. After a trap, start a new one. Its memory never shrinks, so
  start a new one after a very large document too.
