// What the converter asks for: pictures, drawings and equations. As in src/utils/image.js and math.js of html-to-docx.
import axios from 'axios';
import { sharp } from '#host';
import { downloadOptions } from './private-network.js';

const RETRY_DELAY = 500;

const base64 = (bytes) => {
  if (globalThis.Buffer) return globalThis.Buffer.from(bytes).toString('base64');
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};

const download = async ({ download: url, timeout, maxSize, allowPrivateNetwork, attempt }) => {
  if (attempt > 1) await new Promise((resolve) => { setTimeout(resolve, RETRY_DELAY * (attempt - 1)); });
  try {
    const response = await axios.get(url, {
      ...downloadOptions({ url, allowPrivateNetwork }),
      responseType: 'arraybuffer',
      timeout,
      maxContentLength: maxSize,
      maxBodyLength: maxSize,
      validateStatus: (status) => status === 200,
    });
    return base64(new Uint8Array(response.data ?? []));
  } catch (error) {
    const refused = [error, error.cause].find((candidate) => candidate?.isRefusedAddress);
    if (refused) throw refused;
    if (error.code === 'ECONNABORTED') throw new Error(`Request timeout after ${timeout}ms`);
    if (error.response) throw new Error(`HTTP ${error.response.status}: ${error.response.statusText}`);
    if (error.request) throw new Error(`Network error: ${error.message}`);
    throw error;
  }
};

const draw = async ({ svg, width, height, density }) => {
  if (!sharp) throw new Error('Sharp is not installed. Install it with: npm install sharp');
  let image = sharp(Buffer.from(svg, 'base64'), { density });
  if (width || height) image = image.resize(width ?? undefined, height ?? undefined, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } });
  return base64(await image.png().toBuffer());
};

export default async (question, converter) => {
  if (question.download !== undefined) return download(question);
  if (question.svg !== undefined) return draw(question);
  return converter(question.mathml, { display: question.display });
};
