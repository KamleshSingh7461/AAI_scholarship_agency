import * as DocumentPicker from 'expo-document-picker';
import { pickImage, uploadFile } from '@/lib/photo';

export type LetterFrom = 'camera' | 'library' | 'pdf';
export interface Letter {
  id: string;
  name: string;
}
const MAX_PDF_MB = 10;

/** Takes a photo of a letter, or chooses a photo or PDF, and sends it. Null when the person cancels. */
export async function addLetter(from: LetterFrom, about: 'APPLICATION_DECISION' | 'AWARD_CONFIRMATION'): Promise<Letter | null> {
  let file: { uri: string; name: string; type: string } | null;
  if (from === 'pdf') {
    const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
    const f = picked.assets?.[0];
    if (picked.canceled || !f) return null;
    if ((f.size ?? 0) > MAX_PDF_MB * 1024 * 1024) throw new Error(`This file is too big. At most ${MAX_PDF_MB} MB.`);
    file = { uri: f.uri, name: f.name, type: 'application/pdf' };
  } else file = await pickImage(from);
  return file && { id: await uploadFile(file, 'UNIVERSITY_LETTER', about), name: file.name };
}
