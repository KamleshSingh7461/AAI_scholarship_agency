import { parentPort, workerData } from 'node:worker_threads';
import { PDFiumLibrary } from '@hyzyla/pdfium';
import sharp, { type Sharp } from 'sharp';

/**
 * Turns one page of a PDF, or a photo, into a plain JPEG. Runs in its own thread (pages.service.ts), because these files
 * come from outside: one that is broken or made to be slow stops this thread, not the service.
 */
const { bytes, mimeType, page } = workerData as { bytes: Uint8Array; mimeType: string; page: number };

const WIDTH = 1500;
const HEIGHT = 2200;
const jpeg = (img: Sharp) => img.flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();

async function render() {
  if (mimeType !== 'application/pdf') {
    // rotate() applies the camera's orientation; the rest of the photo's hidden data (place, device) is left out
    return { pages: 1, image: await jpeg(sharp(bytes).rotate().resize({ width: WIDTH, height: HEIGHT, fit: 'inside', withoutEnlargement: true })) };
  }
  const lib = await PDFiumLibrary.init();
  const doc = await lib.loadDocument(bytes);
  const pages = doc.getPageCount();
  if (page > pages) return { pages, image: null };
  const p = doc.getPage(page - 1);
  const { originalWidth: w, originalHeight: h } = p.getOriginalSize();
  const scale = Math.min(WIDTH / w, HEIGHT / h, 4);
  const { data } = await p.render({ scale, render: ({ data: raw, width, height }) => jpeg(sharp(raw, { raw: { width, height, channels: 4 } })) });
  return { pages, image: data };
}

render().then(
  (r) => parentPort!.postMessage(r),
  (e: Error) => parentPort!.postMessage({ error: e.message }),
);
