# Examples

| Folder | What it shows |
|---|---|
| [`blood/`](blood) | A Blood program: HTML in, `hello.docx` out |
| [`node/`](node) | A Node.js server, with the port as WebAssembly inside the process. No npm packages |
| [`react/`](react) | A React page that converts in the browser. The HTML never leaves the page |
| [`python/`](python) | A Python function, with the port as a shared library. No pip packages |
| [`binding/`](binding) | What the last three load. Other languages that can call C can use it too |

With Blood 0.0.30 and Clang 16 or newer, which brings `wasm-ld`:

```bash
# Blood
cd examples/blood && blood run demo.main

# Build what the others load (each takes under a minute)
cd examples/binding
blood build . --release --target wasm32-unknown-unknown --emit cdylib -o html-to-docx.wasm   # Node.js, React
blood build . --release --emit cdylib -o libhtml_to_docx.so                                   # Python (.dylib on a Mac)

# Node.js, from examples/node
node server.mjs
curl -d '<h1>Hello</h1>' localhost:3000 -o hello.docx

# React, from examples/react
npm install && npm run dev

# Python, from examples/python
python3 html_to_docx.py
```

The WebAssembly file is 2.6 MB, or 0.9 MB compressed.

**Limits of the binding**
- Linked pictures are left out. Put pictures in the HTML as `data:` addresses. This also means that HTML from others
  cannot make your server load anything.
- SVGs need a picture of them, and equations need a converter. The binding has neither: see `Host` in
  [`src/html_to_docx.blood`](../src/html_to_docx.blood) to add them.
- A conversion keeps its thread busy. In a busy Node.js server, call it in a worker thread.
