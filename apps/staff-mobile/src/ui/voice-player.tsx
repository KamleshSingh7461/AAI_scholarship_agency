import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { fetchToPhone } from '@/lib/files';
import { Text } from './text';
import { colors } from './theme';
import { useToast } from './toast';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A voice message. It is loaded on the first tap, and the copy on the phone is deleted when the chat closes. */
export function VoicePlayer({ path, id }: { path: string; id: string }) {
  const toast = useToast();
  const player = useAudioPlayer(null);
  const s = useAudioPlayerStatus(player);
  const [state, setState] = useState<'new' | 'loading' | 'ready'>('new');
  const drop = useRef<(() => void) | null>(null);
  useEffect(() => () => drop.current?.(), []);

  const press = async () => {
    if (state === 'loading') return;
    if (state === 'ready') {
      if (s.playing) return player.pause();
      if (s.didJustFinish || (s.duration > 0 && s.currentTime >= s.duration)) await player.seekTo(0);
      return player.play();
    }
    setState('loading');
    try {
      const f = await fetchToPhone(`${path}${Platform.OS === 'ios' ? '?as=caf' : ''}`, `voice-${id}${Platform.OS === 'ios' ? '.caf' : '.ogg'}`);
      drop.current = f.drop;
      // Also when the phone is on silent
      await setAudioModeAsync({ playsInSilentMode: true });
      player.replace({ uri: f.uri });
      player.play();
      setState('ready');
    } catch (e) {
      setState('new');
      toast((e as Error).message, 'error');
    }
  };
  return (
    <Pressable onPress={() => void press()} accessibilityRole="button" accessibilityLabel={s.playing ? 'Pause the voice message' : 'Play the voice message'} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, minWidth: 190 }}>
      {state === 'loading' ? <ActivityIndicator color={colors.ink} style={{ width: 34 }} /> : <Ionicons name={s.playing ? 'pause-circle' : 'play-circle'} size={34} color={colors.data} />}
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.slate300 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.data, width: `${s.duration ? Math.min(100, (s.currentTime / s.duration) * 100) : 0}%` }} />
        </View>
        <Text style={{ fontSize: 12.5, color: colors.slate600 }}>{state === 'ready' && s.duration ? `${time(s.currentTime)} of ${time(s.duration)}` : 'Voice message'}</Text>
      </View>
    </Pressable>
  );
}
