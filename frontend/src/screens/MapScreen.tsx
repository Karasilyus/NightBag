import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import theme from '../constants/theme';
import SurpriseBagCard from '../components/SurpriseBagCard';
import { bagService } from '../services/bag.service';
import { preferencesService, UserPreferences } from '../services/preferences.service';
import type { LegacyNavigation } from '../navigation/ExpoScreen';

const MapScreen = ({ navigation }: { navigation: LegacyNavigation }) => {
  const mapRef = useRef<MapView>(null);
  const [bags, setBags] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [mapCenter, setMapCenter] = useState({ latitude: 40.9845, longitude: 29.0260 });
  const [preferences, setPreferences] = useState<UserPreferences>({
    searchRadiusKm: 5,
    notificationsEnabled: true,
    location: null,
    favoriteCategories: [],
  });

  useEffect(() => {
    const loadPreferences = () => {
      preferencesService.getPreferences()
        .then((nextPreferences) => {
          setPreferences(nextPreferences);
          if (nextPreferences.location) setMapCenter(nextPreferences.location);
        })
        .catch((error) => console.error('Kullanıcı tercihleri yüklenemedi:', error));
    };

    loadPreferences();
    return navigation.addListener('focus', loadPreferences);
  }, [navigation]);

  useEffect(() => {
    if (!preferences.location) return;
    mapRef.current?.animateToRegion({
      latitude: preferences.location.latitude,
      longitude: preferences.location.longitude,
      latitudeDelta: preferences.searchRadiusKm / 55,
      longitudeDelta: preferences.searchRadiusKm / 55,
    }, 350);
  }, [preferences.location?.latitude, preferences.location?.longitude, preferences.searchRadiusKm]);

  useEffect(() => {
    let isCancelled = false;
    const timeout = setTimeout(async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const response = await bagService.getBags(
          'Tümü',
          '',
          mapCenter.latitude,
          mapCenter.longitude,
          preferences.searchRadiusKm * 1000
        );
        if (!isCancelled) setBags(response.data);
      } catch (error) {
        console.error('Harita çantaları yüklenemedi:', error);
        if (!isCancelled) {
          setBags([]);
          setLoadError('Çantalar yüklenemedi. Bağlantını kontrol edip tekrar dene.');
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }, 350);
    return () => {
      isCancelled = true;
      clearTimeout(timeout);
    };
  }, [mapCenter.latitude, mapCenter.longitude, preferences.searchRadiusKm, retryCount]);

  const handleRegionChangeComplete = (region: { latitude: number; longitude: number }) => {
    setMapCenter((currentCenter) => (
      Math.abs(currentCenter.latitude - region.latitude) < 0.002
      && Math.abs(currentCenter.longitude - region.longitude) < 0.002
        ? currentCenter
        : { latitude: region.latitude, longitude: region.longitude }
    ));
  };

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        onRegionChangeComplete={handleRegionChangeComplete}
        initialRegion={{
          latitude: mapCenter.latitude,
          longitude: mapCenter.longitude,
          latitudeDelta: preferences.searchRadiusKm / 55,
          longitudeDelta: preferences.searchRadiusKm / 55,
        }}
      >
        {!isLoading && !loadError && bags.map((item) => (
          item.coordinate && (
            <Marker
              key={item.id}
              coordinate={item.coordinate}
              onPress={() => navigation.navigate('BagDetails', { bag: item })}
              accessibilityLabel={`${item.businessName}, ${item.price} ₺`}
            >
              <View style={styles.customMarker}>
                <MaterialCommunityIcons name="shopping" size={14} color={theme.COLORS.card} />
                <Text style={styles.markerText}>{item.price} ₺</Text>
              </View>
            </Marker>
          )
        ))}
      </MapView>

      {/* Üst Arama/Konum Başlığı (Absolute) */}
      <SafeAreaView style={styles.headerContainer}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Haritada keşfet</Text>
            <TouchableOpacity
              style={styles.locationSelector}
              onPress={() => navigation.navigate('LocationPicker', { returnToMap: true })}
              accessibilityRole="button"
            >
              <Ionicons name="location-sharp" size={14} color={theme.COLORS.primary} />
              <Text style={styles.locationText}>{preferences.location?.label || 'Kadıköy, İstanbul'}</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.searchBtn} onPress={() => navigation.navigate('Discover')}>
            <Ionicons name="search" size={24} color={theme.COLORS.text} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Alt Yatay Liste (Absolute) */}
      <View style={styles.bottomListContainer}>
        {isLoading ? (
          <ActivityIndicator size="large" color={theme.COLORS.primary} style={{ marginBottom: 40 }} />
        ) : loadError ? (
          <View style={styles.listMessage}>
            <Text style={styles.listMessageText}>{loadError}</Text>
            <TouchableOpacity onPress={() => setRetryCount((count) => count + 1)} accessibilityRole="button">
              <Text style={styles.retryText}>Tekrar dene</Text>
            </TouchableOpacity>
          </View>
        ) : bags.length === 0 ? (
          <View style={styles.listMessage}>
            <Text style={styles.listMessageText}>Bu bölgede uygun çanta bulunamadı.</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {bags.map((item) => (
              <SurpriseBagCard key={item.id} {...item} isMapCard />
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.COLORS.background,
  },
  map: {
    width: '100%',
    height: '100%',
    ...StyleSheet.absoluteFill,

  },
  customMarker: {
    backgroundColor: theme.COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  markerText: {
    ...theme.FONTS.caption,
    fontWeight: '700',
    color: theme.COLORS.card,
  },
  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(253, 251, 247, 0.9)',
    margin: theme.SIZES.m,
    padding: theme.SIZES.m,
    borderRadius: theme.SIZES.radius,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  headerTitle: {
    ...theme.FONTS.h3,
    color: theme.COLORS.text,
  },
  locationSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationText: {
    ...theme.FONTS.caption,
    color: theme.COLORS.textSecondary,
  },
  searchBtn: {
    padding: 8,
    backgroundColor: theme.COLORS.card,
    borderRadius: 20,
  },
  bottomListContainer: {
    position: 'absolute',
    bottom: 90, // Bottom tab navigation için boşluk
    left: 0,
    right: 0,
  },
  scrollContent: {
    paddingHorizontal: theme.SIZES.m,
  },
  listMessage: {
    alignSelf: 'center',
    alignItems: 'center',
    marginHorizontal: theme.SIZES.m,
    padding: theme.SIZES.m,
    borderRadius: theme.SIZES.radius,
    backgroundColor: theme.COLORS.card,
  },
  listMessageText: {
    ...theme.FONTS.body2,
    color: theme.COLORS.textSecondary,
    textAlign: 'center',
  },
  retryText: {
    ...theme.FONTS.body2,
    color: theme.COLORS.primary,
    fontWeight: '700',
    paddingTop: theme.SIZES.s,
  },
});

export default MapScreen;
