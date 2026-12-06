import React, { ComponentType, useMemo } from 'react';
import { useLocalSearchParams, useNavigation, useRouter, type Href } from 'expo-router';

export type LegacyRouteName =
  | 'Welcome'
  | 'Auth'
  | 'PasswordReset'
  | 'LocationPicker'
  | 'MainFlow'
  | 'BusinessFlow'
  | 'AdminFlow'
  | 'EditProfile'
  | 'BusinessProfile'
  | 'CompanyDirectory'
  | 'CompanyDetails'
  | 'BagDetails'
  | 'ReservationReview'
  | 'ReservationConfirmed'
  | 'Discover'
  | 'Map'
  | 'Reservations'
  | 'Profile'
  | 'Overview'
  | 'PublishBag';

export type LegacyNavigation = {
  navigate: (name: LegacyRouteName, params?: Record<string, unknown>) => void;
  replace: (name: LegacyRouteName, params?: Record<string, unknown>) => void;
  goBack: () => void;
  addListener: (event: 'focus' | 'blur', listener: () => void) => () => void;
};

export type LegacyRoute = {
  params: Record<string, unknown>;
};

export type LegacyScreenProps = {
  navigation: LegacyNavigation;
  route: LegacyRoute;
};

type Props = {
  screen: ComponentType<LegacyScreenProps>;
};

const routePaths: Record<LegacyRouteName, string> = {
  Welcome: '/welcome',
  Auth: '/auth',
  PasswordReset: '/password-reset',
  LocationPicker: '/location-picker',
  MainFlow: '/(main)/discover',
  BusinessFlow: '/(business)/overview',
  AdminFlow: '/admin',
  EditProfile: '/edit-profile',
  BusinessProfile: '/business-profile',
  CompanyDirectory: '/companies',
  CompanyDetails: '/company-details',
  BagDetails: '/bag-details',
  ReservationReview: '/checkout',
  ReservationConfirmed: '/reservation-confirmed',
  Discover: '/(main)/discover',
  Map: '/(main)/map',
  Reservations: '/(main)/reservations',
  Profile: '/(main)/profile',
  Overview: '/(business)/overview',
  PublishBag: '/(business)/publish',
};

const publicParamKeys = new Set(['listingId', 'businessId']);
const transientParams = new Map<string, Record<string, unknown>>();
let nextTransientKey = 0;

export const legacyHref = (name: LegacyRouteName, params?: Record<string, unknown>) => {
  let routeName = name;
  let routeParams = params ?? {};

  if (name === 'MainFlow') {
    const nestedScreen = routeParams.screen;
    routeName = nestedScreen === 'Map' || nestedScreen === 'Reservations' || nestedScreen === 'Profile'
      ? nestedScreen
      : 'Discover';
    routeParams = typeof routeParams.params === 'object' && routeParams.params !== null
      ? routeParams.params as Record<string, unknown>
      : {};
  } else if (name === 'BusinessFlow') {
    routeName = routeParams.screen === 'PublishBag' ? 'PublishBag' : 'Overview';
    routeParams = typeof routeParams.params === 'object' && routeParams.params !== null
      ? routeParams.params as Record<string, unknown>
      : {};
  }

  const query: Record<string, string> = {};
  const inMemory: Record<string, unknown> = {};
  Object.entries(routeParams).forEach(([key, value]) => {
    if (publicParamKeys.has(key) && typeof value === 'string') {
      query[key] = value;
    } else {
      inMemory[key] = value;
    }
  });

  if (Object.keys(inMemory).length > 0) {
    nextTransientKey += 1;
    const key = `${Date.now()}-${nextTransientKey}`;
    transientParams.set(key, inMemory);
    query.legacyKey = key;
  }

  const queryString = Object.entries(query)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  const path = routePaths[routeName];
  return `${path}${queryString ? `?${queryString}` : ''}` as Href;
};

const getSingleParam = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default function ExpoScreen({ screen: Screen }: Props) {
  const router = useRouter();
  const currentNavigation = useNavigation();
  const params = useLocalSearchParams<{
    legacyKey?: string | string[];
    listingId?: string | string[];
    businessId?: string | string[];
  }>();

  const routeParams = useMemo(() => {
    const legacyKey = getSingleParam(params.legacyKey);
    const storedParams = legacyKey ? transientParams.get(legacyKey) ?? {} : {};
    if (legacyKey) transientParams.delete(legacyKey);
    return {
      ...storedParams,
      ...(getSingleParam(params.listingId) ? { listingId: getSingleParam(params.listingId) } : {}),
      ...(getSingleParam(params.businessId) ? { businessId: getSingleParam(params.businessId) } : {}),
    };
  }, [params.businessId, params.legacyKey, params.listingId]);

  const navigation = useMemo<LegacyNavigation>(() => ({
    navigate: (name, routeParams) => router.navigate(legacyHref(name, routeParams)),
    replace: (name, routeParams) => router.replace(legacyHref(name, routeParams)),
    goBack: () => router.back(),
    addListener: (event, listener) => currentNavigation.addListener(event, listener),
  }), [currentNavigation, router]);

  return <Screen navigation={navigation} route={{ params: routeParams }} />;
}
