'use client';
/**
 * `react-native` for the copied app screens: react-native-web, plus web versions of the few APIs it leaves empty
 * (Alert dialogs, Share, tel:/mailto: links).
 */
import * as RNW from 'react-native-web';
import { useEffect, useState, type ComponentType, type ForwardRefExoticComponent, type ReactNode, type RefAttributes } from 'react';

// ------------------------------------------------------------------------------------------------ components
// react-native-web has no types of its own: these give the copied screens the call signatures they rely on.
type AnyProps = Record<string, any>;
type C<P = object> = ComponentType<P & AnyProps>;
type R<H, P = object> = ForwardRefExoticComponent<P & AnyProps & RefAttributes<H>>;
type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };
/** A style value that is not a function (so a function style gets its parameter typed). */
type Sty = object | null | undefined | false | number | readonly unknown[];
type PressableOwnProps = { style?: Sty | ((s: PressState) => Sty); children?: ReactNode | ((s: PressState) => ReactNode); onPress?: (e: any) => void; onPressIn?: (e: any) => void; onPressOut?: (e: any) => void; onLongPress?: (e: any) => void };
type InputOwnProps = { onChangeText?: (text: string) => void; onFocus?: (e: any) => void; onBlur?: (e: any) => void; onSubmitEditing?: (e: any) => void; onKeyPress?: (e: any) => void };
type ViewOwnProps = { onLayout?: (e: any) => void };

// Types: the screens were checked against React Native's own types in apps/mobile; these keep callbacks typed.
export type StyleProp<_T = unknown> = any;
export type ViewStyle = any;
export type TextStyle = any;
export type ImageStyle = any;
export type TextProps = { style?: any } & AnyProps;
/** Listed (no index signature) so forwardRef wrappers keep the callback types. */
type Common = { style?: any; testID?: string; accessibilityLabel?: string; accessibilityHint?: string; accessibilityRole?: string; accessibilityState?: any; accessible?: boolean; hitSlop?: any; nativeID?: string; children?: any; maxFontSizeMultiplier?: number; allowFontScaling?: boolean };
export interface TextInputProps extends InputOwnProps, Common {
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  placeholderTextColor?: string;
  keyboardType?: string;
  inputMode?: string;
  autoFocus?: boolean;
  autoCapitalize?: string;
  autoCorrect?: boolean;
  autoComplete?: string;
  textContentType?: string;
  secureTextEntry?: boolean;
  returnKeyType?: string;
  maxLength?: number;
  multiline?: boolean;
  numberOfLines?: number;
  editable?: boolean;
  selectionColor?: string;
  textAlignVertical?: string;
  blurOnSubmit?: boolean;
  submitBehavior?: string;
  selectTextOnFocus?: boolean;
  caretHidden?: boolean;
  importantForAutofill?: string;
}
export interface PressableProps extends PressableOwnProps, Omit<Common, 'style' | 'children'> {
  disabled?: boolean;
  delayLongPress?: number;
  android_ripple?: any;
  pointerEvents?: string;
}
export type ViewProps = ViewOwnProps & AnyProps;
export type NativeSyntheticEvent<_T = unknown> = any;
export type NativeScrollEvent = any;
export type LayoutChangeEvent = any;
export type GestureResponderEvent = any;
type ScrollHandle = { scrollTo(o: { x?: number; y?: number; animated?: boolean }): void; scrollToEnd(o?: { animated?: boolean }): void };
type InputHandle = { focus(): void; blur(): void; clear(): void; isFocused(): boolean };

export const View = RNW.View as R<any, ViewOwnProps>;
export const Text = RNW.Text as R<any, ViewOwnProps>;
export const Image = RNW.Image as C;
export const ActivityIndicator = RNW.ActivityIndicator as C;
export const Modal = RNW.Modal as C;
export const RefreshControl = RNW.RefreshControl as C;
export const KeyboardAvoidingView = RNW.KeyboardAvoidingView as C;
export const TouchableOpacity = RNW.TouchableOpacity as C;
export const Pressable = RNW.Pressable as R<any, PressableOwnProps>;
export const ScrollView = RNW.ScrollView as R<ScrollHandle, { onScroll?: (e: any) => void; onMomentumScrollEnd?: (e: any) => void; onScrollBeginDrag?: (e: any) => void; onLayout?: (e: any) => void; onContentSizeChange?: (w: number, h: number) => void }>;
export const TextInput = RNW.TextInput as R<InputHandle, InputOwnProps>;
export const Switch = RNW.Switch as C<{ onValueChange?: (v: boolean) => void }>;
export const FlatList = RNW.FlatList as <T>(
  p: { data: readonly T[] | null | undefined; renderItem: (info: { item: T; index: number }) => ReactNode; keyExtractor?: (item: T, index: number) => string } & AnyProps,
) => ReactNode;
export const SectionList = RNW.SectionList as C;
export const Animated = RNW.Animated as any;
export const Easing = RNW.Easing as any;
export const StyleSheet = RNW.StyleSheet as {
  create<T extends Record<string, any>>(s: T): T;
  flatten(s: any): any;
  hairlineWidth: number;
  absoluteFill: any;
  absoluteFillObject: any;
  compose(a: any, b: any): any;
};
export const Platform = RNW.Platform as { OS: 'web' | 'ios' | 'android'; select<T>(o: { web?: T; ios?: T; android?: T; native?: T; default?: T }): T; Version: number | string };
export const PanResponder = RNW.PanResponder as { create(cfg: Record<string, (e: any, g: any) => any>): { panHandlers: AnyProps } };
export const AppState = RNW.AppState as { currentState: string; addEventListener(type: string, fn: (s: string) => void): { remove(): void } };
export const Dimensions = RNW.Dimensions as any;
export const Keyboard = RNW.Keyboard as any;
export const PixelRatio = RNW.PixelRatio as any;
export const useWindowDimensions = RNW.useWindowDimensions as () => { width: number; height: number; scale: number; fontScale: number };

// ------------------------------------------------------------------------------------------------ Linking
export const Linking = {
  ...RNW.Linking,
  async openURL(url: string) {
    // App links (tel:, mailto:, upi:, whatsapp…) go to the OS handler in the same tab; web pages open a new tab.
    if (/^https?:/i.test(url)) window.open(url, '_blank', 'noopener');
    else window.location.href = url;
  },
  async canOpenURL() {
    return true;
  },
  async openSettings() {},
};

// ------------------------------------------------------------------------------------------------ Share
export const Share = {
  async share(content: { message?: string; url?: string; title?: string }) {
    const text = content.message ?? '';
    const url = content.url ?? text.match(/https?:\/\/\S+/)?.[0];
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: content.title, text, url });
        return { action: 'sharedAction' };
      } catch {
        return { action: 'dismissedAction' };
      }
    }
    try {
      await navigator.clipboard.writeText(text || url || '');
      Alert.alert('Copied', 'The link is on your clipboard. Paste it into any chat or email.');
    } catch {
      Alert.alert('Share', text || url || '');
    }
    return { action: 'sharedAction' };
  },
};

// ------------------------------------------------------------------------------------------------ Alert
interface AlertButton {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}
interface AlertState {
  title: string;
  message?: string;
  buttons: AlertButton[];
}
let current: AlertState | null = null;
const subs = new Set<(a: AlertState | null) => void>();
const set = (a: AlertState | null) => {
  current = a;
  subs.forEach((s) => s(a));
};

/** Alert.alert as a dialog in the page (react-native-web's own Alert does nothing). */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    set({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
  },
};

const C = { ink: '#121110', chalk: '#fffdf8', brand: '#d0262e', muted: '#574f45', line: 'rgba(18,17,16,0.10)' };
const st = StyleSheet.create({
  backdrop: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(18,17,16,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 1000 },
  box: { width: '100%', maxWidth: 340, backgroundColor: C.chalk, borderRadius: 14, paddingTop: 22, overflow: 'hidden' },
  title: { fontFamily: 'Archivo_800ExtraBold', fontSize: 17, color: C.ink, paddingHorizontal: 22 },
  message: { fontFamily: 'Archivo_400Regular', fontSize: 14.5, lineHeight: 21, color: C.muted, paddingHorizontal: 22, marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 4, padding: 10, marginTop: 14 },
  btn: { paddingHorizontal: 14, minHeight: 42, justifyContent: 'center', borderRadius: 8 },
  btnText: { fontFamily: 'Archivo_800ExtraBold', fontSize: 14.5, color: C.ink },
});

/** Renders the open Alert; mounted once by the native frame. */
export function AlertHost() {
  const [a, setA] = useState<AlertState | null>(current);
  useEffect(() => {
    subs.add(setA);
    return () => void subs.delete(setA);
  }, []);
  if (!a) return null;
  const press = (b: AlertButton) => {
    set(null);
    b.onPress?.();
  };
  const cancel = a.buttons.find((b) => b.style === 'cancel');
  return (
    <View style={st.backdrop} accessibilityRole="alert" aria-modal>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => (cancel ? press(cancel) : undefined)} accessibilityLabel="Close" />
      <View style={st.box}>
        <Text style={st.title}>{a.title}</Text>
        {a.message ? <Text style={st.message}>{a.message}</Text> : null}
        <View style={st.row}>
          {a.buttons.map((b, i) => (
            <Pressable key={i} onPress={() => press(b)} style={({ hovered, pressed }: { hovered?: boolean; pressed?: boolean }) => [st.btn, (hovered || pressed) && { backgroundColor: 'rgba(18,17,16,0.06)' }]} accessibilityRole="button">
              <Text style={[st.btnText, b.style === 'destructive' && { color: C.brand }, b.style === 'cancel' && { color: C.muted }]}>{b.text ?? 'OK'}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
