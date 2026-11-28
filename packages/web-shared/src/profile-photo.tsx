'use client';
import clsx from 'clsx';
import { useState } from 'react';
import { useApi } from './hooks';

function initials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/**
 * An athlete's profile photo (a private document, shown through a short-lived signed link), round and cropped to
 * fill. Shows the initials while loading, when there is no photo, or if the image cannot be loaded.
 */
export function ProfilePhoto({
  documentId,
  name,
  size = 64,
  className,
  ring = true,
}: {
  documentId?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const { data, mutate } = useApi<{ url: string }>(documentId && attempt < 2 ? `/documents/${documentId}/url` : null, { inline: '1' }, {
    revalidateOnFocus: false,
    dedupingInterval: 240_000,
    shouldRetryOnError: false,
  });
  const box = clsx('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full', ring && 'ring-2 ring-white shadow-sm', className);
  const style = { width: size, height: size };
  if (!documentId || !data?.url || attempt >= 2) {
    return (
      <span className={clsx(box, 'bg-slate-200 font-semibold text-slate-600')} style={{ ...style, fontSize: Math.round(size * 0.36) }} aria-label={name ?? undefined}>
        {initials(name)}
      </span>
    );
  }
  return (
    <span className={box} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={data.url}
        alt={name ? `${name} — profile photo` : 'Profile photo'}
        width={size}
        height={size}
        className="size-full object-cover"
        onLoad={(e) => {
          // Placeholder images (e.g. a 1×1 test pixel) are not a photo: show the initials instead.
          if (e.currentTarget.naturalWidth < 16 || e.currentTarget.naturalHeight < 16) setAttempt(2);
        }}
        onError={() => {
          // Signed links expire after a few minutes: fetch a fresh one once, then fall back to initials.
          setAttempt((a) => a + 1);
          void mutate();
        }}
      />
    </span>
  );
}
