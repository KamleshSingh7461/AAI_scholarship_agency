import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';

/** Calls `fn` when the screen comes to the front and every `ms` after that, only while the app is open. */
export function usePoll(fn: () => unknown, ms: number) {
  const latest = useRef(fn);
  latest.current = fn;
  useFocusEffect(
    useCallback(() => {
      void latest.current();
      const t = setInterval(() => AppState.currentState !== 'background' && void latest.current(), ms);
      return () => clearInterval(t);
    }, [ms]),
  );
}
