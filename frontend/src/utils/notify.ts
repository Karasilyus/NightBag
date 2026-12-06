import { Alert, Platform } from 'react-native';
import type { AlertButton } from 'react-native';

// React Native Web'de Alert.alert hiçbir şey göstermez; web'de tarayıcı pencereleri kullanılır.
export const showAlert = (title: string, message?: string, buttons: AlertButton[] = []): void => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    Alert.alert(title, message, buttons);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  if (buttons.length < 2) {
    window.alert(text);
    buttons[0]?.onPress?.();
    return;
  }
  const cancel = buttons.find(button => button.style === 'cancel');
  const confirmButton = buttons.find(button => button !== cancel) ?? buttons[0];
  if (window.confirm(text)) {
    confirmButton.onPress?.();
  } else {
    cancel?.onPress?.();
  }
};
