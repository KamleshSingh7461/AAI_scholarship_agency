import { forwardRef, type ComponentRef } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts } from './theme';

const BY_WEIGHT: Record<string, string> = {
  '100': fonts.regular,
  '200': fonts.regular,
  '300': fonts.regular,
  '400': fonts.regular,
  normal: fonts.regular,
  '500': fonts.medium,
  '600': fonts.semibold,
  '700': fonts.bold,
  bold: fonts.bold,
  '800': fonts.extrabold,
  '900': fonts.black,
};

const BRAND_FAMILIES = new Set<string>(Object.values(fonts));

/**
 * Maps `fontWeight` to the matching Archivo file. Custom fonts on Android ignore fontWeight, so every text in the app
 * goes through here: styles keep saying fontWeight: '700' and get the real bold face.
 */
function withBrandFont(style: TextProps['style']): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) {
    // Our bundled faces already carry their weight; system faces (e.g. the serif used for agreements) keep fontWeight.
    if (!BRAND_FAMILIES.has(flat.fontFamily)) return flat;
    const { fontWeight: _w, ...rest } = flat;
    return rest;
  }
  const { fontWeight, ...rest } = flat;
  return { ...rest, fontFamily: BY_WEIGHT[String(fontWeight ?? '400')] ?? fonts.regular };
}

export const Text = forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text({ style, ...props }, ref) {
  return <RNText ref={ref} {...props} style={[{ color: colors.ink }, withBrandFont(style)]} />;
});

export const TextInput = forwardRef<ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput({ style, ...props }, ref) {
  return <RNTextInput ref={ref} {...props} style={withBrandFont(style)} />;
});

/** Page headline. */
export function Display({ size = 26, color = colors.ink, style, ...props }: TextProps & { size?: number; color?: string }) {
  return <Text maxFontSizeMultiplier={1.25} {...props} style={[{ fontFamily: fonts.extrabold, fontSize: size, lineHeight: Math.ceil(size * 1.2), color, letterSpacing: -0.4 }, style]} />;
}

/** Small quiet label. */
export function Eyebrow({ color = colors.slate500, style, ...props }: TextProps & { color?: string }) {
  return <Text maxFontSizeMultiplier={1.3} {...props} style={[{ fontFamily: fonts.semibold, fontSize: 13, color }, style]} />;
}
