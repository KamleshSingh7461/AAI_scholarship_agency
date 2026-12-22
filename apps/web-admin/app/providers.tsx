'use client';
import { AuthProvider } from '@aci/web-shared/auth';
import { ToastProvider } from '@aci/web-shared/ui';
import type { ReactNode } from 'react';
import { CurrencyProvider } from '@/components/money';

// EMPLOYEE: referral-code owners, who only see /my-referrals.
const STAFF = ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'REVIEWER', 'SUPPORT', 'CATALOGUE_EDITOR', 'UNIVERSITY_REP', 'EMPLOYEE'];

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider allowedRoles={STAFF}>
        <CurrencyProvider>{children}</CurrencyProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
