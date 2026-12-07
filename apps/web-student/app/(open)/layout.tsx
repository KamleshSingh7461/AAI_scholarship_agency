'use client';
import type { ReactNode } from 'react';
import { NativeFrame, useCompact } from '@/native-web/compact';

/** App screens that need no login (about, contact, welcome): the app frame on phones and tablets. */
export default function OpenLayout({ children }: { children: ReactNode }) {
  const compact = useCompact();
  if (compact === null) return <div className="min-h-screen bg-paper" />;
  return compact ? <NativeFrame /> : <>{children}</>;
}
