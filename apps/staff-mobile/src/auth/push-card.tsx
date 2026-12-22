import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { askForPush, pushState, type PushState } from '@/lib/push';
import { Button, Notice } from '@/ui/components';

/** Shown until notifications are allowed. */
export function PushCard() {
  const { checkPhone } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    const look = () => void pushState().then(setState).catch(() => undefined);
    look();
    const s = AppState.addEventListener('change', (a) => a === 'active' && look()); // back from the phone's settings
    return () => s.remove();
  }, []);
  if (state !== 'off' && state !== 'blocked') return null;
  const turnOn = async () => {
    if (state === 'blocked') return void Linking.openSettings();
    setState(await askForPush());
    await checkPhone();
  };
  return (
    <Notice tone="blue" title="Notifications are off" action={<Button title={state === 'blocked' ? 'Open settings' : 'Turn on'} variant="secondary" onPress={() => void turnOn()} />}>
      Get told when something waits for you. Messages never show names or ID details.
    </Notice>
  );
}
