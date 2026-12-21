import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { api } from './api';
import { API_URL } from './config';

const MAX_SIDE = 2000;

/** Address of a picture on the public website. */
export const mediaUrl = (u: string) => (u.startsWith('/') ? `${API_URL}${u}` : u);

/**
 * Takes or chooses a photo. It is saved anew: smaller, and without the hidden details a camera adds (place, time,
 * phone). Null when the person cancels.
 */
export async function pickImage(from: 'camera' | 'library', base64 = false) {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow the camera for this app in the phone settings first.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const picked = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const photo = picked.assets?.[0];
  if (picked.canceled || !photo) return null;

  const edit = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > MAX_SIDE) edit.resize(photo.width >= photo.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  // A logo often has a see-through background, which JPEG would turn black
  const png = photo.mimeType === 'image/png';
  const saved = await (await edit.renderAsync()).saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.82, base64 });
  return { uri: saved.uri, base64: saved.base64, name: png ? 'photo.png' : 'photo.jpg', type: png ? 'image/png' : 'image/jpeg' };
}

/** Sends a file on this phone to the server; the answer is its id there. */
export async function uploadFile({ uri, name, type }: { uri: string; name: string; type: string }, category: string, subType: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  const { document, upload } = await api<{ document: { id: string }; upload: { url: string; fields: Record<string, string> } }>('/documents/uploads', {
    body: { fileName: name, mimeType: type, sizeBytes: blob.size, category, subType },
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  form.append('file', Platform.OS === 'web' ? blob : ({ uri, name, type } as unknown as Blob), name);
  const sent = await fetch(upload.url, { method: 'POST', body: form }).catch(() => null);
  if (!sent?.ok) throw new Error('The file could not be sent. Please try again.');
  await api(`/documents/${document.id}/complete`, { method: 'POST' });
  return document.id;
}

/** Uploads a photo for the public website. Null when the person cancels. */
export async function addPhoto(from: 'camera' | 'library'): Promise<string | null> {
  const saved = await pickImage(from);
  return saved && `/api/v1/media/${await uploadFile(saved, 'UNIVERSITY_MEDIA', 'IMAGE')}`;
}
