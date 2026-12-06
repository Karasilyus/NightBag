import React, { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { COLORS } from '../constants/theme';

type NotificationTarget = { listingId: string } | { reservationId: string };

const getNotificationTarget = (data: unknown): NotificationTarget | null => {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  if (typeof payload.listingId === 'string' && payload.listingId) return { listingId: payload.listingId };
  if (typeof payload.reservationId === 'string' && payload.reservationId) return { reservationId: payload.reservationId };
  return null;
};

export default function RootLayout() {
  const router = useRouter();
  const navigationState = useRootNavigationState();
  const pendingNotification = useRef<NotificationTarget | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const openNotification = (data: unknown) => {
      const target = getNotificationTarget(data);
      if (!target) return;
      if (!navigationState?.key) {
        pendingNotification.current = target;
        return;
      }
      if ('listingId' in target) {
        router.push({ pathname: '/bag-details', params: { listingId: target.listingId } });
      } else {
        router.push('/(main)/reservations');
      }
    };

    const lastResponse = Notifications.getLastNotificationResponse();
    openNotification(lastResponse?.notification.request.content.data);
    if (lastResponse) Notifications.clearLastNotificationResponse();
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response.notification.request.content.data);
    });

    if (navigationState?.key && pendingNotification.current) {
      const target = pendingNotification.current;
      pendingNotification.current = null;
      openNotification(target);
    }
    return () => subscription.remove();
  }, [navigationState?.key, router]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(main)" />
        <Stack.Screen name="(business)" />
      </Stack>
    </SafeAreaProvider>
  );
}
