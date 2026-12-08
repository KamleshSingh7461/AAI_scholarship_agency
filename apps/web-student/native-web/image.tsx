'use client';
/** expo-image on the web: an <img> that fills its box (contentFit) and fades in on load (transition). */
import { useState } from 'react';
import { StyleSheet, View } from './rn';

type Source = string | number | { uri?: string } | null | undefined;

export function Image({ source, style, contentFit = 'cover', transition, accessibilityLabel, alt }: { source: Source; style?: unknown; contentFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'; transition?: number; accessibilityLabel?: string; alt?: string; [k: string]: unknown }) {
  const uri = typeof source === 'string' ? source : source && typeof source === 'object' ? source.uri : undefined;
  const [loaded, setLoaded] = useState(!transition);
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      {uri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={uri}
          alt={alt ?? accessibilityLabel ?? ''}
          decoding="async"
          onLoad={() => setLoaded(true)}
          style={{ ...(StyleSheet.absoluteFillObject as object), width: '100%', height: '100%', objectFit: contentFit, opacity: loaded ? 1 : 0, transition: transition ? `opacity ${transition}ms ease-out` : undefined }}
        />
      ) : null}
    </View>
  );
}
