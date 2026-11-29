import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { api } from './api';

/** The document service accepts these only (it checks the real bytes, not just the name). */
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 10;
/** Long edge for photos. Plenty for reading an ID card, keeps uploads small on mobile data. */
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

const sizeOf = (uri: string, fallback?: number | null) => {
  try {
    return new File(uri).size ?? fallback ?? 0;
  } catch {
    return fallback ?? 0;
  }
};

/**
 * Photos are always re-encoded as JPEG: iPhones shoot HEIC, which the server does not accept,
 * and a resized JPEG is a fraction of the size of the original.
 */
async function toJpeg(asset: ImagePicker.ImagePickerAsset): Promise<PickedFile> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const long = Math.max(asset.width, asset.height);
  if (long > MAX_EDGE) ctx.resize(asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const base = (asset.fileName ?? 'photo').replace(/\.[^.]+$/, '');
  return { uri: out.uri, name: `${base}.jpg`, mimeType: 'image/jpeg', size: sizeOf(out.uri) };
}

/** Returns null if the user cancelled. Throws a readable error for permission or type problems. */
export async function pickFile(source: PickSource): Promise<PickedFile | null> {
  if (source === 'files') {
    const r = await DocumentPicker.getDocumentAsync({ type: ACCEPTED, copyToCacheDirectory: true, multiple: false });
    if (r.canceled || !r.assets[0]) return null;
    const a = r.assets[0];
    const mimeType = a.mimeType ?? (a.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
    if (!ACCEPTED.includes(mimeType)) throw new Error('Please choose a PDF, JPG, PNG or WEBP file.');
    return { uri: a.uri, name: a.name, mimeType, size: a.size ?? sizeOf(a.uri) };
  }
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is off. Allow it in your phone settings, or choose a photo instead.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets[0]) return null;
  return toJpeg(r.assets[0]);
}

/**
 * Same two-step upload as the web portal: ask the document service for a presigned POST, send the file straight to
 * storage, then ask the service to check it.
 */
export async function uploadFile(file: PickedFile, subType: string, onProgress?: (pct: number) => void): Promise<UploadedDocument> {
  if (!ACCEPTED.includes(file.mimeType)) throw new Error('Please choose a PDF, JPG, PNG or WEBP file.');
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Files must be under ${MAX_MB} MB.`);
  const init = await api<{ document: UploadedDocument; upload: { url: string; fields: Record<string, string> }; maxBytes: number }>('/documents/uploads', {
    method: 'POST',
    body: { fileName: file.name.slice(0, 200), mimeType: file.mimeType, sizeBytes: Math.max(1, file.size), category: 'ATHLETE_DOCUMENT', subType },
  });

  const form = new FormData();
  for (const [k, v] of Object.entries(init.upload.fields)) form.append(k, v);
  // React Native's FormData takes a { uri, name, type } descriptor for files. It must be the last field (S3 POST rule).
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);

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

  return api<UploadedDocument>(`/documents/${init.document.id}/complete`, { method: 'POST', body: {} });
}

/** Opens a stored document through a short-lived signed link. */
export async function openDocument(id: string) {
  const r = await api<{ url: string }>(`/documents/${id}/url`, { query: { inline: '1' } });
  await WebBrowser.openBrowserAsync(r.url);
}

