// What a browser has. Its page makes the requests, and CORS governs them; sharp is for Node.js.
export const dns = undefined;
export const net = undefined;
export const sharp = undefined;
export const Worker = undefined;

export const load = async () => {
  const file = new URL('./html-to-docx.wasm', import.meta.url);
  const response = await fetch(file);
  if (!response.ok) throw new Error(`Cannot load ${file}: ${response.status}`);
  return response.arrayBuffer();
};
