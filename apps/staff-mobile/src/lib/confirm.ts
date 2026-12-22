import { Alert, Platform } from 'react-native';

/** "Are you sure?" for actions that affect a colleague. */
export function confirm(title: string, message: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((done) =>
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel', onPress: () => done(false) }, { text: action, style: 'destructive', onPress: () => done(true) }], { cancelable: true, onDismiss: () => done(false) }),
  );
}
