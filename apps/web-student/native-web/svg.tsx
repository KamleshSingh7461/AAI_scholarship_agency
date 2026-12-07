'use client';
/** react-native-svg on the web: the same elements as plain DOM SVG. */
import { createElement, type ReactNode } from 'react';

type P = Record<string, unknown> & { children?: ReactNode };
const el = (tag: string) =>
  function SvgEl({ children, ...p }: P) {
    return createElement(tag, p, children);
  };

export default function Svg({ children, width, height, viewBox, style, ...p }: P) {
  return createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox, style: { display: 'block', ...(style as object) }, ...p }, children);
}
export const G = el('g');
export const Path = el('path');
export const Circle = el('circle');
export const Rect = el('rect');
export const Line = el('line');
export const Polygon = el('polygon');
export const Defs = el('defs');
export const Stop = el('stop');
export const LinearGradient = el('linearGradient');
export const Text = el('text');
