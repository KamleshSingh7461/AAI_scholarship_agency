import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const LOGO = require('../../assets/company-logo.png');
/** A serif face for the legal text, like the PDF: Georgia on iOS, the system serif on Android. */
const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

/**
 * Renders agreement markup as a formal document, the same rules as the web portal and the PDF
 * (apps/web-student/components/agreement-text.tsx): "# " title · "### " centred line · "## " clause heading ·
 * "1.1 " numbered clause · "(a)" lettered item · "- " bullet · BETWEEN / AND · blank line = paragraph.
 */
export function AgreementText({ body, companyName, letterhead = [] }: { body: string; companyName?: string; letterhead?: string[] }) {
  const out: ReactNode[] = [];
  let k = 0;
  for (const block of body.split(/\n\s*\n/)) {
    for (const raw of block.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      let m: RegExpMatchArray | null;
      if (l.startsWith('# ')) out.push(<T key={k++} style={st.h1}>{l.slice(2)}</T>);
      else if (l.startsWith('### ')) out.push(<T key={k++} style={st.sub}>{l.slice(4)}</T>);
      else if (l.startsWith('## ')) out.push(<T key={k++} style={st.h2}>{l.slice(3)}</T>);
      else if (/^(BETWEEN|AND)$/.test(l)) out.push(<T key={k++} style={st.between}>{l}</T>);
      else if ((m = l.match(/^(\d+\.\d+)\s+(.*)$/))) out.push(<Numbered key={k++} n={m[1]} text={m[2]} />);
      else if ((m = l.match(/^(\([a-zA-Z]{1,4}\))\s+(.*)$/))) out.push(<Numbered key={k++} n={m[1]} text={m[2]} indent={!/^\([A-Z]\)$/.test(m[1])} />);
      else if (l.startsWith('- ')) out.push(<Numbered key={k++} n="–" text={l.slice(2)} indent />);
      else if (l.startsWith('IN WITNESS WHEREOF')) out.push(<T key={k++} style={st.witness}>{l}</T>);
      else out.push(<T key={k++}>{l}</T>);
    }
  }
  return (
    <View style={{ gap: space.md }}>
      {companyName ? (
        <View style={st.letterhead}>
          <Image source={LOGO} style={st.logo} contentFit="contain" accessibilityLabel={companyName} />
          {letterhead.map((l) => (
            <Text key={l} style={st.lh}>
              {l}
            </Text>
          ))}
        </View>
      ) : null}
      {out}
    </View>
  );
}

function T({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[st.p, style]}>{children}</Text>;
}

function Numbered({ n, text, indent }: { n: string; text: string; indent?: boolean }) {
  return (
    <View style={[st.row, indent && { paddingLeft: 28 }]}>
      <T style={st.n}>{n}</T>
      <T style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

const st = StyleSheet.create({
  p: { fontFamily: SERIF, fontSize: 15.5, lineHeight: 25, color: '#27241f' },
  h1: { fontFamily: SERIF, fontSize: 19, lineHeight: 26, textAlign: 'center', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, color: colors.ink, marginTop: space.sm },
  sub: { fontFamily: SERIF, fontSize: 13.5, textAlign: 'center', fontStyle: 'italic', color: colors.slate500, marginBottom: space.md },
  h2: { fontFamily: SERIF, fontSize: 14.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, color: colors.ink, marginTop: space.lg },
  between: { fontFamily: SERIF, textAlign: 'center', fontWeight: '700', letterSpacing: 1.2, color: colors.ink },
  witness: { fontFamily: SERIF, fontWeight: '700', color: colors.ink, marginTop: space.xl },
  row: { flexDirection: 'row', gap: 6 },
  n: { width: 34 },
  letterhead: { alignItems: 'center', paddingBottom: space.lg, marginBottom: space.sm, borderBottomWidth: 3, borderBottomColor: colors.ink, gap: 2 },
  logo: { width: 280, height: 39, maxWidth: '100%', marginBottom: space.sm },
  lh: { fontSize: 11.5, color: colors.slate500, textAlign: 'center' },
});
