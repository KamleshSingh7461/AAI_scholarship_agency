'use client';
/** The copied app screen for each route, loaded on demand (each screen is its own chunk). */
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { NativeRoute } from './routes';
import { Loader } from '@/native/src/ui/components';

const load = (fn: () => Promise<{ default: ComponentType }>) => dynamic(fn, { ssr: false, loading: () => <Loader /> });

const SCREENS: Record<NativeRoute, ComponentType> = {
  '(tabs)/index': load(() => import('@/native/app/(tabs)/index')),
  '(tabs)/scholarships': load(() => import('@/native/app/(tabs)/scholarships')),
  '(tabs)/member': load(() => import('@/native/app/(tabs)/member')),
  '(tabs)/universities': load(() => import('@/native/app/(tabs)/universities')),
  '(tabs)/me': load(() => import('@/native/app/(tabs)/me')),
  'programme/[id]': load(() => import('@/native/app/programme/[id]')),
  'university/[slug]': load(() => import('@/native/app/university/[slug]')),
  'application/[id]': load(() => import('@/native/app/application/[id]')),
  'apply/[programId]': load(() => import('@/native/app/apply/[programId]')),
  'payment/[orderId]': load(() => import('@/native/app/payment/[orderId]')),
  'payments/index': load(() => import('@/native/app/payments/index')),
  'receipt/[id]': load(() => import('@/native/app/receipt/[id]')),
  'renewals/index': load(() => import('@/native/app/renewals/index')),
  'renewals/[id]': load(() => import('@/native/app/renewals/[id]')),
  'agreements/index': load(() => import('@/native/app/agreements/index')),
  'agreements/[id]': load(() => import('@/native/app/agreements/[id]')),
  'profile/index': load(() => import('@/native/app/profile/index')),
  'profile/quick': load(() => import('@/native/app/profile/quick')),
  'profile/personal': load(() => import('@/native/app/profile/personal')),
  'profile/academic': load(() => import('@/native/app/profile/academic')),
  'profile/sports': load(() => import('@/native/app/profile/sports')),
  'profile/references': load(() => import('@/native/app/profile/references')),
  'profile/documents': load(() => import('@/native/app/profile/documents')),
  login: load(() => import('@/native/app/login')),
  welcome: load(() => import('@/native/app/welcome')),
  start: load(() => import('@/native/app/start')),
  about: load(() => import('@/native/app/about')),
  contact: load(() => import('@/native/app/contact')),
  membership: load(() => import('@/native/app/membership')),
  rewards: load(() => import('@/native/app/rewards')),
};

export function NativeScreen({ route }: { route: NativeRoute }) {
  const Screen = SCREENS[route];
  return <Screen />;
}
