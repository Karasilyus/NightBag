import React, { useEffect, useRef } from 'react';
import { createNavigationContainerRef, NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { COLORS } from '../constants/theme';

type BagDetailRouteParams = {
  bag?: Record<string, unknown>;
  listingId?: string;
  openReviews?: boolean;
};

export type RootStackParamList = {
  Welcome: undefined;
  Auth: undefined;
  PasswordReset: { initialEmail?: string } | undefined;
  LocationPicker: {
    returnToBusiness?: boolean;
    returnToProfile?: boolean;
    returnToMap?: boolean;
    initialCoordinate?: { latitude: number; longitude: number };
  } | undefined;
  MainFlow: NavigatorScreenParams<MainTabParamList> | undefined;
  BusinessFlow: undefined;
  EditProfile: { userId: string; fullName: string; email: string };
  BusinessProfile: { businessId?: string; businessName?: string };
  CompanyDirectory: undefined;
  CompanyDetails: { businessId: string };
  AdminFlow: undefined;
  BagDetails: BagDetailRouteParams | undefined;
  ReservationReview: undefined;
  ReservationConfirmed: undefined;
};

export type MainTabParamList = {
  Discover: undefined;
  Map: undefined;
  Reservations: undefined;
  Profile: undefined;
};

export type BusinessTabParamList = {
  Overview: undefined;
  PublishBag: { businessId: string } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const MainTab = createBottomTabNavigator<MainTabParamList>();
const BusinessTab = createBottomTabNavigator<BusinessTabParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

type NotificationTarget = { listingId: string } | { reservationId: string };

const getNotificationTarget = (data: unknown): NotificationTarget | null => {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  if (typeof payload.listingId === 'string' && payload.listingId) {
    return { listingId: payload.listingId };
  }
  if (typeof payload.reservationId === 'string' && payload.reservationId) {
    return { reservationId: payload.reservationId };
  }
  return null;
};

const navigateToNotificationTarget = (target: NotificationTarget) => {
  if ('listingId' in target) {
    navigationRef.navigate('BagDetails', { listingId: target.listingId });
  } else {
    navigationRef.navigate('MainFlow', { screen: 'Reservations' });
  }
};

const DummyScreen = () => null;
import WelcomeScreen from '../screens/WelcomeScreen';
import HomeScreen from '../screens/HomeScreen';
import MapScreen from '../screens/MapScreen';
import BagDetailScreen from '../screens/BagDetailScreen';
import CheckoutScreen from '../screens/CheckoutScreen';
import OrderSuccessScreen from '../screens/OrderSuccessScreen';
import MyOrdersScreen from '../screens/MyOrdersScreen';
import ProfileScreen from '../screens/ProfileScreen';
import BusinessDashboardScreen from '../screens/BusinessDashboardScreen';
import CreateBagScreen from '../screens/CreateBagScreen';
import AuthScreen from '../screens/AuthScreen';
import PasswordResetScreen from '../screens/PasswordResetScreen';
import LocationPickerScreen from '../screens/LocationPickerScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import BusinessProfileScreen from '../screens/BusinessProfileScreen';
import AdminPanelScreen from '../screens/AdminPanelScreen';
import CompanyDirectoryScreen from '../screens/CompanyDirectoryScreen';
import CompanyDetailScreen from '../screens/CompanyDetailScreen';

function MainTabNavigator() {
  return (
    <MainTab.Navigator
      screenOptions={{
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
      }}
    >
      <MainTab.Screen name="Discover" component={HomeScreen} options={{ tabBarLabel: 'Keşfet', tabBarIcon: ({color}) => <Ionicons name="compass-outline" size={24} color={color} /> }} />
      <MainTab.Screen name="Map" component={MapScreen} options={{ tabBarLabel: 'Harita', tabBarIcon: ({color}) => <Ionicons name="map-outline" size={24} color={color} /> }} />
      <MainTab.Screen name="Reservations" component={MyOrdersScreen} options={{ tabBarLabel: 'Rezervasyonlarım', tabBarIcon: ({color}) => <Ionicons name="receipt-outline" size={24} color={color} /> }} />
      <MainTab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profil', tabBarIcon: ({color}) => <Ionicons name="person-outline" size={24} color={color} /> }} />
    </MainTab.Navigator>
  );
}

function BusinessTabNavigator() {
  return (
    <BusinessTab.Navigator
      screenOptions={{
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
      }}
    >
      <BusinessTab.Screen name="Overview" component={BusinessDashboardScreen} options={{ tabBarLabel: 'Genel Bakış', tabBarIcon: ({color}) => <Ionicons name="home-outline" size={24} color={color} /> }} />
      <BusinessTab.Screen name="PublishBag" component={CreateBagScreen} options={{ tabBarLabel: 'Yayınla', tabBarIcon: ({color}) => <Ionicons name="add-circle-outline" size={24} color={color} /> }} />
    </BusinessTab.Navigator>
  );
}

export default function AppNavigator() {
  const pendingNotificationTarget = useRef<NotificationTarget | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const openNotification = (data: unknown) => {
      const target = getNotificationTarget(data);
      if (!target) return;
      if (!navigationRef.isReady()) {
        pendingNotificationTarget.current = target;
        return;
      }
      navigateToNotificationTarget(target);
    };

    const lastResponse = Notifications.getLastNotificationResponse();
    openNotification(lastResponse?.notification.request.content.data);
    if (lastResponse) Notifications.clearLastNotificationResponse();

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response.notification.request.content.data);
    });
    return () => subscription.remove();
  }, []);

  const handleNavigationReady = () => {
    const target = pendingNotificationTarget.current;
    if (!target) return;
    navigateToNotificationTarget(target);
    pendingNotificationTarget.current = null;
  };

  return (
    <NavigationContainer ref={navigationRef} onReady={handleNavigationReady}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background }
        }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Auth" component={AuthScreen} />
        <Stack.Screen name="PasswordReset" component={PasswordResetScreen} />
        <Stack.Screen name="LocationPicker" component={LocationPickerScreen} />
        <Stack.Screen name="MainFlow" component={MainTabNavigator} />
        <Stack.Screen name="BusinessFlow" component={BusinessTabNavigator} />
        <Stack.Screen name="AdminFlow" component={AdminPanelScreen} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} />
        <Stack.Screen name="CompanyDirectory" component={CompanyDirectoryScreen} />
        <Stack.Screen name="CompanyDetails" component={CompanyDetailScreen} />
        <Stack.Screen name="BagDetails" component={BagDetailScreen} />
        <Stack.Screen name="ReservationReview" component={CheckoutScreen} />
        <Stack.Screen name="ReservationConfirmed" component={OrderSuccessScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
