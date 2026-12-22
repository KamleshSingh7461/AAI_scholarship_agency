import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './components';
import { ProtectedPicture } from './protected-picture';
import { Text } from './text';
import { colors, space } from './theme';

/** A document as protected pictures, page by page. `base`: the address without the page number. */
export function DocumentPages({ base, footer }: { base: string; footer?: (opened: boolean) => ReactNode }) {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  return (
    <>
      <ProtectedPicture path={`${base}/${page}`} zoom={zoom} onPages={setPages} />
      <View style={{ padding: space.md, paddingBottom: insets.bottom + space.md, gap: space.sm, backgroundColor: colors.paper }}>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          <Button title="Back" variant="secondary" style={{ flex: 1 }} disabled={page <= 1} onPress={() => setPage((x) => x - 1)} />
          <Text style={{ fontSize: 14, fontWeight: '700' }}>{pages ? `${page} of ${pages}` : '…'}</Text>
          <Button title="Next" variant="secondary" style={{ flex: 1 }} disabled={page >= pages} onPress={() => setPage((x) => x + 1)} />
          <Button title={`${(zoom % 3) + 1}×`} variant="secondary" onPress={() => setZoom((z) => (z % 3) + 1)} />
        </View>
        {footer?.(pages > 0)}
      </View>
    </>
  );
}
