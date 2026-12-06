import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { preferencesService } from '../services/preferences.service';
import type { LegacyNavigation, LegacyRoute } from '../navigation/ExpoScreen';

let MapView: any = View;
let Marker: any = View;
if (Platform.OS !== 'web') {
  const Maps = require('react-native-maps');
  MapView = Maps.default;
  Marker = Maps.Marker;
}

const LocationPickerScreen = ({ navigation, route }: { navigation: LegacyNavigation; route: LegacyRoute }) => {
  const returnToBusiness = route.params.returnToBusiness === true;
  const returnToProfile = route.params.returnToProfile === true;
  const returnToMap = route.params.returnToMap === true;
  const coordinate = route.params.initialCoordinate;
  const initialCoordinate = typeof coordinate === 'object'
    && coordinate !== null
    && 'latitude' in coordinate
    && 'longitude' in coordinate
    && typeof coordinate.latitude === 'number'
    && typeof coordinate.longitude === 'number'
    ? { latitude: coordinate.latitude, longitude: coordinate.longitude }
    : { latitude: 40.9845, longitude: 29.0260 };
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [selectedCoordinate, setSelectedCoordinate] = useState(initialCoordinate);

  useEffect(() => {
    if (returnToBusiness) return;
    preferencesService.getPreferences()
      .then(({ location }) => {
        if (location) setSelectedCoordinate(location);
      })
      .catch((error) => {
        setSaveError('Kayıtlı konum yüklenemedi.');
        console.error('Kayıtlı konum yüklenemedi:', error);
      });
  }, [returnToBusiness]);

  const handleConfirm = async () => {
    setIsSaving(true);
    try {
      if (returnToBusiness) {
        await preferencesService.saveBusinessRegistrationLocation(selectedCoordinate);
        navigation.goBack();
        return;
      }

      await preferencesService.updatePreferences({
        location: {
          ...selectedCoordinate,
          label: `${selectedCoordinate.latitude.toFixed(4)}, ${selectedCoordinate.longitude.toFixed(4)}`,
        },
      });
      if (returnToProfile || returnToMap) {
        navigation.goBack();
      } else {
        navigation.replace('MainFlow');
      }
    } catch (error) {
      setSaveError('Konum kaydedilemedi. Lütfen tekrar deneyin.');
      console.error('Konum kaydedilemedi:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Konumu Seç</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.mapContainer}>
        {Platform.OS === 'web' ? (
          <View style={[styles.map, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#e0e0e0' }]}>
            <Ionicons name="map-outline" size={48} color={theme.COLORS.textSecondary} />
            <Text style={{ marginTop: 10, color: theme.COLORS.textSecondary }}>Web konum seçimi</Text>
          </View>
        ) : (
          <MapView
            style={styles.map}
            region={{
              latitude: selectedCoordinate.latitude,
              longitude: selectedCoordinate.longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
            onPress={(e: any) => setSelectedCoordinate(e.nativeEvent.coordinate)}
          >
            <Marker coordinate={selectedCoordinate} />
          </MapView>
        )}
      </View>

      <View style={styles.bottomSection}>
        {saveError ? <Text style={styles.infoText}>{saveError}</Text> : null}
        <Text style={styles.infoText}>
          {returnToBusiness
            ? 'Haritada işletmenin konumunu seç.'
            : 'Haritada istediğin konuma dokunarak seçim yapabilirsin.'}
        </Text>
        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm} disabled={isSaving}>
          {isSaving ? <ActivityIndicator color={theme.COLORS.card} /> : <Text style={styles.confirmBtnText}>Bu Konumu Kullan</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.COLORS.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.SIZES.l,
    paddingVertical: theme.SIZES.m,
    borderBottomWidth: 1,
    borderBottomColor: theme.COLORS.border,
  },
  backBtn: {
    width: 40,
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...theme.FONTS.h3,
    color: theme.COLORS.text,
  },
  mapContainer: {
    flex: 1,
  },
  map: {
    width: '100%',
    height: '100%',
  },
  bottomSection: {
    padding: theme.SIZES.l,
    backgroundColor: theme.COLORS.card,
    borderTopWidth: 1,
    borderTopColor: theme.COLORS.border,
  },
  infoText: {
    ...theme.FONTS.caption,
    color: theme.COLORS.textSecondary,
    marginBottom: theme.SIZES.m,
    textAlign: 'center',
  },
  confirmBtn: {
    backgroundColor: theme.COLORS.primary,
    height: 52,
    borderRadius: theme.SIZES.buttonRadius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    ...theme.FONTS.body1,
    fontWeight: '600',
    color: theme.COLORS.card,
  },
});

export default LocationPickerScreen;
