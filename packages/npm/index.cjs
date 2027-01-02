// `require()` gives the function itself, as with @turbodocx/html-to-docx.
module.exports = async (...given) => (await import('./index.js')).default(...given);
module.exports.useWasm = async (wasm) => (await import('./index.js')).useWasm(wasm);
