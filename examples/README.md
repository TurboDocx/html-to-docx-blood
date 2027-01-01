# Examples

| Folder | What it shows |
|---|---|
| [`blood/`](blood) | A Blood program: HTML in, `hello.docx` out |
| [`node/`](node) | A Node.js server, with the port as WebAssembly inside the process. No npm packages |
| [`react/`](react) | A React page that converts in the browser. The HTML never leaves the page |
| [`python/`](python) | A Python function, with the port as a shared library. No pip packages |

There are also finished packages: [npm](../packages/npm), [Python](../packages/python) and [.NET](../packages/dotnet).
These examples show how to load the port yourself. They need Blood 0.0.30, Node.js 24, and Clang 16 or newer with
`wasm-ld`. From the root of the repository:

```bash
# Blood
cd examples/blood && blood run demo.main

# What the others load: see ../binding
node tools/build.mjs wasm binding/html-to-docx.wasm          # Node.js, React
node tools/build.mjs library binding/libhtml_to_docx.so      # Python

# Node.js
node examples/node/server.mjs
curl -d '<h1>Hello</h1>' localhost:3000 -o hello.docx

# React
cd examples/react && npm install && npm run dev

# Python
python3 examples/python/html_to_docx.py
```
