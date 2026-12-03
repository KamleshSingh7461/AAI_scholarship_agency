import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

const COIN = require('../../assets/coin.png');

/** The ACI Coin: the logo's butterfly-A on a red coin. Used for coins, rewards and membership everywhere. */
export function Coin({ size = 20, style }: { size?: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={COIN} style={[{ width: size, height: size, borderRadius: size / 2 }, style]} contentFit="contain" accessible={false} />;
}
