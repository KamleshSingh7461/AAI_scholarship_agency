/**
 * Design tokens for a work tool: white cards on light grey, navy for the header and headings, the brand red only for
 * the main action and for what is late. One typeface (Archivo).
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
  // page, cards and navy
  paper: '#f3f5f8',
  paper2: '#e6eaf0',
  chalk: '#ffffff',
  ink: '#13213a',
  ink700: '#24365a',
  white: '#ffffff',
  /** Bars in charts, and links */
  data: '#2f5fa8',
  line: 'rgba(19,33,58,0.11)',
  lineStrong: 'rgba(19,33,58,0.26)',
  // cool neutrals (named like the web kit's slate ramp so styles read the same)
  slate50: '#f3f5f8',
  slate100: '#e9edf3',
  slate200: '#d9dfe8',
  slate300: '#bcc5d2',
  slate400: '#8a95a6',
  slate500: '#5d6a7e',
  slate600: '#4a576b',
  slate700: '#334056',
  // text on ink panels
  onInk: '#ffffff',
  onInkMuted: 'rgba(255,255,255,0.72)',
};

/** Badge and notice tones: [background, text/border]. Notices use the web's tinted paper with a 4px left rule. */
export const tones = {
  gray: { bg: '#e9edf3', fg: '#334056', rule: '#8a95a6' },
  green: { bg: '#e2f3e8', fg: '#14532d', rule: '#16913c' },
  amber: { bg: '#fdf1dc', fg: '#7a4b00', rule: '#c77c02' },
  red: { bg: '#fdeaea', fg: '#8f1a20', rule: '#d0262e' },
  blue: { bg: '#e5edf9', fg: '#1d3f75', rule: '#2f5fa8' },
  violet: { bg: '#eeeaf8', fg: '#4c1d95', rule: '#5b21b6' },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { xs: 4, sm: 8, md: 10, lg: 12, xl: 14 };

/** Font family names as registered in app/_layout.tsx. Use these, never fontWeight (Android ignores it for custom fonts). */
export const fonts = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
  black: 'Archivo_900Black',
};

/** Barely there: cards are held by their border. */
export const shadow = {
  shadowColor: '#13213a',
  shadowOpacity: 0.05,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
};
