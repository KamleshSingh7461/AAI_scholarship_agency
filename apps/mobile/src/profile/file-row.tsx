import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { openDocument, pickFile, uploadFile, type PickSource } from '@/lib/upload';
import { Sheet } from '@/ui/form';
import { colors, radius, space } from '@/ui/theme';
import { haptic, useToast } from '@/ui/toast';

const SOURCES = [
  { value: 'camera', label: 'Take a photo' },
  { value: 'library', label: 'Choose from photos' },
  { value: 'files', label: 'Choose a file (PDF or image)' },
];

/**
 * One document slot: shows its state, opens it, and uploads/replaces it from the camera, photos or files.
 * `onUploaded` receives the new document id and should attach it to the profile.
 */
export function FileRow({
  label,
  subType,
  documentId,
  status,
  remarks,
  required,
  disabled,
  photoOnly,
  onUploaded,
}: {
  label: string;
  subType: string;
  documentId?: string | null;
  status?: string;
  remarks?: string | null;
  required?: boolean;
  disabled?: boolean;
  /** Profile photo: no PDFs. */
  photoOnly?: boolean;
  onUploaded: (id: string) => Promise<void> | void;
}) {
  const toast = useToast();
  const [choosing, setChoosing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [opening, setOpening] = useState(false);
  const rejected = !!documentId && status === 'REJECTED';
  const done = !!documentId && !rejected;

  const start = async (source: PickSource) => {
    setChoosing(false);
    // iOS cannot present the camera/picker while our sheet is still sliding away.
    await new Promise((r) => setTimeout(r, 450));
    try {
      const file = await pickFile(source);
      if (!file) return;
      setProgress(0);
      const doc = await uploadFile(file, subType, setProgress);
      setProgress(100);
      await onUploaded(doc.id);
      toast(`${label.replace(/\s*\(.*\)$/, '')} uploaded`);
    } catch (e) {
      haptic('error');
      Alert.alert('Upload failed', (e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const view = async () => {
    if (!documentId) return;
    setOpening(true);
    try {
      await openDocument(documentId);
    } catch (e) {
      Alert.alert('Could not open the document', (e as Error).message);
    } finally {
      setOpening(false);
    }
  };

  const stateText =
    progress !== null
      ? progress >= 100
        ? 'Checking the file…'
        : `Uploading… ${progress}%`
      : rejected
        ? remarks || 'Rejected by our team, please upload again'
        : status === 'VERIFIED'
          ? 'Verified'
          : documentId
            ? 'Uploaded'
            : photoOnly
              ? 'A clear, recent photo'
              : 'PDF or photo, up to 10 MB';

  return (
    <View style={[st.row, done ? st.rowDone : rejected ? st.rowRejected : st.rowEmpty]}>
      <View style={[st.tick, done && st.tickDone]}>{done ? <Ionicons name="checkmark" size={15} color={colors.chalk} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={st.label}>
          {label}
          {required ? <Text style={{ color: colors.brand600 }}> *</Text> : null}
        </Text>
        <Text style={[st.state, rejected && st.stateRejected]}>{stateText}</Text>
        {progress !== null ? (
          <View style={st.bar}>
            <View style={[st.barFill, { width: `${progress}%` }]} />
          </View>
        ) : null}
      </View>
      {documentId ? (
        <Pressable onPress={view} disabled={opening} hitSlop={8} accessibilityRole="button" accessibilityLabel={`View ${label}`}>
          <Text style={st.link}>{opening ? '…' : 'View'}</Text>
        </Pressable>
      ) : null}
      {!disabled ? (
        <Pressable
          onPress={() => setChoosing(true)}
          disabled={progress !== null}
          style={({ pressed }) => [st.btn, pressed && { opacity: 0.8 }, progress !== null && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel={`${documentId ? 'Replace' : 'Upload'} ${label}`}
        >
          <Text style={st.btnText}>{documentId ? 'Replace' : 'Upload'}</Text>
        </Pressable>
      ) : null}
      <Sheet
        visible={choosing}
        title={label}
        options={photoOnly ? SOURCES.slice(0, 2) : SOURCES}
        onPick={(v) => void start(v as PickSource)}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, borderWidth: 1, padding: space.md },
  rowEmpty: { borderStyle: 'dashed', borderColor: colors.slate300, backgroundColor: colors.white },
  rowDone: { borderColor: colors.slate200, backgroundColor: colors.slate50 },
  rowRejected: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
  tick: { width: 22, height: 22, borderRadius: 3, borderWidth: 1.5, borderColor: colors.slate300, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  tickDone: { backgroundColor: colors.brand600, borderColor: colors.brand600, borderStyle: 'solid' },
  tickMark: { color: colors.white, fontSize: 13, fontWeight: '800' },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  state: { fontSize: 12, color: colors.slate500, marginTop: 2 },
  stateRejected: { color: colors.brand700, fontWeight: '600' },
  bar: { height: 3, backgroundColor: colors.slate200, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: colors.brand600 },
  link: { fontSize: 13, fontWeight: '700', color: colors.ink, textDecorationLine: 'underline' },
  btn: { borderRadius: radius.sm, borderWidth: 1, borderColor: colors.ink, paddingHorizontal: space.md, paddingVertical: 8 },
  btnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
});
