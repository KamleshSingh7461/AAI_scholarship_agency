import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { absoluteApiUrl } from '@/lib/config';
import { Display } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Same colours as the website's crests, so a university looks the same everywhere. */
const CRESTS = [
  { shield: colors.ink, rim: colors.brand600, text: colors.chalk },
  { shield: '#ae1c23', rim: colors.chalk, text: colors.chalk },
  { shield: colors.paper2, rim: colors.ink, text: colors.ink },
  { shield: colors.accent700, rim: colors.chalk, text: colors.chalk },
];
const crestOf = (name: string) => CRESTS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % CRESTS.length];

/** Same rule as the website: the main words' first letters. */
export function initials(name: string) {
  return name
    .replace(/[^A-Za-z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]{2,}$/.test(w))
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** A shield with the initials: stands in for a logo until the university allows us to show its own. */
export function Crest({ name, shortName, size = 56 }: { name: string; shortName?: string | null; size?: number }) {
  const c = crestOf(name);
  const text = (shortName?.slice(0, 4) ?? initials(name)) || name.slice(0, 2).toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size * 1.125,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessible={false}
    >
      <Svg viewBox="0 0 64 72" style={StyleSheet.absoluteFill}>
        <Path d="M32 2 60 10v24c0 18-12.6 29.6-28 36C16.6 63.6 4 52 4 34V10Z" fill={c.shield} />
        <Path d="M32 8.5 54 14.8V34c0 14.2-9.6 23.8-22 29.4C19.6 57.8 10 48.2 10 34V14.8Z" fill="none" stroke={c.rim} strokeWidth={1.6} opacity={0.7} />
      </Svg>
      <Display size={size * (text.length > 3 ? 0.22 : 0.3)} color={c.text} style={{ marginTop: -size * 0.12 }}>
        {text}
      </Display>
    </View>
  );
}

/** The university's logo when it has one, else its crest. */
export function UniversityMark({ u, size = 56 }: { u: { name: string; shortName?: string | null; logoUrl?: string | null }; size?: number }) {
  const logo = absoluteApiUrl(u.logoUrl ?? null);
  if (!logo) return <Crest name={u.name} shortName={u.shortName} size={size} />;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: colors.chalk,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Image source={logo} style={{ width: size * 0.78, height: size * 0.78 }} contentFit="contain" />
    </View>
  );
}
