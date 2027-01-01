export default async () => {
  const file = new URL('./html-to-docx.wasm', import.meta.url);
  const response = await fetch(file);
  if (!response.ok) throw new Error(`Cannot load ${file}: ${response.status}`);
  return response.arrayBuffer();
};
