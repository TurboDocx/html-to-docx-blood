/** The options of `@turbodocx/html-to-docx`, without `math.converter`. */
export type DocumentOptions = Record<string, unknown>;

/** Turns HTML into a Word document. Linked pictures are left out: use `data:` addresses. */
export default function HTMLtoDOCX(
  html: string,
  header?: string | null,
  options?: DocumentOptions | null,
  footer?: string | null
): Promise<Uint8Array<ArrayBuffer>>;

/** For where files cannot be loaded, such as Cloudflare Workers: give it `html-to-docx.wasm`. */
export function useWasm(wasm: WebAssembly.Module | BufferSource): void;
