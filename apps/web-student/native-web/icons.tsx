'use client';
/**
 * @expo/vector-icons on the web: the same icon fonts (public/native/fonts, declared in native.css) and glyph maps, drawn
 * the way the library draws them (a Text with the icon font), so icons match the app exactly.
 */
import { IONICONS, MCI } from './glyphs';
import { Text } from './rn';

type IconProps = { name: string | number; size?: number; color?: string; style?: unknown; [k: string]: unknown };

function iconSet(family: string, map: Record<string, number>) {
  function Icon({ name, size = 12, color, style, ...rest }: IconProps) {
    const code = map[String(name)];
    return (
      <Text selectable={false} aria-hidden {...rest} style={[{ fontSize: size, color }, style, { fontFamily: family, fontWeight: 'normal', fontStyle: 'normal' }]}>
        {code !== undefined ? String.fromCodePoint(code) : '?'}
      </Text>
    );
  }
  // As in @expo/vector-icons: the name -> code point map (screens use `keyof typeof Ionicons.glyphMap` for names).
  return Object.assign(Icon, { glyphMap: map as Record<string, number> & { [name: string]: number } });
}

export const Ionicons = iconSet('Ionicons', IONICONS);
export const MaterialCommunityIcons = iconSet('MaterialCommunityIcons', MCI);
