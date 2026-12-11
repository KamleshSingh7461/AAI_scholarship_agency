'use client';
import { AuthProvider } from '@aci/web-shared/auth';
import { ToastProvider } from '@aci/web-shared/ui';
import type { ReactNode } from 'react';
import { SessionHint } from '@/components/session-hint';
import { Tracker } from '@/components/tracker';
import { NamePromptHost } from '@/lib/name-prompt';

const ROLES = ['ATHLETE'];

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider allowedRoles={ROLES}>
        <SessionHint />
        <Tracker />
        {children}
        <NamePromptHost />
      </AuthProvider>
    </ToastProvider>
  );
}
