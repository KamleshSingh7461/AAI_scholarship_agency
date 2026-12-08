'use client';
/**
 * The athlete app's navigation chrome for phone and tablet widths (replaces apps/mobile/app/_layout.tsx and
 * app/(tabs)/_layout.tsx): the stack header with the round back button and centred display title, the large tab
 * headers, the bottom dock, and the app's providers. The screen itself is the copied app screen for this URL
 * (screens.tsx); portal-only pages (membership, rewards…) are shown in the same chrome.
 */
// Fonts: app/globals.css imports native-web/native.css (font files download only when the app screens use them).
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from './async-storage';
import { AlertHost, ScrollView, StyleSheet, View } from './rn';
import { MemberBar } from './member-bar';
import { HeaderContext, RouterBridge, router, type ScreenOptions } from './router';
import { fromWeb, type NativeRoute } from './routes';
import { NativeScreen } from './screens';
import { AthleteProvider } from '@/native/src/lib/athlete-context';
import { ShortlistProvider } from '@/native/src/lib/shortlist';
import { BottomNav } from '@/native/src/ui/bottom-nav';
import { Dock, DOCK_HREF } from '@/native/src/ui/dock';
import { RoundIcon, TabHeader } from '@/native/src/ui/tab-header';
import { Display } from '@/native/src/ui/text';
import { colors } from '@/native/src/ui/theme';
import { ToastProvider } from '@/native/src/ui/toast';

/** Same as apps/mobile/app/welcome.tsx: the welcome slides show once, on the first visit to a tab. */
const ONBOARDED_KEY = 'aci.onboarded.v1';

/** Titles while a screen is still loading (before it sets its own), and for the portal-only pages. */
const DEFAULT_TITLE: Partial<Record<NativeRoute, string>> = {
  'programme/[id]': 'Scholarship',
  'application/[id]': 'Application',
  'apply/[programId]': 'Apply',
  'payment/[orderId]': 'Payment',
  'payments/index': 'Payments',
  'receipt/[id]': 'Receipt',
  'renewals/index': 'Yearly renewals',
  'renewals/[id]': 'Renewal',
  'agreements/index': 'Agreements',
  'agreements/[id]': 'Agreement',
  'profile/index': 'Athlete profile',
  'profile/documents': 'Documents',
  about: 'About and fees',
  contact: 'Contact and support',
  membership: 'Membership',
  rewards: 'Rewards & coupons',
};
const WEB_PAGES: [RegExp, string, string | undefined][] = [
  [/^\/onboarding/, 'Athlete profile', undefined],
  [/^\/agreements\/return/, 'Agreements', undefined],
];

/** Header of a pushed screen, as the app's root Stack draws it (react-navigation's header, web metrics). */
function StackHeader({ options }: { options: ScreenOptions }) {
  if (options.headerShown === false) return null;
  const transparent = !!options.headerTransparent;
  const left =
    options.headerLeft === null || (options.headerLeft && options.headerBackVisible === false) ? null : options.headerLeft ? (
      options.headerLeft()
    ) : !router.canGoBack() ? null : (
      // As the app's stack: the round back button only when there is a screen to go back to.
      <View style={{ marginLeft: 12 }}>
        <RoundIcon name="chevron-back" label="Back" onPress={() => router.back()} />
      </View>
    );
  return (
    <View style={[hs.bar, transparent ? hs.transparent : { backgroundColor: options.headerStyle?.backgroundColor ?? colors.paper }]}>
      <View style={[hs.side, { justifyContent: 'flex-start' }]}>{left}</View>
      <View style={hs.title}>
        {options.title ? (
          <Display size={22} numberOfLines={1} style={{ maxWidth: 220, textAlign: 'center' }}>
            {options.title}
          </Display>
        ) : null}
      </View>
      <View style={[hs.side, { justifyContent: 'flex-end' }]}>{options.headerRight ? options.headerRight() : null}</View>
    </View>
  );
}
const hs = StyleSheet.create({
  bar: { height: 64, flexDirection: 'row', alignItems: 'stretch' },
  transparent: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, backgroundColor: 'transparent' },
  side: { flexGrow: 1, flexBasis: 0, flexDirection: 'row', alignItems: 'center' },
  title: { justifyContent: 'center', marginHorizontal: 16 },
});

const TAB_HEADERS: Partial<Record<NativeRoute, ReactNode>> = {
  '(tabs)/scholarships': <TabHeader eyebrow="Open now" title="Scholarships" search={false} />,
  '(tabs)/member': <TabHeader eyebrow="Membership · rewards · coupons" title="Member" search={false} />,
  '(tabs)/universities': <TabHeader eyebrow="Partners" title="Universities" lead="Partner universities offering sports scholarships through Alumni Connect India." />,
  '(tabs)/me': <TabHeader eyebrow="Applications and awards" title="My scholarship" search={false} />,
};

export default function NativeFrame({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  const match = fromWeb(pathname);
  const route = match?.route;
  const webPage = !route ? WEB_PAGES.find(([re]) => re.test(pathname)) : undefined;
  const tab = route?.startsWith('(tabs)/') ? (route.slice(7) as 'index' | 'scholarships' | 'member' | 'universities' | 'me') : null;

  // Header slot: screens with <Stack.Screen options> draw their own header into it.
  const [slot, setSlot] = useState<Element | null>(null);
  const [custom, setCustom] = useState(0);
  const register = useCallback(() => {
    setCustom((n) => n + 1);
    return () => setCustom((n) => n - 1);
  }, []);
  const header = useMemo(() => ({ slot, register, Header: StackHeader }), [slot, register]);

  // First visit: the welcome slides, as the app's tab layout does.
  useEffect(() => {
    if (!tab) return;
    AsyncStorage.getItem(ONBOARDED_KEY)
      .then((v) => {
        if (!v) router.push('/welcome');
      })
      .catch(() => undefined);
  }, [tab]);

  // Page title for the browser tab.
  useEffect(() => {
    const t = webPage?.[1] ?? (route && (DEFAULT_TITLE[route] ?? { '(tabs)/index': 'Home', '(tabs)/scholarships': 'Scholarships', '(tabs)/member': 'Member', '(tabs)/universities': 'Universities', '(tabs)/me': 'My scholarship', login: 'Log in' }[route as string]));
    if (t) document.title = `${t} · Athlete Portal`;
  }, [route, webPage]);

  let defaultHeader: ReactNode = null;
  if (tab) defaultHeader = TAB_HEADERS[route!] ?? null;
  else if (route === 'welcome') defaultHeader = null;
  else if (route) defaultHeader = custom ? null : <StackHeader options={{ title: route === 'login' ? '' : DEFAULT_TITLE[route] ?? '' }} />;
  else defaultHeader = <StackHeader options={{ title: webPage?.[1] ?? '' }} />;

  return (
    <View style={st.root}>
      <RouterBridge />
      <AthleteProvider>
        <ToastProvider>
          <ShortlistProvider>
            <HeaderContext.Provider value={header}>
              <View style={st.root2}>
                <MemberBar route={route} />
                <View style={st.headerSlot} ref={(el: Element | null) => setSlot(el)} />
                {defaultHeader}
                <View style={st.screen}>
                  {route ? (
                    <NativeScreen route={route} key={pathname} />
                  ) : (
                    <ScrollView style={{ flex: 1 }} contentContainerStyle={st.webPage}>
                      <div className="native-web-page">{children}</div>
                    </ScrollView>
                  )}
                </View>
                {tab ? (
                  <Dock active={tab} onPress={(key) => router.navigate(DOCK_HREF[key])} />
                ) : route ? (
                  <BottomNav />
                ) : (
                  <Dock active={webPage?.[2]} onPress={(key) => router.dismissTo(DOCK_HREF[key])} />
                )}
              </View>
            </HeaderContext.Provider>
          </ShortlistProvider>
        </ToastProvider>
      </AthleteProvider>
      <AlertHost />
    </View>
  );
}

const st = StyleSheet.create({
  root: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.paper },
  root2: { flex: 1, backgroundColor: colors.paper },
  headerSlot: { position: 'relative', zIndex: 10 },
  screen: { flex: 1, backgroundColor: colors.paper },
  webPage: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
});
