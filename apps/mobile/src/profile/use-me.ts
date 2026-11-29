import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import type { MeResponse } from '@/lib/types';
import { useApi } from '@/lib/use-api';

export const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED'];

/** The athlete's profile, reloaded whenever the screen comes back into view (e.g. after saving a step). */
export function useMe() {
  const q = useApi<MeResponse>('/athletes/me');
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void q.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  const locked = q.data ? !EDITABLE.includes(q.data.profile.status) : false;
  return { ...q, locked };
}
