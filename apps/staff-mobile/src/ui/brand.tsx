import { Image } from 'expo-image';
import { View } from 'react-native';

const WORDMARK = require('../../assets/wordmark.png');
const WORDMARK_WHITE = require('../../assets/wordmark-white.png');
const MARK = require('../../assets/icon.png');

/** The company's main logo: in colour on light, white on navy. */
export function Wordmark({ height = 40, onInk }: { height?: number; onInk?: boolean }) {
  return <Image source={onInk ? WORDMARK_WHITE : WORDMARK} style={{ height, width: (height * 1200) / 271 }} contentFit="contain" accessibilityLabel="Alumni Connect India" />;
}

/** The red square, where the full logo has no room. The screen's own title says the rest, so it is not read out. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Image source={MARK} style={{ width: size, height: size, borderRadius: size * 0.22 }} contentFit="contain" />
    </View>
  );
}
