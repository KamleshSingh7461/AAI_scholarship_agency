import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

/** The chosen tab of a list. A link or push message may choose one with `?tab=`; anything else than `tabs` is ignored. */
export function useTab<T extends string>(first: T, tabs: readonly string[]) {
  const wanted = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<T>(first);
  useEffect(() => {
    if (!wanted) return;
    if (tabs.includes(wanted)) setTab(wanted as T);
    router.setParams({ tab: undefined }); // so that the same link works again
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, setTab] as const;
}
