import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../constants/theme';

export default function MainTabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textSecondary,
      tabBarStyle: {
        backgroundColor: COLORS.card,
        borderTopColor: COLORS.border,
        width: '100%',
        maxWidth: 900,
        alignSelf: 'center',
      },
    }}>
      <Tabs.Screen name="discover" options={{ tabBarLabel: 'Keşfet', tabBarIcon: ({ color }) => <Ionicons name="compass-outline" size={24} color={color} /> }} />
      <Tabs.Screen name="map" options={{ tabBarLabel: 'Harita', tabBarIcon: ({ color }) => <Ionicons name="map-outline" size={24} color={color} /> }} />
      <Tabs.Screen name="reservations" options={{ tabBarLabel: 'Rezervasyonlarım', tabBarIcon: ({ color }) => <Ionicons name="receipt-outline" size={24} color={color} /> }} />
      <Tabs.Screen name="profile" options={{ tabBarLabel: 'Profil', tabBarIcon: ({ color }) => <Ionicons name="person-outline" size={24} color={color} /> }} />
    </Tabs>
  );
}
