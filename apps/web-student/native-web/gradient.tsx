'use client';
/** expo-linear-gradient on the web: a CSS linear-gradient, the same way the library renders on web. */
import type { ReactNode } from 'react';
import { View } from './rn';

type Point = { x: number; y: number } | [number, number];
const pt = (p: Point | undefined, d: { x: number; y: number }) => (!p ? d : Array.isArray(p) ? { x: p[0], y: p[1] } : p);

export function LinearGradient({
  colors,
  locations,
  start,
  end,
  style,
  children,
  ...rest
}: {
  colors: readonly string[];
  locations?: readonly number[] | null;
  start?: Point;
  end?: Point;
  style?: unknown;
  children?: ReactNode;
  [k: string]: unknown;
}) {
  const s = pt(start, { x: 0.5, y: 0 });
  const e = pt(end, { x: 0.5, y: 1 });
  const angle = (Math.atan2(e.y - s.y, e.x - s.x) * 180) / Math.PI + 90;
  const stops = colors.map((c, i) => (locations?.[i] !== undefined ? `${c} ${locations[i] * 100}%` : c)).join(', ');
  return (
    <View {...rest} style={[style, { backgroundImage: `linear-gradient(${angle}deg, ${stops})` }]}>
      {children}
    </View>
  );
}
