import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { api, readBlob, type Picture } from './api';
import { pickImage } from './photo';

/** A photo or PDF chosen for a chat, held in memory until it is sent. */
export interface Attachment {
  name: string;
  base64: string;
}
const MAX_PDF_MB = 10;
const afterComma = (dataUri: string) => dataUri.slice(dataUri.indexOf(',') + 1);

/** Null when the person cancels. */
export async function chooseAttachment(from: 'camera' | 'library' | 'pdf'): Promise<Attachment | null> {
  if (from !== 'pdf') {
    const photo = await pickImage(from, true);
    return photo && { name: photo.name, base64: photo.base64! };
  }
  const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', base64: true });
  const f = picked.assets?.[0];
  if (picked.canceled || !f) return null;
  if ((f.size ?? 0) > MAX_PDF_MB * 1024 * 1024) throw new Error(`This file is too big. At most ${MAX_PDF_MB} MB.`);
  if (Platform.OS === 'web') return { name: f.name, base64: afterComma(await readBlob(await (await fetch(f.uri)).blob())) };
  const copy = new File(f.uri);
  try {
    return { name: f.name, base64: await copy.base64() };
  } finally {
    remove(copy);
  }
}

function remove(f: File) {
  try {
    f.delete();
  } catch {
    // Already gone; the phone also clears this folder by itself
  }
}

/** Puts a file from the server into the phone's temporary folder. Call `drop` as soon as it is not needed any more. */
export async function fetchToPhone(path: string, name: string): Promise<{ uri: string; drop: () => void }> {
  const { uri } = await api<Picture>(path, { file: true, timeoutMs: 60_000 });
  if (Platform.OS === 'web') return { uri, drop: () => undefined };
  const f = new File(Paths.cache, name);
  await f.write(afterComma(uri), { encoding: 'base64' });
  return { uri: f.uri, drop: () => remove(f) };
}

/** Opens the phone's share sheet with a PDF from the server: email, WhatsApp, print, and so on. */
export async function sharePdf(path: string, name: string): Promise<void> {
  const f = await fetchToPhone(path, name);
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = f.uri;
    a.download = name;
    a.click();
    return;
  }
  try {
    await Sharing.shareAsync(f.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
  } finally {
    // On Android the other app may still be reading it
    setTimeout(f.drop, Platform.OS === 'android' ? 60_000 : 0);
  }
}
