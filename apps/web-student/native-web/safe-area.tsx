'use client';
import type { ReactNode } from 'react';
import { View } from './rn';

/** No notch or home indicator to avoid inside a browser page: the same zero insets the app gets on web. */
const ZERO = { top: 0, right: 0, bottom: 0, left: 0 };
export const useSafeAreaInsets = () => ZERO;
export const SafeAreaProvider = ({ children }: { children: ReactNode }) => <>{children}</>;
export const SafeAreaView = View;
