import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import theme from '../constants/theme';
import { profileService } from '../services/profile.service';
import type { CustomerProfileDetails } from '../services/profile.service';
import { isValidOptionalPhone, normalizePhoneInput, PHONE_MAX_LENGTH } from '../utils/phone';
import type { LegacyNavigation, LegacyRoute } from '../navigation/ExpoScreen';

const EditProfileScreen = ({ navigation, route }: { navigation: LegacyNavigation; route: LegacyRoute }) => {
  const userId = typeof route.params.userId === 'string' ? route.params.userId : '';
  const initialName = typeof route.params.fullName === 'string' ? route.params.fullName : '';
  const email = typeof route.params.email === 'string' ? route.params.email : '';
  const [fullName, setFullName] = useState(initialName || '');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [isPickingPhoto, setIsPickingPhoto] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isCancelled = false;
    profileService.getCustomerDetails(userId, initialName || '')
      .then((details) => {
        if (!isCancelled) {
          setFullName(details.fullName);
          setPhone(details.phone);
          setPhotoUrl(details.photoUrl);
        }
      })
      .catch((error) => {
        console.error('Profil alanları yüklenemedi:', error);
        if (!isCancelled) setErrorMessage('Profil bilgileri yüklenemedi.');
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [initialName, userId]);

  const pickPhoto = async () => {
    setIsPickingPhoto(true);
    setErrorMessage('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      const image = result.assets[0];
      if (image.fileSize && image.fileSize > 5 * 1024 * 1024) {
        Alert.alert('Fotoğraf çok büyük', 'Profil fotoğrafı 5 MB’tan küçük olmalı. Daha küçük bir JPEG veya PNG seçin.');
        return;
      }
      if (image.mimeType && !['image/jpeg', 'image/png'].includes(image.mimeType)) {
        Alert.alert('Desteklenmeyen fotoğraf', 'Yalnızca JPEG veya PNG fotoğrafları yükleyebilirsiniz.');
        return;
      }
      setSelectedImage(image);
    } catch (error) {
      console.error('Profil fotoğrafı seçilemedi:', error);
      setErrorMessage('Fotoğraf seçilemedi. Galeri iznini ve dosya biçimini kontrol edip tekrar deneyin.');
    } finally {
      setIsPickingPhoto(false);
    }
  };

  const savePhoto = async () => {
    if (!selectedImage) return;
    setIsSavingPhoto(true);
    setErrorMessage('');
    try {
      setPhotoUrl(await profileService.saveCustomerPhoto(selectedImage));
      setSelectedImage(null);
    } catch (error: any) {
      console.error('Profil fotoğrafı yüklenemedi:', error);
      setErrorMessage(
        error.response?.data?.error
        || 'Fotoğraf yüklenemedi. JPEG veya PNG bir görsel deneyin, dosyanın 5 MB’tan küçük olduğundan ve internet bağlantınızın çalıştığından emin olun.',
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const save = async () => {
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName) {
      setErrorMessage('Ad soyad alanı boş bırakılamaz.');
      return;
    }
    if (!isValidOptionalPhone(trimmedPhone)) {
      setErrorMessage('Telefon numarası 11 rakam olmalı.');
      return;
    }

    setIsSaving(true);
    setErrorMessage('');
    try {
      const details: CustomerProfileDetails = { fullName: trimmedName, phone: trimmedPhone, photoUrl };
      await profileService.saveCustomerDetails(userId, details);
      navigation.goBack();
    } catch (error) {
      console.error('Profil bilgileri kaydedilemedi:', error);
      setErrorMessage('Profil bilgileri sunucuya kaydedilemedi. Bağlantını kontrol edip tekrar dene.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Geri dön"
        >
          <Ionicons name="arrow-back" size={24} color={theme.COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profil bilgileri</Text>
        <View style={styles.backButton} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} size="large" color={theme.COLORS.primary} />
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.description}>
              Ad ve telefon bilgilerin NightBag hesabınla eşitlenir.
            </Text>

            <View style={styles.photoSection}>
              {selectedImage?.uri || photoUrl ? (
                <Image
                  source={{ uri: selectedImage?.uri || photoUrl || undefined }}
                  style={styles.profilePhoto}
                  accessibilityLabel="Profil fotoğrafı önizlemesi"
                />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Ionicons name="person-outline" size={32} color={theme.COLORS.primary} />
                </View>
              )}
              <TouchableOpacity
                style={styles.photoButton}
                onPress={pickPhoto}
                disabled={isPickingPhoto || isSavingPhoto}
                accessibilityRole="button"
              >
                {isPickingPhoto
                  ? <ActivityIndicator color={theme.COLORS.primary} />
                  : <><Ionicons name="image-outline" size={18} color={theme.COLORS.primary} /><Text style={styles.photoButtonText}>{photoUrl ? 'Fotoğrafı değiştir' : 'Profil fotoğrafı ekle'}</Text></>}
              </TouchableOpacity>
              {selectedImage ? (
                <TouchableOpacity
                  style={styles.photoSaveButton}
                  onPress={savePhoto}
                  disabled={isSavingPhoto}
                  accessibilityRole="button"
                >
                  {isSavingPhoto
                    ? <ActivityIndicator color={theme.COLORS.card} />
                    : <Text style={styles.photoSaveText}>Fotoğrafı kaydet</Text>}
                </TouchableOpacity>
              ) : null}
              <Text style={styles.photoHint}>JPEG veya PNG, en fazla 5 MB.</Text>
            </View>

            <Text style={styles.label}>Ad soyad</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Ad soyad"
              autoCapitalize="words"
              accessibilityLabel="Ad soyad"
            />

            <Text style={styles.label}>E-posta</Text>
            <View style={[styles.input, styles.readOnlyInput]}>
              <Text style={styles.readOnlyText}>{email || 'E-posta bilgisi yok'}</Text>
              <Ionicons name="lock-closed-outline" size={16} color={theme.COLORS.textSecondary} />
            </View>

            <Text style={styles.label}>Telefon (isteğe bağlı)</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={(value) => setPhone(normalizePhoneInput(value))}
              placeholder="05xx veya 0850 ile başlayan numara"
              keyboardType="phone-pad"
              maxLength={PHONE_MAX_LENGTH}
              accessibilityLabel="Telefon numarası"
            />

            {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
            <TouchableOpacity
              style={[styles.saveButton, isSaving && styles.disabledButton]}
              onPress={save}
              disabled={isSaving}
              accessibilityRole="button"
            >
              {isSaving
                ? <ActivityIndicator color={theme.COLORS.card} />
                : <Text style={styles.saveButtonText}>Değişiklikleri kaydet</Text>}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: theme.SIZES.m, borderBottomWidth: 1, borderBottomColor: theme.COLORS.border, backgroundColor: theme.COLORS.card },
  backButton: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { ...theme.FONTS.h3, color: theme.COLORS.text },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: theme.SIZES.l, paddingBottom: theme.SIZES.xxl },
  description: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary, lineHeight: 21, marginBottom: theme.SIZES.xl },
  photoSection: { alignItems: 'center', marginBottom: theme.SIZES.xl },
  profilePhoto: { width: 104, height: 104, borderRadius: 52, backgroundColor: theme.COLORS.tagBackground },
  photoPlaceholder: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center', borderRadius: 52, backgroundColor: theme.COLORS.tagBackground },
  photoButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.SIZES.s, marginTop: theme.SIZES.s, paddingHorizontal: theme.SIZES.m },
  photoButtonText: { ...theme.FONTS.body2, color: theme.COLORS.primary, fontWeight: '600' },
  photoSaveButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: theme.SIZES.l, borderRadius: theme.SIZES.buttonRadius, backgroundColor: theme.COLORS.primary },
  photoSaveText: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.card },
  photoHint: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: theme.SIZES.xs },
  label: { ...theme.FONTS.caption, fontWeight: '600', color: theme.COLORS.text, marginBottom: theme.SIZES.xs },
  input: { minHeight: 52, justifyContent: 'center', borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: theme.SIZES.radius, paddingHorizontal: theme.SIZES.m, color: theme.COLORS.text, marginBottom: theme.SIZES.m, ...theme.FONTS.body2 },
  readOnlyInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.COLORS.background },
  readOnlyText: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary },
  errorText: { ...theme.FONTS.caption, color: theme.COLORS.error, textAlign: 'center', marginBottom: theme.SIZES.m },
  saveButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.COLORS.primary, borderRadius: theme.SIZES.buttonRadius, marginTop: theme.SIZES.s },
  disabledButton: { opacity: 0.65 },
  saveButtonText: { ...theme.FONTS.body1, fontWeight: '600', color: theme.COLORS.card },
  loader: { flex: 1 },
});

export default EditProfileScreen;
