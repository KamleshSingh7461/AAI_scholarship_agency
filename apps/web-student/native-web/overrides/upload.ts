/**
 * Web version of apps/mobile/src/lib/upload.ts: the browser's file picker (camera, photos or files) instead of the
 * native pickers, then the same two-step upload (presigned POST, then "complete").
 */
import { api } from './api';

const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 10;
const MAX_EDGE = 2000;

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
}
export interface UploadedDocument {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
}
export type PickSource = 'camera' | 'library' | 'files';

/** Picked files by their object URL, so uploadFile can send the bytes. */
const blobs = new Map<string, Blob>();

function choose(accept: string, capture?: 'environment'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (capture) input.setAttribute('capture', capture);
    input.style.display = 'none';
    let done = false;
    const finish = (f: File | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(f);
    };
    input.onchange = () => finish(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Photos are re-encoded as JPEG (max 2000px), like the app does. */
async function toJpeg(file: File): Promise<PickedFile> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Please choose a JPG, PNG or WEBP photo.');
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
  if (!blob) throw new Error('Could not read this photo. Please try another one.');
  const uri = URL.createObjectURL(blob);
  blobs.set(uri, blob);
  return { uri, name: `${(file.name || 'photo').replace(/\.[^.]+$/, '')}.jpg`, mimeType: 'image/jpeg', size: blob.size };
}

export async function pickFile(source: PickSource): Promise<PickedFile | null> {
  if (source === 'files') {
    const f = await choose(ACCEPTED.join(','));
    if (!f) return null;
    const mimeType = f.type || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
    if (!ACCEPTED.includes(mimeType)) throw new Error('Please choose a PDF, JPG, PNG or WEBP file.');
    const uri = URL.createObjectURL(f);
    blobs.set(uri, f);
    return { uri, name: f.name, mimeType, size: f.size };
  }
  const f = await choose('image/*', source === 'camera' ? 'environment' : undefined);
  return f ? toJpeg(f) : null;
}

export async function uploadFile(file: PickedFile, subType: string, onProgress?: (pct: number) => void): Promise<UploadedDocument> {
  if (!ACCEPTED.includes(file.mimeType)) throw new Error('Please choose a PDF, JPG, PNG or WEBP file.');
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Files must be under ${MAX_MB} MB.`);
  const blob: Blob = blobs.get(file.uri) ?? (await fetch(file.uri).then((r) => r.blob()));
  const init = await api<{ document: UploadedDocument; upload: { url: string; fields: Record<string, string> }; maxBytes: number }>('/documents/uploads', {
    method: 'POST',
    body: { fileName: file.name.slice(0, 200), mimeType: file.mimeType, sizeBytes: Math.max(1, file.size), category: 'ATHLETE_DOCUMENT', subType },
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(init.upload.fields)) form.append(k, v);
  form.append('file', blob, file.name);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', init.upload.url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}). Please try again.`)));
    xhr.onerror = () => reject(new Error('Upload failed. Please check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again on a better connection.'));
    xhr.timeout = 120_000;
    xhr.send(form);
  });
  blobs.delete(file.uri);
  URL.revokeObjectURL(file.uri);
  return api<UploadedDocument>(`/documents/${init.document.id}/complete`, { method: 'POST', body: {} });
}

/** Opens a stored document through a short-lived signed link, in a new tab. */
export async function openDocument(id: string) {
  // Open the tab first (inside the tap), then point it at the signed link: popup blockers allow that.
  const tab = window.open('about:blank', '_blank');
  try {
    const r = await api<{ url: string }>(`/documents/${id}/url`, { query: { inline: '1' } });
    if (tab) tab.location.href = r.url;
    else window.location.href = r.url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}
