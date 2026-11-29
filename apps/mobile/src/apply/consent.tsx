import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Splits the server-written consent text into title, party lines, numbered clauses and the closing declaration. */
function parseTerms(text: string) {
  const lines = text.split('\n');
  const title = lines[0]?.trim() ?? '';
  const parties: [string, string][] = [];
  const clauses: string[] = [];
  const closing: string[] = [];
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    const clause = /^\d+\.\s+(.*)$/.exec(line);
    const party = /^([A-Z][A-Za-z ]{1,30}):\s+(.*)$/.exec(line);
    if (clause) clauses.push(clause[1]);
    else if (party && !clauses.length) parties.push([party[1], party[2]]);
    else closing.push(line);
  }
  return { title, parties, clauses, closing };
}

/** Full consent terms in a sheet, with "I agree" when not yet agreed. Same text the server stores with the application. */
export function ConsentSheet({ visible, text, version, agreed, onAgree, onClose }: { visible: boolean; text: string; version: string; agreed: boolean; onAgree: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const t = parseTerms(text);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[st.sheet, { paddingTop: space.lg }]}>
        <View style={st.head}>
          <Text style={st.title}>{t.title || 'Service fee consent'}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={st.close}>Close</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: space.xl, gap: space.md }}>
          <Text style={st.muted}>Please read these terms before you apply. A copy is saved with your application.</Text>
          {t.parties.length ? (
            <View style={st.parties}>
              {t.parties.map(([k, v]) => (
                <View key={k} style={st.party}>
                  <Text style={st.partyKey}>{k}</Text>
                  <Text style={st.partyVal}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {t.clauses.map((c, i) => (
            <View key={i} style={st.clause}>
              <Text style={st.num}>{String(i + 1).padStart(2, '0')}</Text>
              <Text style={st.clauseText}>{c}</Text>
            </View>
          ))}
          {t.closing.length ? <Text style={st.closing}>{t.closing.join(' ')}</Text> : null}
          <Text style={st.version}>Terms version {version}</Text>
        </ScrollView>
        <View style={{ paddingBottom: insets.bottom + space.md, gap: space.sm }}>
          {!agreed ? <Button title="I agree" onPress={onAgree} /> : null}
          <Button title="Close" variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  sheet: { flex: 1, paddingHorizontal: space.lg, backgroundColor: colors.white },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.md, marginBottom: space.md },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: colors.ink },
  close: { fontSize: 16, fontWeight: '700', color: colors.brand700 },
  muted: { fontSize: 13, color: colors.slate500 },
  parties: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.slate200 },
  party: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm },
  partyKey: { width: 92, fontSize: 12, fontWeight: '700', color: colors.slate500, textTransform: 'uppercase' },
  partyVal: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  clause: { flexDirection: 'row', gap: space.sm },
  num: { width: 24, fontSize: 12, fontWeight: '700', color: colors.brand600, marginTop: 2 },
  clauseText: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.slate700 },
  closing: { fontSize: 14, fontWeight: '600', color: colors.ink, backgroundColor: colors.slate50, padding: space.md, borderRadius: radius.md },
  version: { fontSize: 11, color: colors.slate400, textTransform: 'uppercase', letterSpacing: 0.8 },
});
