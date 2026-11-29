/**
 * Design tokens: the "race-day programme" look of the athlete portal and public site
 * (packages/web-shared/src/programme.css + theme.css). Warm paper and ink, the brand red as the running track,
 * a green accent, Archivo for text, a condensed uppercase display face, IBM Plex Mono for labels. Tight radii.
 */
export const colors = {
  // brand red
  brand50: '#fef2f2',
  brand100: '#fde3e4',
  brand400: '#ef6e74',
  brand500: '#e4434a',
  brand600: '#d0262e',
  brand700: '#ae1c23',
  // green accent
  accent50: '#eefbf2',
  accent300: '#7fdb9b',
  accent500: '#22b14c',
  accent600: '#16913c',
  accent700: '#147333',
  amber: '#c77c02',
  gold: '#f4c65a',
  // paper and ink
  paper: '#f3efe6',
  paper2: '#e9e2d3',
  chalk: '#fffdf8',
  ink: '#121110',
  ink700: '#1e2540',
  white: '#fffdf8',
  line: 'rgba(18,17,16,0.10)',
  lineStrong: 'rgba(18,17,16,0.28)',
  // warm neutrals (named like the web kit's slate ramp so styles read the same)
  slate50: '#f3efe6',
  slate100: '#ebe5d9',
  slate200: '#ddd6c7',
  slate300: '#c8bfad',
  slate400: '#9e9585',
  slate500: '#6b6356',
  slate600: '#574f45',
  slate700: '#3f3a33',
  // text on ink panels
  onInk: '#f3efe6',
  onInkMuted: 'rgba(243,239,230,0.6)',
};

/** Badge and notice tones: [background, text/border]. Notices use the web's tinted paper with a 4px left rule. */
export const tones = {
  gray: { bg: '#e9e2d3', fg: '#3f3a33', rule: '#121110' },
  green: { bg: '#e3efdf', fg: '#14532d', rule: '#16913c' },
  amber: { bg: '#f8ecd4', fg: '#7a4b00', rule: '#c77c02' },
  red: { bg: '#f8e3df', fg: '#8f1a20', rule: '#d0262e' },
  blue: { bg: '#e2e8f0', fg: '#1e2540', rule: '#1e2540' },
  violet: { bg: '#ece6f5', fg: '#4c1d95', rule: '#5b21b6' },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { xs: 3, sm: 4, md: 6, lg: 8, xl: 10 };

/** Font family names as registered in app/_layout.tsx. Use these, never fontWeight (Android ignores it for custom fonts). */
export const fonts = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
  black: 'Archivo_900Black',
  display: 'ArchivoNarrow_700Bold',
  mono: 'IBMPlexMono_500Medium',
  monoBold: 'IBMPlexMono_600SemiBold',
};

/** Soft card shadow, like the web's chalk cards. */
export const shadow = {
  shadowColor: '#121110',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};
